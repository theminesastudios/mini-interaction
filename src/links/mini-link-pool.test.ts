import { test } from "node:test";
import assert from "node:assert/strict";

import {
	MiniLinkError,
	MiniLinkMemoryStorage,
	MiniLinkPool,
	type MiniLinkStorage,
} from "./MiniLinkPool.js";

type Wallet = {
	coins: number;
	gems?: number;
};

function makePools() {
	const storage = new MiniLinkMemoryStorage();
	return {
		storage,
		economy: new MiniLinkPool({ appId: "economy", storage }),
		kaeru: new MiniLinkPool({ appId: "kaeru", storage }),
	};
}

class MiniDatabaseLikeStorage implements MiniLinkStorage {
	private inner = new MiniLinkMemoryStorage();

	async get(key: string): Promise<Record<string, unknown> | null> {
		return this.inner.get(key);
	}

	async set(key: string, data: Record<string, unknown>): Promise<boolean> {
		const { _id, createdAt, updatedAt, ...rest } = data;
		return this.inner.set(key, {
			...rest,
			createdAt: new Date(),
			updatedAt: new Date(),
		});
	}

	async delete(key: string): Promise<boolean> {
		return this.inner.delete(key);
	}
}

class ControlledWriteStorage implements MiniLinkStorage {
	private inner = new MiniLinkMemoryStorage();
	failWrites = false;

	async get(key: string): Promise<Record<string, unknown> | null> {
		return this.inner.get(key);
	}

	async set(key: string, data: Record<string, unknown>): Promise<boolean> {
		if (this.failWrites) return false;
		return this.inner.set(key, data);
	}

	async delete(key: string): Promise<boolean> {
		return this.inner.delete(key);
	}
}

class RevokeDuringReadStorage extends MiniLinkMemoryStorage {
	private triggered = false;
	onFirstGrantGet: (() => Promise<void>) | undefined;

	override async get(key: string): Promise<Record<string, unknown> | null> {
		const document = await super.get(key);
		if (!this.triggered && this.onFirstGrantGet && key === "mini-link:grant:economy:kaeru:user-1:wallet") {
			this.triggered = true;
			await this.onFirstGrantGet();
		}
		return document;
	}
}

function readInput(ownerAppId = "economy") {
	return {
		ownerAppId,
		userId: "user-1",
		namespace: "wallet",
	};
}

function decisionInput() {
	return {
		consumerAppId: "kaeru",
		userId: "user-1",
		namespace: "wallet",
	};
}

test("the owner can publish and read its own records without a grant", async () => {
	const { economy } = makePools();
	const input = readInput();

	await economy.publish({ userId: input.userId, namespace: input.namespace, data: { coins: 12 } });

	assert.deepEqual(await economy.read<Wallet>(input), { coins: 12 });
});

test("a consumer can read only after the owner records user approval", async () => {
	const { economy, kaeru } = makePools();
	const input = readInput();

	await economy.publish({ userId: input.userId, namespace: input.namespace, data: { coins: 12, gems: 2 } });

	await assert.rejects(
		kaeru.read(input),
		(error: unknown) => error instanceof MiniLinkError && error.code === "access_denied",
	);

	const requested = await kaeru.requestAccess(input);
	assert.equal(requested.status, "pending");
	assert.equal(requested.ownerAppId, "economy");
	assert.equal(requested.consumerAppId, "kaeru");

	await assert.rejects(
		kaeru.read(input),
		(error: unknown) => error instanceof MiniLinkError && error.code === "access_denied",
	);

	const stored = await economy.getAccess({ ...input, consumerAppId: "kaeru" });
	assert.equal(stored?.status, "pending");

	const approved = await economy.approveAccess(decisionInput());
	assert.equal(approved.status, "approved");
	assert.deepEqual(await kaeru.read<Wallet>(input), { coins: 12, gems: 2 });
});

test("declined access can be requested again, and revocation blocks reads", async () => {
	const { economy, kaeru } = makePools();
	const input = readInput();

	await economy.publish({ userId: input.userId, namespace: input.namespace, data: { coins: 5 } });
	await kaeru.requestAccess(input);

	const declined = await economy.declineAccess(decisionInput());
	assert.equal(declined.status, "declined");
	await assert.rejects(
		kaeru.read(input),
		(error: unknown) => error instanceof MiniLinkError && error.code === "access_denied",
	);

	const reopened = await kaeru.requestAccess(input);
	assert.equal(reopened.status, "pending");

	await economy.approveAccess(decisionInput());
	assert.deepEqual(await kaeru.read<Wallet>(input), { coins: 5 });

	const revoked = await economy.revokeAccess(decisionInput());
	assert.equal(revoked.status, "revoked");
	await assert.rejects(
		kaeru.read(input),
		(error: unknown) => error instanceof MiniLinkError && error.code === "access_denied",
	);
});

