import assert from "node:assert/strict";
import { test } from "node:test";

import {
	createGitHubWebhooks,
	verifyGitHubWebhookRequest,
	type GitHubWebhookContext,
} from "./index.js";

const SECRET = "webhook-secret";

async function sign(body: string, secret = SECRET): Promise<string> {
	const key = await crypto.subtle.importKey(
		"raw",
		new TextEncoder().encode(secret),
		{ name: "HMAC", hash: "SHA-256" },
		false,
		["sign"],
	);
	const digest = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(body));
	return `sha256=${Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("")}`;
}

async function webhookRequest(
	event: string,
	payload: unknown,
	options: { secret?: string; delivery?: string; omitSignature?: boolean } = {},
): Promise<Request> {
	const body = JSON.stringify(payload);
	const headers = new Headers({
		"content-type": "application/json",
		"x-github-event": event,
		"x-github-delivery": options.delivery ?? "delivery-1",
	});
	if (!options.omitSignature) headers.set("x-hub-signature-256", await sign(body, options.secret));
	return new Request("https://example.com/github", { method: "POST", headers, body });
}

test("one chainable endpoint verifies and routes a push with useful context", async () => {
	const seen: Array<{ after: string; ctx: GitHubWebhookContext }> = [];
	const github = createGitHubWebhooks({ secret: SECRET }).onPush((payload, ctx) => {
		seen.push({ after: payload.after, ctx });
	});

	const response = await github.fetch(await webhookRequest("push", {
		ref: "refs/heads/main",
		after: "abc123",
		repository: { id: 1, full_name: "o/r" },
		sender: { id: 2, login: "neo" },
		installation: { id: 3 },
	}));

	assert.equal(response.status, 204);
	assert.equal(seen.length, 1);
	assert.equal(seen[0]?.after, "abc123");
	assert.equal(seen[0]?.ctx.event, "push");
	assert.equal(seen[0]?.ctx.delivery, "delivery-1");
	assert.equal(seen[0]?.ctx.repository?.full_name, "o/r");
	assert.equal(seen[0]?.ctx.sender?.login, "neo");
	assert.equal(seen[0]?.ctx.installationId, 3);
});

test("action-specific pull request handlers win over the wildcard handler", async () => {
	const calls: string[] = [];
	const github = createGitHubWebhooks({ secret: SECRET })
		.onPullRequest((payload) => {
			calls.push(`any:${payload.action}`);
		})
		.onPullRequest("opened", (payload) => {
			calls.push(`opened:${payload.number}`);
		});

	await github.fetch(await webhookRequest("pull_request", { action: "opened", number: 12 }));
	await github.fetch(await webhookRequest("pull_request", { action: "closed", number: 13 }));

	assert.deepEqual(calls, ["opened:12", "any:closed"]);
});

test("workflow run completion is a first-class minimal-code handler", async () => {
	const conclusions: Array<string | null> = [];
	const github = createGitHubWebhooks({ secret: SECRET })
		.onWorkflowRun("completed", (payload) => {
			conclusions.push(payload.workflow_run.conclusion);
		});

	const response = await github.fetch(await webhookRequest("workflow_run", {
		action: "completed",
		workflow_run: { conclusion: "success" },
	}));

	assert.equal(response.status, 204);
	assert.deepEqual(conclusions, ["success"]);
});

test("milestone events have typed action helpers", async () => {
	const titles: string[] = [];
	const github = createGitHubWebhooks({ secret: SECRET })
		.onMilestone("closed", (payload) => {
			titles.push(payload.milestone.title);
		});

	const response = await github.fetch(await webhookRequest("milestone", {
		action: "closed",
		milestone: { title: "v1.0" },
	}));

	assert.equal(response.status, 204);
	assert.deepEqual(titles, ["v1.0"]);
});

test("bad signatures are rejected before handlers run", async () => {
	let dispatched = false;
	const github = createGitHubWebhooks({ secret: SECRET }).onPush(() => {
		dispatched = true;
	});

	const response = await github.fetch(await webhookRequest("push", {}, { secret: "wrong-secret" }));
	assert.equal(response.status, 401);
	assert.equal(dispatched, false);
});

test("missing signatures and malformed JSON are client errors", async () => {
	const github = createGitHubWebhooks({ secret: SECRET });
	const missing = await github.fetch(await webhookRequest("push", {}, { omitSignature: true }));
	assert.equal(missing.status, 401);

	const malformedBody = "{not-json";
	const malformed = await github.fetch(new Request("https://example.com/github", {
		method: "POST",
		body: malformedBody,
		headers: {
			"x-github-event": "push",
			"x-github-delivery": "delivery-1",
			"x-hub-signature-256": await sign(malformedBody),
		},
	}));
	assert.equal(malformed.status, 400);
});

test("handler failures produce 500 so GitHub retries unless onError handles them", async () => {
	const failing = createGitHubWebhooks({ secret: SECRET }).onPush(() => {
		throw new Error("boom");
	});
	assert.equal((await failing.fetch(await webhookRequest("push", {}))).status, 500);

	const errors: string[] = [];
	const handled = createGitHubWebhooks({ secret: SECRET })
		.onPush(() => {
			throw new Error("boom");
		})
		.onError((error, request) => {
			errors.push(`${request.event}:${(error as Error).message}`);
		});
	assert.equal((await handled.fetch(await webhookRequest("push", {}))).status, 204);
	assert.deepEqual(errors, ["push:boom"]);
});

test("waitUntil acks immediately while preserving asynchronous handler work", async () => {
	const pending: Promise<unknown>[] = [];
	let completed = false;
	const github = createGitHubWebhooks({
		secret: SECRET,
		waitUntil(promise) {
			pending.push(promise);
		},
	}).onPush(async () => {
		await new Promise((resolve) => setTimeout(resolve, 1));
		completed = true;
	});

	const response = await github.fetch(await webhookRequest("push", {}));
	assert.equal(response.status, 204);
	assert.equal(completed, false);
	await Promise.all(pending);
	assert.equal(completed, true);
});

test("generic event registration covers other GitHub events and onAny is a fallback", async () => {
	const calls: string[] = [];
	const github = createGitHubWebhooks({ secret: SECRET })
		.on("repository", "created", () => {
			calls.push("repository-created");
		})
		.onAny((payload, ctx) => {
			calls.push(`any:${ctx.event}`);
		});

	await github.fetch(await webhookRequest("repository", { action: "created" }));
	await github.fetch(await webhookRequest("star", { action: "created" }));

	assert.deepEqual(calls, ["repository-created", "any:star"]);
});

test("verifyGitHubWebhookRequest returns the event, delivery and parsed payload", async () => {
	const body = JSON.stringify({ action: "published", release: { tag_name: "v1.0.0" } });
	const verified = await verifyGitHubWebhookRequest({
		body,
		signature: await sign(body),
		event: "release",
		delivery: "delivery-2",
		secret: SECRET,
	});

	assert.equal(verified.event, "release");
	assert.equal(verified.delivery, "delivery-2");
	assert.equal(verified.payload.action, "published");
});
