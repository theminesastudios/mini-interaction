import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import { MiniInteraction } from "./MiniInteraction.js";

async function withTempModule(files: Record<string, string>, run: (directory: string) => Promise<void>) {
	const directory = await mkdtemp(path.join(tmpdir(), "mini-interaction-"));
	try {
		for (const [name, source] of Object.entries(files)) {
			await mkdir(path.dirname(path.join(directory, name)), { recursive: true });
			await writeFile(path.join(directory, name), source);
		}
		await run(directory);
	} finally {
		await rm(directory, { recursive: true, force: true });
	}
}

function applicationCommand(type: number, name = "Info") {
	return {
		type: 2,
		id: `interaction-${type}`,
		token: "token",
		application_id: "app",
		version: 1,
		data: { id: "command", name, type },
	};
}

test("compat dispatch indexes same-named commands by application command type", async () => {
	await withTempModule({
		"info.mjs": `export default [
			{ data: { name: "Info", type: 1 }, handler: () => ({ type: 4, data: { content: "slash" } }) },
			{ data: { name: "Info", type: 2 }, handler: () => ({ type: 4, data: { content: "user" } }) }
		];`,
	}, async (commandsDirectory) => {
		const mini = new MiniInteraction({
			commandsDirectory,
			applicationId: "app",
			token: "token",
		});

		const slash = await (mini as unknown as { dispatch(interaction: unknown): Promise<{ data?: { content?: string } }> })
			.dispatch(applicationCommand(1));
		const user = await (mini as unknown as { dispatch(interaction: unknown): Promise<{ data?: { content?: string } }> })
			.dispatch(applicationCommand(2));

		assert.equal(slash.data?.content, "slash");
		assert.equal(user.data?.content, "user");
	});
});

test("compat response state is cleaned up after dispatch", async () => {
	await withTempModule({
		"ping.mjs": `export default {
			data: { name: "ping", type: 1 },
			handler: (interaction) => { interaction.deferReply(); }
		};`,
	}, async (commandsDirectory) => {
		const mini = new MiniInteraction({
			commandsDirectory,
			applicationId: "app",
			token: "token",
		});
		const states = (mini as unknown as { responseStates: Map<string, string> }).responseStates;

		await (mini as unknown as { dispatch(interaction: unknown): Promise<unknown> })
			.dispatch(applicationCommand(1, "ping"));

		assert.equal(states.size, 0);
	});
});


test("invalid command modules do not break component dispatch", async () => {
	await withTempModule({
		"commands/broken.mjs": `export default { data: undefined, handler: () => ({ type: 4 }) };`,
		"components/button.mjs": `export default { customId: "ok", handler: () => ({ type: 4, data: { content: "component" } }) };`,
	}, async (root) => {
		const mini = new MiniInteraction({
			commandsDirectory: path.join(root, "commands"),
			componentsDirectory: path.join(root, "components"),
			applicationId: "app",
			token: "token",
		});
		const interaction = {
			type: 3,
			id: "component-interaction",
			token: "token",
			application_id: "app",
			version: 1,
			data: { custom_id: "ok", component_type: 2 },
		};

		const response = await (mini as unknown as { dispatch(interaction: unknown): Promise<{ data?: { content?: string } }> })
			.dispatch(interaction);

		assert.equal(response.data?.content, "component");
	});
});

test("cloudflare OAuth callback rejects a missing state before exchanging the code", async () => {
	const mini = new MiniInteraction({ applicationId: "app", token: "token" });
	const handler = mini.cloudflareOAuthCallback({
		templates: {
			success: { html: "success" },
			missingCode: { html: "missing-code" },
			oauthError: { html: "oauth-error" },
			invalidState: { html: "invalid-state" },
			serverError: { html: "server-error" },
		},
	});

	const response = await handler(
		new Request("https://example.com/callback?code=abc"),
		{},
		{ waitUntil: () => {} },
	);

	assert.equal(response.status, 200);
	assert.equal(await response.text(), "invalid-state");
});
