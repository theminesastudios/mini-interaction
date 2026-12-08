export type MiniLinkGrantStatus = "pending" | "approved" | "declined" | "revoked";

export interface MiniLinkGrant {
	ownerAppId: string;
	consumerAppId: string;
	userId: string;
	namespace: string;
	status: MiniLinkGrantStatus;
	createdAt: number;
	updatedAt: number;
}

export interface MiniLinkRecord<T = unknown> {
	ownerAppId: string;
	userId: string;
	namespace: string;
	data: T;
	updatedAt: number;
}

/** Structural key-value contract satisfied by `mini-interactions/database`. */
export interface MiniLinkStorage {
	get(key: string): Promise<Record<string, unknown> | null>;
	set(key: string, data: Record<string, unknown>): Promise<boolean>;
	delete(key: string): Promise<boolean>;
}

export interface MiniLinkPoolOptions {
	appId: string;
	storage: MiniLinkStorage;
	now?: () => number;
}

export interface MiniLinkReadInput {
	ownerAppId: string;
	userId: string;
	namespace: string;
}

export interface MiniLinkWriteInput<T = unknown> {
	userId: string;
	namespace: string;
	data: T;
}

export interface MiniLinkSubjectInput {
	userId: string;
	namespace: string;
}

export interface MiniLinkAccessLookupInput extends MiniLinkReadInput {
	consumerAppId: string;
}

export interface MiniLinkAccessDecisionInput extends MiniLinkSubjectInput {
	consumerAppId: string;
}

export type MiniLinkErrorCode =
	| "invalid_part"
	| "self_link"
	| "grant_not_found"
	| "access_denied"
	| "storage_write_failed";

export class MiniLinkError extends Error {
	constructor(
		readonly code: MiniLinkErrorCode,
		message: string,
	) {
		super(`[MiniLinkPool] ${message}`);
		this.name = "MiniLinkError";
	}
}

/** Ephemeral storage for tests and local development. Use shared persistent storage for real cross-app links. */
export class MiniLinkMemoryStorage implements MiniLinkStorage {
	private records = new Map<string, Record<string, unknown>>();

	async get(key: string): Promise<Record<string, unknown> | null> {
		const record = this.records.get(key);
		return record ? structuredClone(record) : null;
	}

	async set(key: string, data: Record<string, unknown>): Promise<boolean> {
		this.records.set(key, structuredClone(data));
		return true;
	}

	async delete(key: string): Promise<boolean> {
		this.records.delete(key);
		return true;
	}

	clear(): void {
		this.records.clear();
	}
}

function assertPart(field: string, value: string): void {
	if (typeof value !== "string" || value.trim().length === 0 || value.length > 256) {
		throw new MiniLinkError("invalid_part", `${field} must be a non-empty string of at most 256 characters`);
	}
}

function encodePart(value: string): string {
	return encodeURIComponent(value);
}

function dataKey(ownerAppId: string, userId: string, namespace: string): string {
	return ["mini-link", "data", ownerAppId, userId, namespace].map(encodePart).join(":");
}

function grantKey(ownerAppId: string, consumerAppId: string, userId: string, namespace: string): string {
	return ["mini-link", "grant", ownerAppId, consumerAppId, userId, namespace].map(encodePart).join(":");
}

function isGrantStatus(value: unknown): value is MiniLinkGrantStatus {
	return value === "pending" || value === "approved" || value === "declined" || value === "revoked";
}

function grantDocument(grant: MiniLinkGrant): Record<string, unknown> {
	return {
		type: "mini-link-grant",
		value: { ...grant },
	};
}

function recordDocument<T>(record: MiniLinkRecord<T>): Record<string, unknown> {
	return {
		type: "mini-link-record",
		value: { ...record },
	};
}

function storedValue(document: Record<string, unknown> | null, type: string): Record<string, unknown> | undefined {
	if (!document || document.type !== type || typeof document.value !== "object" || document.value === null) {
		return undefined;
	}
	return document.value as Record<string, unknown>;
}

