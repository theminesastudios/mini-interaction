import {
	ApplicationCommandType,
	InteractionResponseType,
	InteractionType,
	type APIInteraction,
	type APIInteractionResponse,
	type RESTPostAPIChatInputApplicationCommandsJSONBody,
	type RESTPostAPIContextMenuApplicationCommandsJSONBody,
	type RESTPostAPIPrimaryEntryPointApplicationCommandJSONBody,
} from "discord-api-types/v10";

import { CommandBuilder } from "./commands/CommandBuilder.js";
import {
	AppCommandBuilder,
	MessageCommandBuilder,
	UserCommandBuilder,
} from "./commands/ContextMenuCommandBuilder.js";
import { DiscordRestClient, type DiscordRestClientOptions } from "./core/http/DiscordRestClient.js";
import { InteractionContext } from "./core/interactions/InteractionContext.js";
import { verifyAndParseInteraction } from "./core/interactions/InteractionVerifier.js";
import {
	InteractionRouter,
	type AutocompleteHandler,
	type ChatInputHandler,
	type ComponentHandler,
	type EntryPointHandler,
	type MessageMenuHandler,
	type ModalHandler,
	type RouterErrorHandler,
	type RouterFallback,
	type RouterMiddleware,
	type UserMenuHandler,
} from "./router/InteractionRouter.js";

export type BotEnvironment = Record<string, string | undefined>;

export type BotExecutionContext = {
	waitUntil?: (promise: Promise<unknown>) => void;
};

export type BotCommandModule = {
	data: BotCommandPayload | { toJSON(): BotCommandPayload };
	handler: ChatInputHandler | UserMenuHandler | MessageMenuHandler | EntryPointHandler;
};

export type BotComponentModule = {
	customId: string;
	handler: ComponentHandler;
};

export type BotModalModule = {
	customId: string;
	handler: ModalHandler;
};

export type BotModuleManifest = {
	commands?: readonly unknown[];
	components?: readonly unknown[];
	modals?: readonly unknown[];
};

export type CreateBotOptions = {
	publicKey?: string;
	applicationId?: string;
	token?: string;
	guildId?: string;
	rest?: DiscordRestClient;
	apiBaseUrl?: DiscordRestClientOptions["apiBaseUrl"];
	maxRetries?: DiscordRestClientOptions["maxRetries"];
	fetchImplementation?: DiscordRestClientOptions["fetchImplementation"];
};

type BotCommandPayload =
	| RESTPostAPIChatInputApplicationCommandsJSONBody
	| RESTPostAPIContextMenuApplicationCommandsJSONBody
	| RESTPostAPIPrimaryEntryPointApplicationCommandJSONBody;

type ResolvedCredentials = {
	publicKey?: string;
	applicationId?: string;
	token?: string;
	guildId?: string;
};

function processEnvironment(): BotEnvironment | undefined {
	return typeof process === "undefined" ? undefined : process.env;
}

/**
 * A small, edge-safe Discord interactions bot.
 *
 * The same instance works as a Fetch API handler in Cloudflare Workers,
 * Vercel Edge/Node functions, Next.js route handlers, Bun, Deno, and modern Node.
 */
export class MiniBot {
	readonly router: InteractionRouter;

	private readonly options: CreateBotOptions;
	private readonly commandPayloads = new Map<string, BotCommandPayload>();
	private restClient?: DiscordRestClient;
	private restClientKey?: string;

	constructor(options: CreateBotOptions = {}) {
		this.options = options;
		this.router = new InteractionRouter({
			rest: () => this.options.rest ?? this.restClient,
		});
	}

	command(name: string, handler: ChatInputHandler): this;
	command(command: CommandBuilder, handler: ChatInputHandler): this;
	command(nameOrCommand: string | CommandBuilder, handler: ChatInputHandler): this {
		if (typeof nameOrCommand === "string") {
			this.router.onCommand(nameOrCommand, handler);
			return this;
		}

		const payload = nameOrCommand.toJSON();
		this.setCommandPayload(payload);
		this.router.onCommand(payload.name, handler);
		return this;
	}

