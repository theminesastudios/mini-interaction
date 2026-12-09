import assert from "node:assert/strict";
import { test } from "node:test";

import { ComponentType } from "discord-api-types/v10";

import { DiscordRestClient } from "../core/http/DiscordRestClient.js";
import {
	DEVIN_FREE_CLOUD_MODE,
	DevinClient,
	DevinPaidSessionRefusalError,
	type DevinSession,
	type DevinSessionMessage,
} from "./DevinClient.js";
import {
	DevinDiscordBridge,
	MemoryDevinBridgeStore,
	buildDevinReplyModal,
	buildDevinSessionComponents,
	extractDevinDecision,
	parseDevinComponentCustomId,
	parseDevinReplyModalCustomId,
} from "./DevinDiscordBridge.js";

type CapturedCall = {
	url: string;
	method: string;
	body?: unknown;
	authorization?: string | null;
};

function session(overrides: Partial<DevinSession> = {}): DevinSession {
	return {
		session_id: "devin-abc",
		url: "https://app.devin.ai/sessions/abc",
		status: "running",
		status_detail: "waiting_for_user",
		title: "Bridge test",
		org_id: "org-test",
		created_at: 1,
		updated_at: 2,
		acus_consumed: 0,
		devin_mode: null,
		tags: [],
		pull_requests: [],
		...overrides,
	};
}

function message(messageText: string, source: "devin" | "user" = "devin"): DevinSessionMessage {
	return {
		event_id: `event-${source}-${messageText.length}`,
		source,
		message: messageText,
		created_at: 1,
		username: source === "user" ? "Neo" : null,
	};
}

function fetchRouter(
	handler: (call: CapturedCall) => Response | Promise<Response>,
): { fetchImpl: typeof fetch; calls: CapturedCall[] } {
	const calls: CapturedCall[] = [];
	const fetchImpl = (async (url: string | URL | Request, init?: RequestInit) => {
		const headers = new Headers(init?.headers);
		const call: CapturedCall = {
			url: String(url),
			method: init?.method ?? "GET",
			body: typeof init?.body === "string" ? JSON.parse(init.body) : undefined,
			authorization: headers.get("authorization"),
		};
		calls.push(call);
		return handler(call);
	}) as typeof fetch;
	return { fetchImpl, calls };
}

function json(body: unknown, status = 200): Response {
	return new Response(JSON.stringify(body), { status });
}

test("DevinClient creates only the experimental Free cloud mode", async () => {
	const created = session();
	const { fetchImpl, calls } = fetchRouter((call) => {
		assert.equal(call.url, "https://api.devin.ai/v3/organizations/org-test/sessions");
		return json(created);
	});
	const client = new DevinClient({ token: "cog_test", orgId: "org-test", fetch: fetchImpl });

	const result = await client.createFreeCloudSession({
		prompt: "Fix the bug",
		title: "Bug fix",
		repos: ["o/r"],
		createAsUserId: "user-123",
	});

	assert.equal(result.session_id, created.session_id);
	assert.equal(calls[0].authorization, "Bearer cog_test");
	assert.deepEqual(calls[0].body, {
		prompt: "Fix the bug",
		title: "Bug fix",
		devin_mode: DEVIN_FREE_CLOUD_MODE,
		repos: ["o/r"],
		create_as_user_id: "user-123",
	});
});

test("DevinClient terminates and refuses a session that resolves to a billed mode", async () => {
	const billed = session({ devin_mode: "normal" });
	const { fetchImpl, calls } = fetchRouter((call) => {
		if (call.method === "DELETE") return json({ ...billed, status: "exit" });
		return json(billed);
	});
	const client = new DevinClient({ token: "cog_test", orgId: "org-test", fetch: fetchImpl });

	await assert.rejects(
		() => client.createFreeCloudSession({ prompt: "Do work" }),
		(error) => error instanceof DevinPaidSessionRefusalError,
	);
	assert.equal(calls[1].method, "DELETE");
	assert.equal(calls[1].url, "https://api.devin.ai/v3/organizations/org-test/sessions/devin-abc");
});