function asGrant(value: Record<string, unknown> | undefined): MiniLinkGrant | undefined {
	if (!value) return undefined;
	if (
		typeof value.ownerAppId !== "string" ||
		typeof value.consumerAppId !== "string" ||
		typeof value.userId !== "string" ||
		typeof value.namespace !== "string" ||
		!isGrantStatus(value.status) ||
		typeof value.createdAt !== "number" ||
		typeof value.updatedAt !== "number"
	) {
		return undefined;
	}

	return {
		ownerAppId: value.ownerAppId,
		consumerAppId: value.consumerAppId,
		userId: value.userId,
		namespace: value.namespace,
		status: value.status,
		createdAt: value.createdAt,
		updatedAt: value.updatedAt,
	};
}

function matchesGrant(
	grant: MiniLinkGrant | undefined,
	ownerAppId: string,
	consumerAppId: string,
	userId: string,
	namespace: string,
): grant is MiniLinkGrant {
	return (
		grant?.ownerAppId === ownerAppId &&
		grant.consumerAppId === consumerAppId &&
		grant.userId === userId &&
		grant.namespace === namespace
	);
}

function asRecord<T>(value: Record<string, unknown> | undefined): MiniLinkRecord<T> | undefined {
	if (!value) return undefined;
	if (
		typeof value.ownerAppId !== "string" ||
		typeof value.userId !== "string" ||
		typeof value.namespace !== "string" ||
		typeof value.updatedAt !== "number" ||
		!("data" in value)
	) {
		return undefined;
	}

	return {
		ownerAppId: value.ownerAppId,
		userId: value.userId,
		namespace: value.namespace,
		data: value.data as T,
		updatedAt: value.updatedAt,
	};
}

/**
 * Shared-storage access pool for bots built with mini-interactions.
 *
 * The owner app publishes user-scoped records. A consumer app creates a pending
 * access grant; after the owner app records the user's approval, the consumer
 * can read that namespace. Grants are read-only: consumers cannot write owner data.
 *
 * This is a cooperative authorization layer for apps sharing one trusted storage
 * backend. It is not a cryptographic boundary between mutually distrustful apps.
 */
export class MiniLinkPool {
	private readonly appId: string;
	private readonly storage: MiniLinkStorage;
	private readonly now: () => number;

	constructor(options: MiniLinkPoolOptions) {
		assertPart("appId", options.appId);
		this.appId = options.appId;
		this.storage = options.storage;
		this.now = options.now ?? Date.now;
	}

	/** Publishes or replaces a user-scoped record owned by this app. */
	async publish<T>(input: MiniLinkWriteInput<T>): Promise<boolean> {
		this.assertSubject(input);
		const updatedAt = this.now();
		const record: MiniLinkRecord<T> = {
			ownerAppId: this.appId,
			userId: input.userId,
			namespace: input.namespace,
			data: input.data,
			updatedAt,
		};

		return this.storage.set(
			dataKey(this.appId, input.userId, input.namespace),
			recordDocument(record),
		);
	}

	/** Deletes a record owned by this app. */
	async unpublish(input: MiniLinkSubjectInput): Promise<boolean> {
		this.assertSubject(input);
		return this.storage.delete(dataKey(this.appId, input.userId, input.namespace));
	}

	/** Creates or re-opens a pending read-only access request for this consumer app. */
	async requestAccess(input: MiniLinkReadInput): Promise<MiniLinkGrant> {
		this.assertReadInput(input);
		if (input.ownerAppId === this.appId) {
			throw new MiniLinkError("self_link", "an app does not need a grant to read its own records");
		}

		const key = grantKey(input.ownerAppId, this.appId, input.userId, input.namespace);
		const stored = asGrant(storedValue(await this.storage.get(key), "mini-link-grant"));
		const existing = matchesGrant(stored, input.ownerAppId, this.appId, input.userId, input.namespace)
			? stored
			: undefined;
		if (existing?.status === "pending" || existing?.status === "approved") {
			return existing;
		}

		const now = this.now();
		const grant: MiniLinkGrant = {
			ownerAppId: input.ownerAppId,
			consumerAppId: this.appId,
			userId: input.userId,
			namespace: input.namespace,
			status: "pending",
			createdAt: existing?.createdAt ?? now,
			updatedAt: now,
		};
		if (!(await this.storage.set(key, grantDocument(grant)))) {
			throw new MiniLinkError("storage_write_failed", "the access request could not be stored");
		}
		return grant;
	}