	userCommand(name: string, handler: UserMenuHandler): this;
	userCommand(command: UserCommandBuilder, handler: UserMenuHandler): this;
	userCommand(nameOrCommand: string | UserCommandBuilder, handler: UserMenuHandler): this {
		if (typeof nameOrCommand === "string") {
			this.router.onUserCommand(nameOrCommand, handler);
			return this;
		}

		const payload = nameOrCommand.toJSON();
		this.setCommandPayload(payload);
		this.router.onUserCommand(payload.name, handler);
		return this;
	}

	messageCommand(name: string, handler: MessageMenuHandler): this;
	messageCommand(command: MessageCommandBuilder, handler: MessageMenuHandler): this;
	messageCommand(nameOrCommand: string | MessageCommandBuilder, handler: MessageMenuHandler): this {
		if (typeof nameOrCommand === "string") {
			this.router.onMessageCommand(nameOrCommand, handler);
			return this;
		}

		const payload = nameOrCommand.toJSON();
		this.setCommandPayload(payload);
		this.router.onMessageCommand(payload.name, handler);
		return this;
	}

	entryPointCommand(name: string, handler: EntryPointHandler): this;
	entryPointCommand(command: AppCommandBuilder, handler: EntryPointHandler): this;
	entryPointCommand(nameOrCommand: string | AppCommandBuilder, handler: EntryPointHandler): this {
		if (typeof nameOrCommand === "string") {
			this.router.onEntryPointCommand(nameOrCommand, handler);
			return this;
		}

		const payload = nameOrCommand.toJSON();
		this.setCommandPayload(payload);
		this.router.onEntryPointCommand(payload.name, handler);
		return this;
	}

	/**
	 * Registers a file-module command and stores its payload for `syncCommands()`.
	 * Generated manifests call this through {@link modules}.
	 */
	commandModule(command: BotCommandModule): this {
		const data = command.data as BotCommandPayload | { toJSON(): BotCommandPayload };
		const payload = typeof (data as { toJSON?: unknown }).toJSON === "function"
			? (data as { toJSON(): BotCommandPayload }).toJSON()
			: data as BotCommandPayload;
		this.setCommandPayload(payload);

		switch (payload.type ?? ApplicationCommandType.ChatInput) {
			case ApplicationCommandType.User:
				this.router.onUserCommand(payload.name, command.handler as UserMenuHandler);
				break;
			case ApplicationCommandType.Message:
				this.router.onMessageCommand(payload.name, command.handler as MessageMenuHandler);
				break;
			case ApplicationCommandType.PrimaryEntryPoint:
				this.router.onEntryPointCommand(payload.name, command.handler as EntryPointHandler);
				break;
			default:
				this.router.onCommand(payload.name, command.handler as ChatInputHandler);
		}
		return this;
	}

	/** Registers generated/discovered command, component, and modal modules. */
	modules(manifest: BotModuleManifest): this {
		for (const command of manifest.commands ?? []) {
			if (this.isCommandModule(command)) this.commandModule(command);
		}
		for (const component of manifest.components ?? []) {
			if (this.isHandlerModule(component)) this.component(component.customId, component.handler);
		}
		for (const modal of manifest.modals ?? []) {
			if (this.isHandlerModule(modal)) this.modal(modal.customId, modal.handler);
		}
		return this;
	}

	component(customIdOrPattern: string | RegExp, handler: ComponentHandler): this {
		this.router.onComponent(customIdOrPattern, handler);
		return this;
	}

	modal(customId: string, handler: ModalHandler): this {
		this.router.onModal(customId, handler);
		return this;
	}

	autocomplete(commandName: string, handler: AutocompleteHandler): this {
		this.router.onAutocomplete(commandName, handler);
		return this;
	}

	use(middleware: RouterMiddleware): this {
		this.router.use(middleware);
		return this;
	}

	onError(handler: RouterErrorHandler): this {
		this.router.onError(handler);
		return this;
	}

	onFallback(handler: RouterFallback): this {
		this.router.onFallback(handler);
		return this;
	}