test("DevinClient pages session messages and posts replies", async () => {
	const first = message("first");
	const second = message("second");
	const { fetchImpl, calls } = fetchRouter((call) => {
		if (call.method === "POST") return json(session());
		const url = new URL(call.url);
		if (url.searchParams.get("after") === "cursor-1") {
			return json({ items: [second], end_cursor: null, has_next_page: false });
		}
		return json({ items: [first], end_cursor: "cursor-1", has_next_page: true });
	});
	const client = new DevinClient({ token: "cog_test", orgId: "org-test", fetch: fetchImpl });

	assert.deepEqual(await client.listAllMessages("abc"), [first, second]);
	await client.sendMessage("abc", "Yes");

	assert.equal(calls[1].url, "https://api.devin.ai/v3/organizations/org-test/sessions/devin-abc/messages?after=cursor-1&first=100");
	assert.equal(calls[2].method, "POST");
	assert.deepEqual(calls[2].body, { message: "Yes" });
});

test("extractDevinDecision reads numbered options and yes-no questions", () => {
	const numbered = extractDevinDecision([
		"I can implement this in two ways. Which one should I use?",
		"1. Use MongoDB",
		"2. Use Cloudflare D1",
	].join("\n"));
	assert.deepEqual(numbered, {
		question: "I can implement this in two ways. Which one should I use?",
		options: ["Use MongoDB", "Use Cloudflare D1"],
	});

	const yesNo = extractDevinDecision("Should I open the PR now?");
	assert.deepEqual(yesNo, { question: "Should I open the PR now?", options: ["Yes", "No"] });
	assert.equal(extractDevinDecision("Here is the update."), null);
});

test("the reply modal carries a decision select, text input, and file upload", () => {
	const rows = buildDevinSessionComponents("devin-abc", "https://example.com", {
		question: "Should I continue?",
		options: ["Yes", "No"],
	});
	assert.equal(rows.length, 1);
	assert.equal(rows[0].components.length, 4);

	const modal = buildDevinReplyModal("devin-abc", ["MongoDB", "D1", "KV"]);
	const labels = modal.components as Array<{ component?: { type: number; custom_id?: string; options?: Array<{ value: string }> } }>;
	const select = labels.map((label) => label.component).find((component) => component?.type === ComponentType.StringSelect);
	assert.ok(select);
	assert.deepEqual(select?.options?.map((option) => option.value), ["0:MongoDB", "1:D1", "2:KV"]);
	assert.ok(labels.some((label) => label.component?.type === ComponentType.TextInput));
	assert.ok(labels.some((label) => label.component?.type === ComponentType.FileUpload));

	assert.deepEqual(parseDevinComponentCustomId("dv:ds:devin-abc"), {
		type: "decision-select",
		sessionId: "devin-abc",
	});
	assert.equal(parseDevinReplyModalCustomId(buildDevinReplyModal("devin-abc").custom_id), "devin-abc");
});

