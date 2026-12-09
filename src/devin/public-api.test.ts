import assert from "node:assert/strict";
import { test } from "node:test";

import {
	DEVIN_FREE_CLOUD_MODE,
	DevinClient,
	DevinDiscordBridge,
	MemoryDevinBridgeStore,
	buildDevinReplyModal,
	extractDevinDecision,
	type CreateBridgedFreeSessionOptions,
	type DevinBridgeState,
} from "./index.js";

test("the package barrel re-exports the Devin bridge surface", () => {
	assert.equal(typeof DevinClient, "function");
	assert.equal(typeof DevinDiscordBridge, "function");
	assert.equal(typeof MemoryDevinBridgeStore, "function");
	assert.equal(typeof buildDevinReplyModal, "function");
	assert.equal(typeof extractDevinDecision, "function");
	assert.equal(DEVIN_FREE_CLOUD_MODE, "free-for-teams");

	const createOptions: CreateBridgedFreeSessionOptions = {
		channelId: "channel",
		ownerUserId: "discord-user",
		prompt: "Work on a task",
	};
	const state: DevinBridgeState = { channelId: "channel" };

	assert.equal(createOptions.prompt, "Work on a task");
	assert.equal(state.channelId, "channel");
});