	/**
	 * Fetch API entrypoint. Use directly as `export const POST = bot.fetch` or
	 * pass it to a Cloudflare/Vercel/Node fetch adapter.
	 */
	readonly fetch = async (
		request: Request,
		env: BotEnvironment = {},
		executionContext?: BotExecutionContext,
	): Promise<Response> => {
		if (request.method !== "POST") {
			return Response.json({ error: "Method not allowed" }, { status: 405 });
		}

		const signature = request.headers.get("x-signature-ed25519");
		const timestamp = request.headers.get("x-signature-timestamp");
		if (!signature || !timestamp) {
			return Response.json({ error: "Missing Discord signature headers" }, { status: 401 });
		}

		const credentials = this.resolveCredentials(env);
		if (!credentials.publicKey) {
			return Response.json({ error: "Missing DISCORD_PUBLIC_KEY" }, { status: 500 });
		}

		let interaction: APIInteraction;
		try {
			interaction = await verifyAndParseInteraction({
				body: await request.text(),
				signature,
				timestamp,
				publicKey: credentials.publicKey,
			});
		} catch (error) {
			return Response.json(
				{ error: error instanceof SyntaxError ? "Malformed interaction JSON" : "Invalid interaction signature" },
				{ status: error instanceof SyntaxError ? 400 : 401 },
			);
		}

		if (interaction.type === InteractionType.Ping) {
			return Response.json({ type: InteractionResponseType.Pong });
		}

		try {
			const context = new InteractionContext({
				interaction,
				rest: this.getRestClient(credentials),
			});
			const response = await this.router.dispatch(interaction, context, executionContext);
			return Response.json(response ?? this.defaultResponse(interaction, context));
		} catch (error) {
			console.error("[mini-interactions] interaction handler failed", error);
			return Response.json({ error: "Interaction handler failed" }, { status: 500 });
		}
	};

	/**
	 * Replaces the globally or guild-visible Discord command list with the
	 * builder-defined commands registered on this bot.
	 */
	async syncCommands(env: BotEnvironment = {}): Promise<unknown> {
		const credentials = this.resolveCredentials(env);
		const applicationId = credentials.applicationId;
		const token = credentials.token;
		if (!applicationId || !token) {
			throw new Error(
				"[mini-interactions] syncCommands requires applicationId and token (or DISCORD_APPLICATION_ID and DISCORD_BOT_TOKEN).",
			);
		}

		const rest = this.getRestClient(credentials);
		if (!rest) {
			throw new Error("[mini-interactions] Unable to create a Discord REST client.");
		}
		const route = credentials.guildId
			? `/applications/${applicationId}/guilds/${credentials.guildId}/commands`
			: `/applications/${applicationId}/commands`;

		return rest.request(route, {
			method: "PUT",
			body: JSON.stringify([...this.commandPayloads.values()]),
		});
	}

	private isCommandModule(value: unknown): value is BotCommandModule {
		return typeof value === "object" && value !== null && "data" in value && "handler" in value;
	}

	private isHandlerModule(value: unknown): value is BotComponentModule & BotModalModule {
		return (
			typeof value === "object" &&
			value !== null &&
			"customId" in value &&
			"handler" in value &&
			typeof (value as { customId: unknown }).customId === "string" &&
			typeof (value as { handler: unknown }).handler === "function"
		);
	}

	private setCommandPayload(payload: BotCommandPayload): void {
		const type = payload.type ?? ApplicationCommandType.ChatInput;
		this.commandPayloads.set(`${type}:${payload.name}`, payload);
	}

	private defaultResponse(
		interaction: APIInteraction,
		context: InteractionContext,
	): APIInteractionResponse {
		if (interaction.type === InteractionType.ApplicationCommandAutocomplete) {
			return {
				type: InteractionResponseType.ApplicationCommandAutocompleteResult,
				data: { choices: [] },
			};
		}

		if (interaction.type === InteractionType.MessageComponent) {
			return { type: InteractionResponseType.DeferredMessageUpdate };
		}

		return context.deferReply();
	}