	/** Returns a grant when its exact owner/consumer/user/namespace tuple is known. */
	async getAccess(input: MiniLinkAccessLookupInput): Promise<MiniLinkGrant | undefined> {
		this.assertLookupInput(input);
		const grant = asGrant(
			storedValue(
				await this.storage.get(grantKey(input.ownerAppId, input.consumerAppId, input.userId, input.namespace)),
				"mini-link-grant",
			),
		);
		return matchesGrant(grant, input.ownerAppId, input.consumerAppId, input.userId, input.namespace)
			? grant
			: undefined;
	}

	/** Marks a pending or existing access request as approved. Call this only after user consent. */
	async approveAccess(input: MiniLinkAccessDecisionInput): Promise<MiniLinkGrant> {
		return this.writeAccessStatus(input, "approved");
	}

	/** Marks an access request as declined by the user or owner app. */
	async declineAccess(input: MiniLinkAccessDecisionInput): Promise<MiniLinkGrant> {
		return this.writeAccessStatus(input, "declined");
	}

	/** Revokes a previously approved grant. */
	async revokeAccess(input: MiniLinkAccessDecisionInput): Promise<MiniLinkGrant> {
		return this.writeAccessStatus(input, "revoked");
	}

	/** Reads another app's record when an approved grant exists, or this app's own record directly. */
	async read<T = unknown>(input: MiniLinkReadInput): Promise<T | undefined> {
		this.assertReadInput(input);
		const foreignRead = input.ownerAppId !== this.appId;

		if (foreignRead) {
			await this.assertApprovedAccess(input);
		}

		const record = asRecord<T>(
			storedValue(
				await this.storage.get(dataKey(input.ownerAppId, input.userId, input.namespace)),
				"mini-link-record",
			),
		);
		if (
			!record ||
			record.ownerAppId !== input.ownerAppId ||
			record.userId !== input.userId ||
			record.namespace !== input.namespace
		) {
			return undefined;
		}

		if (foreignRead) {
			await this.assertApprovedAccess(input);
		}
		return record.data;
	}

	private async assertApprovedAccess(input: MiniLinkReadInput): Promise<void> {
		const grant = asGrant(
			storedValue(
				await this.storage.get(grantKey(input.ownerAppId, this.appId, input.userId, input.namespace)),
				"mini-link-grant",
			),
		);
		if (
			!matchesGrant(grant, input.ownerAppId, this.appId, input.userId, input.namespace) ||
			grant.status !== "approved"
		) {
			throw new MiniLinkError(
				"access_denied",
				`${this.appId} cannot read ${input.ownerAppId}/${input.namespace}; grant status is ${grant?.status ?? "missing"}`,
			);
		}
	}

	private async writeAccessStatus(
		input: MiniLinkAccessDecisionInput,
		status: MiniLinkGrantStatus,
	): Promise<MiniLinkGrant> {
		this.assertDecisionInput(input);
		if (input.consumerAppId === this.appId) {
			throw new MiniLinkError("self_link", "an app cannot grant access to itself");
		}

		const key = grantKey(this.appId, input.consumerAppId, input.userId, input.namespace);
		const stored = asGrant(storedValue(await this.storage.get(key), "mini-link-grant"));
		const existing = matchesGrant(stored, this.appId, input.consumerAppId, input.userId, input.namespace)
			? stored
			: undefined;
		if (!existing) {
			throw new MiniLinkError("grant_not_found", "the consumer app has not requested this access");
		}

		const grant: MiniLinkGrant = {
			...existing,
			status,
			updatedAt: this.now(),
		};
		if (!(await this.storage.set(key, grantDocument(grant)))) {
			throw new MiniLinkError("storage_write_failed", "the access decision could not be stored");
		}
		return grant;
	}

	private assertSubject(input: MiniLinkSubjectInput): void {
		assertPart("userId", input.userId);
		assertPart("namespace", input.namespace);
	}

	private assertReadInput(input: MiniLinkReadInput): void {
		assertPart("ownerAppId", input.ownerAppId);
		this.assertSubject(input);
	}

	private assertLookupInput(input: MiniLinkAccessLookupInput): void {
		this.assertReadInput(input);
		assertPart("consumerAppId", input.consumerAppId);
	}

	private assertDecisionInput(input: MiniLinkAccessDecisionInput): void {
		this.assertSubject(input);
		assertPart("consumerAppId", input.consumerAppId);
	}
}
