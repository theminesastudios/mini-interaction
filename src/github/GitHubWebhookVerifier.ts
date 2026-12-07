import type { GitHubWebhookPayload, GitHubWebhookRequest } from "./GitHubWebhookEvents.js";

export class InvalidGitHubWebhookSignatureError extends Error {
	constructor(message = "invalid signature") {
		super(`[GitHubWebhookVerifier] ${message}`);
		this.name = "InvalidGitHubWebhookSignatureError";
	}
}

export type VerifyGitHubWebhookRequest = {
	/** The raw request body, before parsing. Re-serialized JSON will not match the signature. */
	body: string | Uint8Array;
	/** The `X-Hub-Signature-256` header. */
	signature?: string;
	/** The `X-GitHub-Event` header. */
	event?: string;
	/** The `X-GitHub-Delivery` header. */
	delivery?: string;
	/** The webhook secret configured in GitHub. */
	secret: string;
};

/**
 * Verifies and parses one GitHub webhook delivery using HMAC-SHA256.
 * Works with WebCrypto only, so it is safe for Workers and edge runtimes.
 */
export async function verifyGitHubWebhookRequest(
	request: VerifyGitHubWebhookRequest,
): Promise<GitHubWebhookRequest> {
	if (!request.signature) {
		throw new InvalidGitHubWebhookSignatureError("missing X-Hub-Signature-256 header");
	}
	if (!request.event || !request.delivery) {
		throw new TypeError("[GitHubWebhookVerifier] missing X-GitHub-Event or X-GitHub-Delivery header");
	}

	const bodyBytes =
		typeof request.body === "string"
			? new TextEncoder().encode(request.body)
			: new Uint8Array(request.body);
	const key = await crypto.subtle.importKey(
		"raw",
		new TextEncoder().encode(request.secret),
		{ name: "HMAC", hash: "SHA-256" },
		false,
		["sign"],
	);
	const digest = await crypto.subtle.sign("HMAC", key, bodyBytes);
	const expected = `sha256=${toHex(new Uint8Array(digest))}`;
	if (!constantTimeEqual(expected, request.signature.toLowerCase())) {
		throw new InvalidGitHubWebhookSignatureError();
	}

	const text = typeof request.body === "string" ? request.body : new TextDecoder().decode(request.body);
	return {
		event: request.event,
		delivery: request.delivery,
		payload: JSON.parse(text) as GitHubWebhookPayload,
	};
}

function toHex(bytes: Uint8Array): string {
	return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function constantTimeEqual(left: string, right: string): boolean {
	if (left.length !== right.length) return false;
	let difference = 0;
	for (let index = 0; index < left.length; index += 1) {
		difference |= left.charCodeAt(index) ^ right.charCodeAt(index);
	}
	return difference === 0;
}