test("syncSession renders and edits the attached Discord message once per content change", async () => {
	const devinCalls: CapturedCall[] = [];
	const discordCalls: CapturedCall[] = [];
	const sessionSnapshot = session();
	const messages = [message("Should I continue?")];

	const devinFetch = (async (url: string | URL | Request, init?: RequestInit) => {
		const call = {
			url: String(url),
			method: init?.method ?? "GET",
			body: typeof init?.body === "string" ? JSON.parse(init.body) : undefined,
		};
		devinCalls.push(call);
		if (new URL(call.url).pathname.endsWith("/messages")) return json({ items: messages, end_cursor: null, has_next_page: false });
		return json(sessionSnapshot);
	}) as typeof fetch;

	const discordFetch = (async (url: string | URL | Request, init?: RequestInit) => {
		const call = {
			url: String(url),
			method: init?.method ?? "GET",
			body: typeof init?.body === "string" ? JSON.parse(init.body) : undefined,
		};
		discordCalls.push(call);
		return json({ id: "message-1", channel_id: "channel-1" });
	}) as typeof fetch;

	const bridge = new DevinDiscordBridge({
		devin: new DevinClient({ token: "cog_test", orgId: "org-test", fetch: devinFetch }),
		discord: new DiscordRestClient({ token: "discord", applicationId: "app", fetchImplementation: discordFetch }),
		store: new MemoryDevinBridgeStore(),
	});
	await bridge.attachSession("devin-abc", "channel-1", "message-1");

	const firstSync = await bridge.syncSession("devin-abc");
	const secondSync = await bridge.syncSession("devin-abc");

	assert.equal(firstSync.changed, true);
	assert.equal(secondSync.changed, false);
	assert.equal(discordCalls.length, 1);
	assert.equal(discordCalls[0].method, "PATCH");
	assert.equal(discordCalls[0].url, "https://discord.com/api/v10/channels/channel-1/messages/message-1");
	const body = discordCalls[0].body as {
		flags: number;
		components: Array<{ type: number; components: Array<{ type: number; content?: string; components?: unknown[] }> }>;
	};
	assert.equal(body.flags, 32768);
	const container = body.components[0];
	assert.equal(container.type, ComponentType.Container);
	const flat = JSON.stringify(container);
	assert.match(flat, /Devin asks/);
	assert.match(flat, /waiting_for_user/);
	const rows = container.components.filter((component) => component.type === ComponentType.ActionRow);
	assert.equal(rows.length, 1);
	assert.equal((rows[0].components as unknown[]).length, 4);
});

test("syncSession mirrors new Devin messages as thread messages and reposts the panel", async () => {
	const discordCalls: CapturedCall[] = [];
	const sessionSnapshot = session();
	const history = [message("Should I continue?")];
	let liveMessages = [...history];

	const devinFetch = (async (url: string | URL | Request) => {
		if (new URL(String(url)).pathname.endsWith("/messages")) {
			return json({ items: liveMessages, end_cursor: null, has_next_page: false });
		}
		return json(sessionSnapshot);
	}) as typeof fetch;
	const discordFetch = (async (url: string | URL | Request, init?: RequestInit) => {
		discordCalls.push({
			url: String(url),
			method: init?.method ?? "GET",
			body: typeof init?.body === "string" ? JSON.parse(init.body) : undefined,
		});
		return json({ id: `message-${discordCalls.length}`, channel_id: "channel-1" });
	}) as typeof fetch;

	const bridge = new DevinDiscordBridge({
		devin: new DevinClient({ token: "cog_test", orgId: "org-test", fetch: devinFetch }),
		discord: new DiscordRestClient({ token: "discord", applicationId: "app", fetchImplementation: discordFetch }),
		store: new MemoryDevinBridgeStore(),
	});
	await bridge.attachSession("devin-abc", "channel-1", "message-1");

	await bridge.syncSession("devin-abc");
	assert.equal(discordCalls.length, 1);
	assert.equal(discordCalls[0].method, "PATCH");

	liveMessages = [...liveMessages, message("Here is the plan.")];
	const sync = await bridge.syncSession("devin-abc");

	assert.equal(sync.state.mirroredCount, 2);
	const mirrorPost = discordCalls[1];
	assert.equal(mirrorPost.method, "POST");
	assert.equal(mirrorPost.url, "https://discord.com/api/v10/channels/channel-1/messages");
	assert.equal((mirrorPost.body as { content: string }).content, "**Devin:**\nHere is the plan.");
	const deletion = discordCalls[2];
	assert.equal(deletion.method, "DELETE");
	assert.match(deletion.url, /messages\/message-1$/);
	const repost = discordCalls[3];
	assert.equal(repost.method, "POST");
	assert.equal((repost.body as { flags: number }).flags, 32768);

	// History existing before bridging is never mirrored.
	const firstSyncCount = discordCalls.length;
	await bridge.syncSession("devin-abc");
	assert.equal(discordCalls.length, firstSyncCount);
});

