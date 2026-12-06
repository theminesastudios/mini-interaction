import test from "node:test";
import assert from "node:assert/strict";
import { ComponentType } from "discord-api-types/v10";

import { normaliseInteractionMessageData } from "./interactionMessageHelpers.js";

const container = {
	type: ComponentType.Container,
	components: [],
};

test("interaction responses reject legacy content mixed with Components V2", () => {
	assert.throws(
		() => normaliseInteractionMessageData({ content: "legacy", components: [container as never] }),
		/content cannot be used together with the IsComponentsV2 flag/,
	);
	assert.throws(
		() => normaliseInteractionMessageData({ embeds: [{}], components: [container as never] }),
		/embeds cannot be used together with the IsComponentsV2 flag/,
	);
});

test("interaction responses allow pure Components V2 payloads", () => {
	const payload = normaliseInteractionMessageData({ components: [container as never] });
	assert.equal((payload?.flags as number) & 32768, 32768);
});

test("ephemeral convenience maps to Discord message flags", () => {
	const payload = normaliseInteractionMessageData({
		content: "private",
		ephemeral: true,
	});

	assert.equal(payload?.flags, 64);
	assert.equal("ephemeral" in payload!, false);
});
