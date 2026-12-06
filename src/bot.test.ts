import { test } from "node:test";
import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";

import { command, component, createBot, defineCommand, defineComponent } from "./bot.js";
import { CommandBuilder } from "./commands/CommandBuilder.js";

const timestamp = "1700000000";
const keyPair = (await webcrypto.subtle.generateKey({ name: "Ed25519" }, true, [
	"sign",
	"verify",
])) as unknown as { publicKey: CryptoKey; privateKey: CryptoKey };
const publicKey = Buffer.from(
	await webcrypto.subtle.exportKey("raw", keyPair.publicKey),
).toString("hex");

async function signedRequest(body: string): Promise<Request> {
	const message = new TextEncoder().encode(timestamp + body);
	const signature = Buffer.from(
		await webcrypto.subtle.sign({ name: "Ed25519" }, keyPair.privateKey, message),
	).toString("hex");

	return new Request("https://example.com/interactions", {
		method: "POST",
		headers: {
			"content-type": "application/json",
			"x-signature-ed25519": signature,
			"x-signature-timestamp": timestamp,
		},
		body,
	});
}

function commandBody(name = "ping"): string {
	return JSON.stringify({
		type: 2,
		id: `interaction-${name}`,
		token: "token",
		application_id: "app",
		version: 1,
		data: { id: "command-id", name, type: 1 },
	});
}

test("createBot handles a signed ping", async () => {
	const bot = createBot({ publicKey });
	const body = JSON.stringify({ type: 1, id: "ping", token: "token", application_id: "app", version: 1 });

	const response = await bot.fetch(await signedRequest(body));

	assert.equal(response.status, 200);
	assert.deepEqual(await response.json(), { type: 1 });
});

test("createBot dispatches a slash command through one simple handler", async () => {
	const bot = createBot({ publicKey });
	bot.command("ping", (interaction) => interaction.reply({ content: "Pong!" }));

	const response = await bot.fetch(await signedRequest(commandBody()));

	assert.equal(response.status, 200);
	assert.deepEqual(await response.json(), {
		type: 4,
		data: { content: "Pong!" },
	});
});

test("createBot rejects an invalid signature", async () => {
	const bot = createBot({ publicKey });
	const request = new Request("https://example.com/interactions", {
		method: "POST",
		headers: {
			"x-signature-ed25519": "00".repeat(64),
			"x-signature-timestamp": timestamp,
		},
		body: commandBody(),
	});

	const response = await bot.fetch(request);

	assert.equal(response.status, 401);
});

test("builder-defined commands can be synced to Discord", async () => {
	const calls: Array<{ url: string; init?: RequestInit }> = [];
	const fetchImplementation: typeof fetch = async (url, init) => {
		calls.push({ url: String(url), init });
		return new Response("[]", { status: 200, headers: { "content-type": "application/json" } });
	};
	const bot = createBot({
		publicKey,
		applicationId: "app",
		token: "token",
		guildId: "guild",
		fetchImplementation,
	});

	bot.command(
		new CommandBuilder().setName("ping").setDescription("Ping the bot"),
		(interaction) => interaction.reply({ content: "Pong!" }),
	);
	await bot.syncCommands();

	assert.equal(calls.length, 1);
	assert.equal(calls[0].url, "https://discord.com/api/v10/applications/app/guilds/guild/commands");
	assert.equal(calls[0].init?.method, "PUT");
	assert.deepEqual(JSON.parse(String(calls[0].init?.body)), [
		{
			type: 1,
			name: "ping",
			description: "Ping the bot",
			options: [],
		},
	]);
});

test("immediate deferred edits collapse into one initial response", async () => {
	const calls: string[] = [];
	const fetchImplementation: typeof fetch = async (url) => {
		calls.push(String(url));
		return new Response("{}", { status: 200, headers: { "content-type": "application/json" } });
	};
	const bot = createBot({ publicKey, fetchImplementation });
	bot.command("fast", async (interaction) => {
		interaction.deferReply();
		await interaction.editReply({ content: "done now" });
	});

	const response = await bot.fetch(await signedRequest(commandBody("fast")), {
		DISCORD_APPLICATION_ID: "app",
		DISCORD_BOT_TOKEN: "token",
	});

	assert.equal(response.status, 200);
	assert.deepEqual(await response.json(), { type: 4, data: { content: "done now" } });
	assert.deepEqual(calls, []);
});

test("slow deferred handlers return the defer first and edit after completion", async () => {
	const calls: string[] = [];
	const fetchImplementation: typeof fetch = async (url) => {
		calls.push(String(url));
		return new Response("{}", { status: 200, headers: { "content-type": "application/json" } });
	};
	let release!: () => void;
	const gate = new Promise<void>((resolve) => {
		release = resolve;
	});
	let background: Promise<unknown> | undefined;
	const bot = createBot({ publicKey, fetchImplementation });
	bot.command("slow", async (interaction) => {
		interaction.deferReply();
		await gate;
		return interaction.editReply({ content: "done later" });
	});

	const response = await bot.fetch(
		await signedRequest(commandBody("slow")),
		{
			DISCORD_APPLICATION_ID: "app",
			DISCORD_BOT_TOKEN: "token",
		},
		{ waitUntil: (promise) => { background = promise; } },
	);

	assert.equal(response.status, 200);
	assert.deepEqual(await response.json(), { type: 5 });
	assert.deepEqual(calls, []);

	release();
	await background;
	assert.deepEqual(calls, [
		"https://discord.com/api/v10/webhooks/app/token/messages/@original",
	]);
});

test("generated module manifests register command payloads and handlers", async () => {
	const calls: string[] = [];
	const fetchImplementation: typeof fetch = async (url) => {
		calls.push(String(url));
		return new Response("[]", { status: 200, headers: { "content-type": "application/json" } });
	};
	const bot = createBot({ publicKey, applicationId: "app", token: "token", fetchImplementation });
	bot.modules({
		commands: [command(
			new CommandBuilder().setName("manifest_ping").setDescription("Manifest ping"),
			(interaction) => interaction.reply({ content: "manifest pong" }),
		)],
		components: [component("manifest_button", (interaction) => interaction.reply({ content: "ok" }))],
		modals: [],
	});

	await bot.syncCommands();
	assert.equal(calls[0], "https://discord.com/api/v10/applications/app/commands");
	const response = await bot.fetch(await signedRequest(commandBody("manifest_ping")));
	assert.deepEqual(await response.json(), { type: 4, data: { content: "manifest pong" } });
});

test("define helpers still accept object-shaped modules", () => {
	const commandModule = defineCommand({
		data: new CommandBuilder().setName("legacy_ping").setDescription("Legacy ping"),
		handler: (interaction) => interaction.reply({ content: "pong" }),
	});
	const componentModule = defineComponent({
		customId: "legacy_button",
		handler: (interaction) => interaction.reply({ content: "ok" }),
	});

	assert.equal(typeof commandModule.handler, "function");
	assert.equal(componentModule.customId, "legacy_button");
});