test("session controls reject Discord users other than the recorded owner", async () => {
	const bridge = new DevinDiscordBridge({
		devin: new DevinClient({ token: "cog_test", orgId: "org-test", fetch: async () => json(session()) }),
		discord: new DiscordRestClient({ token: "discord", applicationId: "app", fetchImplementation: async () => json({}) }),
		store: new MemoryDevinBridgeStore(),
	});
	await bridge.attachSession("devin-abc", "channel-1", "message-1", "owner-user");

	await assert.rejects(
		() => bridge.handleComponent("dv:rf:devin-abc", [], "other-user"),
		/Discord user is not allowed/,
	);
});

test("handleComponent forwards select-menu decisions to Devin", async () => {
	const sentMessages: string[] = [];
	const devinFetch = (async (url: string | URL | Request, init?: RequestInit) => {
		if (init?.method === "POST") {
			const body = JSON.parse(String(init.body)) as { message: string };
			sentMessages.push(body.message);
			return json(session());
		}
		if (new URL(String(url)).pathname.endsWith("/messages")) return json({ items: [], end_cursor: null, has_next_page: false });
		return json(session());
	}) as typeof fetch;
	const discordFetch = (async () => json({ id: "message-1", channel_id: "channel-1" })) as typeof fetch;
	const bridge = new DevinDiscordBridge({
		devin: new DevinClient({ token: "cog_test", orgId: "org-test", fetch: devinFetch }),
		discord: new DiscordRestClient({ token: "discord", applicationId: "app", fetchImplementation: discordFetch }),
		store: new MemoryDevinBridgeStore(),
	});
	await bridge.attachSession("devin-abc", "channel-1", "message-1");

	const result = await bridge.handleComponent("dv:ds:devin-abc", ["1:Cloudflare D1"]);

	assert.equal(result.handled, true);
	assert.deepEqual(sentMessages, ["Cloudflare D1"]);
});

test("handleReplyModal uploads Discord attachments to Devin and links them in the message", async () => {
	const sent: Array<{ message: string; attachment_urls?: string[] }> = [];
	const uploads: string[] = [];
	const devinFetch = (async (url: string | URL | Request, init?: RequestInit) => {
		const pathname = new URL(String(url)).pathname;
		if (init?.body instanceof FormData) {
			uploads.push(pathname);
			return json({ attachment_id: "att-1", name: "spec.txt", url: "https://files.devin.ai/att-1" });
		}
		if (init?.method === "POST" && pathname.endsWith("/messages")) {
			sent.push(JSON.parse(String(init.body)) as { message: string; attachment_urls?: string[] });
			return json(session());
		}
		if (pathname.endsWith("/messages")) return json({ items: [], end_cursor: null, has_next_page: false });
		return json(session());
	}) as typeof fetch;
	const discordFetch = (async () => json({ id: "message-1", channel_id: "channel-1" })) as typeof fetch;
	const bridge = new DevinDiscordBridge({
		devin: new DevinClient({ token: "cog_test", orgId: "org-test", fetch: devinFetch }),
		discord: new DiscordRestClient({ token: "discord", applicationId: "app", fetchImplementation: discordFetch }),
		store: new MemoryDevinBridgeStore(),
	});
	await bridge.attachSession("devin-abc", "channel-1", "message-1");

	const originalFetch = globalThis.fetch;
	globalThis.fetch = (async () => new Response(new Blob(["file-contents"]))) as typeof fetch;
	try {
		await bridge.handleReplyModal("dv:rm:devin-abc", {
			text: "here is the spec",
			decision: "Option A",
			files: [{ url: "https://cdn.discordapp.com/attachments/x/spec.txt", filename: "spec.txt" }],
		});
	} finally {
		globalThis.fetch = originalFetch;
	}

	assert.equal(uploads.length, 1);
	assert.match(uploads[0], /\/attachments$/);
	assert.deepEqual(sent, [
		{ message: "Option A\nhere is the spec", attachment_urls: ["https://files.devin.ai/att-1"] },
	]);
});
