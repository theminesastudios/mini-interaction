import { test } from "node:test";
import assert from "node:assert/strict";

/**
 * Guards the package entrypoint.
 *
 * `tsc --noEmit` on the library itself cannot catch a broken barrel export —
 * only a consumer importing from the published entrypoint can. This file is
 * that consumer, so a missing or renamed export fails here instead of in
 * someone's app.
 */
import {
	ApplicationIdentityProfileError,
	command,
	component,
	entryPointCommand,
	messageCommand,
	modal,
	userCommand,
	DiscordRestApiError,
	DiscordRestClient,
	DynamicFieldType,
	isPublicMediaUrl,
	type ApplicationIdentityProfile,
	type DynamicFieldType as DynamicFieldTypeAlias,
	type DynamicProfileField,
	type SendGameStatsOptions,
} from "./index.js";

test("the package barrel re-exports the Game Stats surface", () => {
	assert.equal(typeof DiscordRestClient, "function");
	assert.equal(typeof DiscordRestApiError, "function");
	assert.equal(typeof ApplicationIdentityProfileError, "function");
	assert.equal(typeof isPublicMediaUrl, "function");
	assert.equal(typeof command, "function");
	assert.equal(typeof userCommand, "function");
	assert.equal(typeof messageCommand, "function");
	assert.equal(typeof entryPointCommand, "function");
	assert.equal(typeof component, "function");
	assert.equal(typeof modal, "function");
	assert.equal(DynamicFieldType.Media, 3);

	// Types must resolve through the barrel too, not just the values.
	const field: DynamicProfileField = {
		type: DynamicFieldType.Number,
		name: "wins",
		value: 3,
	};
	const kind: DynamicFieldTypeAlias = DynamicFieldType.String;
	const options: SendGameStatsOptions = {
		userId: "1",
		providerIssuedUserId: "2",
		mode: "merge",
	};
	const profile: ApplicationIdentityProfile = { username: "ada" };

	assert.equal(field.type, 2);
	assert.equal(kind, 1);
	assert.equal(options.mode, "merge");
	assert.equal(profile.username, "ada");
});