	private resolveCredentials(env: BotEnvironment): ResolvedCredentials {
		const processEnv = processEnvironment();
		return {
			publicKey:
				this.options.publicKey ??
				env.DISCORD_PUBLIC_KEY ??
				processEnv?.DISCORD_PUBLIC_KEY,
			applicationId:
				this.options.applicationId ??
				env.DISCORD_APPLICATION_ID ??
				env.DISCORD_APP_ID ??
				processEnv?.DISCORD_APPLICATION_ID ??
				processEnv?.DISCORD_APP_ID,
			token:
				this.options.token ??
				env.DISCORD_BOT_TOKEN ??
				env.DISCORD_TOKEN ??
				processEnv?.DISCORD_BOT_TOKEN ??
				processEnv?.DISCORD_TOKEN,
			guildId:
				this.options.guildId ??
				env.DISCORD_GUILD_ID ??
				processEnv?.DISCORD_GUILD_ID,
		};
	}

	private getRestClient(credentials: ResolvedCredentials): DiscordRestClient | undefined {
		if (this.options.rest) return this.options.rest;
		if (!credentials.applicationId || !credentials.token) return undefined;

		const key = `${credentials.applicationId}:${credentials.token}`;
		if (this.restClient && this.restClientKey === key) return this.restClient;

		this.restClient = new DiscordRestClient({
			applicationId: credentials.applicationId,
			token: credentials.token,
			apiBaseUrl: this.options.apiBaseUrl,
			maxRetries: this.options.maxRetries,
			fetchImplementation: this.options.fetchImplementation,
		});
		this.restClientKey = key;
		return this.restClient;
	}
}

export function createBot(options: CreateBotOptions = {}): MiniBot {
	return new MiniBot(options);
}


/** Creates a file-based slash command module with positional, contextual handler types. */
export function command(
	data: CommandBuilder | RESTPostAPIChatInputApplicationCommandsJSONBody,
	handler: ChatInputHandler,
): BotCommandModule {
	return { data, handler };
}

/** Creates a file-based user context menu module with positional, contextual handler types. */
export function userCommand(
	data: UserCommandBuilder | RESTPostAPIContextMenuApplicationCommandsJSONBody,
	handler: UserMenuHandler,
): BotCommandModule {
	return { data, handler };
}

/** Creates a file-based message context menu module with positional, contextual handler types. */
export function messageCommand(
	data: MessageCommandBuilder | RESTPostAPIContextMenuApplicationCommandsJSONBody,
	handler: MessageMenuHandler,
): BotCommandModule {
	return { data, handler };
}

/** Creates a file-based entry point command module with positional, contextual handler types. */
export function entryPointCommand(
	data: AppCommandBuilder | RESTPostAPIPrimaryEntryPointApplicationCommandJSONBody,
	handler: EntryPointHandler,
): BotCommandModule {
	return { data, handler };
}

/** Creates a file-based component module with positional, contextual handler types. */
export function component(customId: string, handler: ComponentHandler): BotComponentModule {
	return { customId, handler };
}

/** Creates a file-based modal module with positional, contextual handler types. */
export function modal(customId: string, handler: ModalHandler): BotModalModule {
	return { customId, handler };
}

/** Identity helper that gives file-based command modules contextual handler types. */
export function defineCommand(command: {
	data: CommandBuilder | RESTPostAPIChatInputApplicationCommandsJSONBody;
	handler: ChatInputHandler;
}): BotCommandModule {
	return command;
}

/** Identity helper that gives file-based user context menu modules contextual handler types. */
export function defineUserCommand(command: {
	data: UserCommandBuilder | RESTPostAPIContextMenuApplicationCommandsJSONBody;
	handler: UserMenuHandler;
}): BotCommandModule {
	return command;
}

/** Identity helper that gives file-based message context menu modules contextual handler types. */
export function defineMessageCommand(command: {
	data: MessageCommandBuilder | RESTPostAPIContextMenuApplicationCommandsJSONBody;
	handler: MessageMenuHandler;
}): BotCommandModule {
	return command;
}

/** Identity helper that gives file-based entry point command modules contextual handler types. */
export function defineEntryPointCommand(command: {
	data: AppCommandBuilder | RESTPostAPIPrimaryEntryPointApplicationCommandJSONBody;
	handler: EntryPointHandler;
}): BotCommandModule {
	return command;
}

/** Identity helper that gives file-based component modules contextual handler types. */
export function defineComponent(component: BotComponentModule): BotComponentModule {
	return component;
}

/** Identity helper that gives file-based modal modules contextual handler types. */
export function defineModal(modal: BotModalModule): BotModalModule {
	return modal;
}