test("link validation rejects self-links and missing grants", async () => {
	const { economy, kaeru } = makePools();
	const input = readInput();

	await assert.rejects(
		economy.requestAccess(input),
		(error: unknown) => error instanceof MiniLinkError && error.code === "self_link",
	);
	await assert.rejects(
		economy.approveAccess(decisionInput()),
		(error: unknown) => error instanceof MiniLinkError && error.code === "grant_not_found",
	);

	assert.equal(await kaeru.getAccess({ ...input, consumerAppId: "kaeru" }), undefined);
});

test("memory storage isolates stored objects from later caller mutation", async () => {
	const { economy } = makePools();
	const wallet: Wallet = { coins: 1 };

	await economy.publish({ userId: "user-1", namespace: "wallet", data: wallet });
	wallet.coins = 99;

	assert.deepEqual(await economy.read<Wallet>(readInput()), { coins: 1 });
});

test("colons in identifiers do not collapse distinct namespaces", async () => {
	const storage = new MiniLinkMemoryStorage();
	const owner = new MiniLinkPool({ appId: "economy", storage });
	const consumer = new MiniLinkPool({ appId: "kaeru", storage });

	await owner.publish({ userId: "user-1", namespace: "wallet:coins", data: "namespaced" });
	await owner.publish({ userId: "user-1:wallet", namespace: "coins", data: "split" });

	await consumer.requestAccess({
		ownerAppId: "economy",
		userId: "user-1",
		namespace: "wallet:coins",
	});
	await owner.approveAccess({
		consumerAppId: "kaeru",
		userId: "user-1",
		namespace: "wallet:coins",
	});

	assert.equal(
		await consumer.read<string>({ ownerAppId: "economy", userId: "user-1", namespace: "wallet:coins" }),
		"namespaced",
	);
	await assert.rejects(
		consumer.read({ ownerAppId: "economy", userId: "user-1:wallet", namespace: "coins" }),
		(error: unknown) => error instanceof MiniLinkError && error.code === "access_denied",
	);
});

test("stored payloads survive MiniDatabase createdAt/updatedAt sanitization", async () => {
	const storage = new MiniDatabaseLikeStorage();
	const economy = new MiniLinkPool({ appId: "economy", storage });
	const kaeru = new MiniLinkPool({ appId: "kaeru", storage });
	const input = readInput();

	await economy.publish({ userId: input.userId, namespace: input.namespace, data: { coins: 7 } });
	await kaeru.requestAccess(input);
	await economy.approveAccess(decisionInput());

	assert.deepEqual(await kaeru.read<Wallet>(input), { coins: 7 });
});

test("a grant whose payload does not match its key cannot authorize reads", async () => {
	const storage = new MiniLinkMemoryStorage();
	const economy = new MiniLinkPool({ appId: "economy", storage });
	const kaeru = new MiniLinkPool({ appId: "kaeru", storage });
	const input = readInput();

	await economy.publish({ userId: input.userId, namespace: input.namespace, data: { coins: 9 } });
	await storage.set("mini-link:grant:economy:kaeru:user-1:wallet", {
		type: "mini-link-grant",
		value: {
			ownerAppId: "another-owner",
			consumerAppId: "kaeru",
			userId: "user-1",
			namespace: "wallet",
			status: "approved",
			createdAt: 0,
			updatedAt: 0,
		},
	});

	await assert.rejects(
		kaeru.read(input),
		(error: unknown) => error instanceof MiniLinkError && error.code === "access_denied",
	);
});

test("failed grant writes reject instead of returning unstored grants", async () => {
	const storage = new ControlledWriteStorage();
	const economy = new MiniLinkPool({ appId: "economy", storage });
	const kaeru = new MiniLinkPool({ appId: "kaeru", storage });
	const input = readInput();

	storage.failWrites = true;
	await assert.rejects(
		kaeru.requestAccess(input),
		(error: unknown) => error instanceof MiniLinkError && error.code === "storage_write_failed",
	);

	storage.failWrites = false;
	await kaeru.requestAccess(input);
	storage.failWrites = true;
	await assert.rejects(
		economy.approveAccess(decisionInput()),
		(error: unknown) => error instanceof MiniLinkError && error.code === "storage_write_failed",
	);
});

test("revocation during a foreign read blocks newly published data", async () => {
	const storage = new RevokeDuringReadStorage();
	const economy = new MiniLinkPool({ appId: "economy", storage });
	const kaeru = new MiniLinkPool({ appId: "kaeru", storage });
	const input = readInput();

	await economy.publish({ userId: input.userId, namespace: input.namespace, data: { coins: 10 } });
	await kaeru.requestAccess(input);
	await economy.approveAccess(decisionInput());

	storage.onFirstGrantGet = async () => {
		await economy.revokeAccess(decisionInput());
		await economy.publish({ userId: input.userId, namespace: input.namespace, data: { coins: 99 } });
	};

	await assert.rejects(
		kaeru.read(input),
		(error: unknown) => error instanceof MiniLinkError && error.code === "access_denied",
	);
});
