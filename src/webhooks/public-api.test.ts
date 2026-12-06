import { test } from "node:test";
import assert from "node:assert/strict";

import {
	InvalidWebhookEventSignatureError,
	WebhookEventEndpoint,
	WebhookEventPayloadType,
	WebhookEventRouter,
	WebhookEventType,
	isWebhookEventPayload,
	verifyWebhookEventRequest,
	type WebhookEventPayloadOf,
	type WebhookEventRequest,
} from "./index.js";

test("the package barrel re-exports the Webhook Events surface", () => {
	assert.equal(typeof WebhookEventRouter, "function");
	assert.equal(typeof WebhookEventEndpoint, "function");
	assert.equal(typeof verifyWebhookEventRequest, "function");
	assert.equal(typeof InvalidWebhookEventSignatureError, "function");
	assert.equal(typeof isWebhookEventPayload, "function");
	assert.equal(WebhookEventPayloadType.Ping, 0);
	assert.equal(WebhookEventType.ApplicationDeauthorized, "APPLICATION_DEAUTHORIZED");

	const payload: WebhookEventPayloadOf<"APPLICATION_AUTHORIZED"> = {
		version: 1,
		application_id: "app-1",
		type: WebhookEventPayloadType.Event,
		event: {
			type: WebhookEventType.ApplicationAuthorized,
			timestamp: "2026-09-18T00:00:00.000000",
			data: {
				user: {
					id: "u1",
					username: "ada",
					discriminator: "0",
					global_name: null,
					avatar: null,
				},
				scopes: ["identify"],
			},
		},
	};
	const request: WebhookEventRequest = payload;

	assert.equal(request.application_id, "app-1");
});
