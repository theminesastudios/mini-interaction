import {
	ApplicationCommandType,
	InteractionResponseType,
	InteractionType,
	type APIInteraction,
	type APIInteractionResponse,
} from "discord-api-types/v10";

import { DiscordRestClient } from "../core/http/DiscordRestClient.js";
import { InteractionContext } from "../core/interactions/InteractionContext.js";
import {
	CommandInteraction,
	createCommandInteraction,
} from "../utils/CommandInteractionOptions.js";
import {
	AppCommandInteraction,
	MessageContextMenuInteraction,
	UserContextMenuInteraction,
	createAppCommandInteraction,
	createMessageContextMenuInteraction,
	createUserContextMenuInteraction,
} from "../utils/ContextMenuInteraction.js";
import {
	MessageComponentInteraction,
	createMessageComponentInteraction,
} from "../utils/MessageComponentInteraction.js";
import {
	ModalSubmitInteraction,
	createModalSubmitInteraction,
} from "../utils/ModalSubmitInteraction.js";

import { AutocompleteContext } from "./AutocompleteContext.js";

/** Handler for chat-input (slash) commands. */
export type ChatInputHandler = (
	interaction: CommandInteraction,
	ctx: InteractionContext,
) => Promise<APIInteractionResponse | void> | APIInteractionResponse | void;

/** Handler for User context menu commands. */
export type UserMenuHandler = (
	interaction: UserContextMenuInteraction,
	ctx: InteractionContext,
) => Promise<APIInteractionResponse | void> | APIInteractionResponse | void;

/** Handler for Message context menu commands. */
export type MessageMenuHandler = (
	interaction: MessageContextMenuInteraction,
	ctx: InteractionContext,
) => Promise<APIInteractionResponse | void> | APIInteractionResponse | void;

/** Handler for Primary Entry Point commands. */
export type EntryPointHandler = (
	interaction: AppCommandInteraction,
	ctx: InteractionContext,
) => Promise<APIInteractionResponse | void> | APIInteractionResponse | void;

/** Handler for message components (buttons, selects, ...). */
export type ComponentHandler = (
	interaction: MessageComponentInteraction,
	ctx: InteractionContext,
) => Promise<APIInteractionResponse | void> | APIInteractionResponse | void;

/** Handler for modal submissions. */
export type ModalHandler = (
	interaction: ModalSubmitInteraction,
	ctx: InteractionContext,
) => Promise<APIInteractionResponse | void> | APIInteractionResponse | void;

/** Handler for autocomplete requests. */
export type AutocompleteHandler = (
	interaction: AutocompleteContext,
	ctx: InteractionContext,
) => Promise<void> | void;

/** Middleware executed before dispatch; call `next()` to continue the chain. */
export type RouterMiddleware = (
	interaction: APIInteraction,
	ctx: InteractionContext,
	next: () => Promise<APIInteractionResponse | void>,
) => Promise<APIInteractionResponse | void> | APIInteractionResponse | void;

/** Error hook; return a response to answer the interaction gracefully. */
export type RouterErrorHandler = (
	error: unknown,
	interaction: APIInteraction,
	ctx: InteractionContext,
) => Promise<APIInteractionResponse | void> | APIInteractionResponse | void;

/** Fallback invoked when no handler matches an interaction. */
export type RouterFallback = (
	interaction: APIInteraction,
	ctx: InteractionContext,
) => APIInteractionResponse | void;

type CommandEntry = {
	type: ApplicationCommandType;
	handler:
		| ChatInputHandler
		| UserMenuHandler
		| MessageMenuHandler
		| EntryPointHandler;
};

type GlobComponentEntry = {
	prefix: string;
	handler: ComponentHandler;
};

type RegexComponentEntry = {
	matcher: RegExp;
	handler: ComponentHandler;
};

export type RouterExecutionContext = {
	waitUntil?: (promise: Promise<unknown>) => void;
};

type InitialResponseLifecycle = {
	initialResponseCommitted: boolean;
	followUpSent: boolean;
};

export type InteractionRouterOptions = {
	/** Optional REST client (or lazy resolver) used to commit deferred edits/follow-ups automatically. */
	rest?: DiscordRestClient | (() => DiscordRestClient | undefined);
};

/**
 * Dispatches interactions to registered handlers with support for chat-input
 * commands, context menus, primary entry points, components, modals and
 * autocomplete — including middleware, error hooks and pattern-based custom ids.
 */
export class InteractionRouter {
	private readonly commandHandlers = new Map<string, CommandEntry>();
	private readonly exactComponentHandlers = new Map<string, ComponentHandler>();
	private readonly globComponentEntries: GlobComponentEntry[] = [];
	private readonly regexComponentEntries: RegexComponentEntry[] = [];
	private readonly modalHandlers = new Map<string, ModalHandler>();
	private readonly autocompleteHandlers = new Map<string, AutocompleteHandler>();
	private readonly middleware: RouterMiddleware[] = [];

	private errorHandler?: RouterErrorHandler;
	private fallbackHandler?: RouterFallback;

	constructor(private readonly options: InteractionRouterOptions = {}) {}

	onCommand(name: string, handler: ChatInputHandler): this {
		this.commandHandlers.set(this.commandKey(ApplicationCommandType.ChatInput, name), { type: ApplicationCommandType.ChatInput, handler });
		return this;
	}

	/** Registers a User context menu command handler. */
	onUserCommand(name: string, handler: UserMenuHandler): this {
		this.commandHandlers.set(this.commandKey(ApplicationCommandType.User, name), { type: ApplicationCommandType.User, handler });
		return this;
	}

	/** Registers a Message context menu command handler. */
	onMessageCommand(name: string, handler: MessageMenuHandler): this {
		this.commandHandlers.set(this.commandKey(ApplicationCommandType.Message, name), { type: ApplicationCommandType.Message, handler });
		return this;
	}

	/** Registers a Primary Entry Point command handler. */
	onEntryPointCommand(name: string, handler: EntryPointHandler): this {
		this.commandHandlers.set(this.commandKey(ApplicationCommandType.PrimaryEntryPoint, name), { type: ApplicationCommandType.PrimaryEntryPoint, handler });
		return this;
	}

	/**
	 * Registers a component handler. Exact custom ids take priority over
	 * patterns; glob patterns (`config:*`) match by longest prefix, regexes
	 * are tested in registration order.
	 */
	onComponent(customIdOrPattern: string | RegExp, handler: ComponentHandler): this {
		if (typeof customIdOrPattern === "string") {
			if (customIdOrPattern.endsWith("*")) {
				const entry = { prefix: customIdOrPattern.slice(0, -1), handler };
				const insertAt = this.globComponentEntries.findIndex(
					(candidate) => candidate.prefix.length < entry.prefix.length,
				);
				if (insertAt === -1) {
					this.globComponentEntries.push(entry);
				} else {
					this.globComponentEntries.splice(insertAt, 0, entry);
				}
			} else {
				if (!this.exactComponentHandlers.has(customIdOrPattern)) {
					this.exactComponentHandlers.set(customIdOrPattern, handler);
				}
			}
		} else {
			this.regexComponentEntries.push({ matcher: new RegExp(customIdOrPattern.source, customIdOrPattern.flags), handler });
		}
		return this;
	}

	onModal(customId: string, handler: ModalHandler): this {
		this.modalHandlers.set(customId, handler);
		return this;
	}

	/** Registers an autocomplete handler for a chat-input command name. */
	onAutocomplete(commandName: string, handler: AutocompleteHandler): this {
		this.autocompleteHandlers.set(commandName, handler);
		return this;
	}

	/** Adds middleware that runs before dispatch. Call `next()` to continue. */
	use(middleware: RouterMiddleware): this {
		this.middleware.push(middleware);
		return this;
	}

	/** Sets the error hook used when a handler or middleware throws. */
	onError(handler: RouterErrorHandler): this {
		this.errorHandler = handler;
		return this;
	}

	/** Sets the fallback used when no handler matches (e.g. a default defer). */
	onFallback(handler: RouterFallback): this {
		this.fallbackHandler = handler;
		return this;
	}

	async dispatch(
		interaction: APIInteraction,
		ctx: InteractionContext,
		executionContext?: RouterExecutionContext,
	): Promise<APIInteractionResponse | void> {
		try {
			if (this.middleware.length === 0) {
				return await this.handle(interaction, ctx, executionContext);
			}

			let index = -1;
			const run = async (): Promise<APIInteractionResponse | void> => {
				index += 1;
				if (index < this.middleware.length) {
					return this.middleware[index](interaction, ctx, run);
				}
				return this.handle(interaction, ctx, executionContext);
			};

			return await run();
		} catch (error) {
			if (!this.errorHandler) throw error;
			return this.errorHandler(error, interaction, ctx);
		}
	}

	private async handle(
		interaction: APIInteraction,
		ctx: InteractionContext,
		executionContext?: RouterExecutionContext,
	): Promise<APIInteractionResponse | void> {
		if (interaction.type === InteractionType.ApplicationCommand) {
			const entry =
				interaction.data.name !== undefined
					? this.commandHandlers.get(
							this.commandKey(interaction.data.type, interaction.data.name),
						)
					: undefined;

			if (!entry || entry.type !== interaction.data.type) {
				return this.fallbackHandler?.(interaction, ctx);
			}

			return this.runCapturedHandler(
				interaction,
				executionContext,
				(helpers) => {
					switch (interaction.data.type) {
						case ApplicationCommandType.ChatInput:
							return (entry.handler as ChatInputHandler)(
								createCommandInteraction(interaction as never, helpers),
								ctx,
							);
						case ApplicationCommandType.User:
							return (entry.handler as UserMenuHandler)(
								createUserContextMenuInteraction(interaction as never, helpers),
								ctx,
							);
						case ApplicationCommandType.Message:
							return (entry.handler as MessageMenuHandler)(
								createMessageContextMenuInteraction(interaction as never, helpers),
								ctx,
							);
						case ApplicationCommandType.PrimaryEntryPoint:
							return (entry.handler as EntryPointHandler)(
								createAppCommandInteraction(interaction as never, helpers),
								ctx,
							);
						default:
							return this.fallbackHandler?.(interaction, ctx);
					}
				},
			);
		}

		if (interaction.type === InteractionType.MessageComponent) {
			const handler = this.matchComponent(interaction.data.custom_id);
			if (!handler) return this.fallbackHandler?.(interaction, ctx);

			return this.runCapturedHandler(
				interaction,
				executionContext,
				(helpers) => handler(createMessageComponentInteraction(interaction, helpers), ctx),
			);
		}

		if (interaction.type === InteractionType.ModalSubmit) {
			const handler = this.modalHandlers.get(interaction.data.custom_id);
			if (!handler) return this.fallbackHandler?.(interaction, ctx);

			return this.runCapturedHandler(
				interaction,
				executionContext,
				(helpers) => handler(createModalSubmitInteraction(interaction, helpers), ctx),
			);
		}

		if (interaction.type === InteractionType.ApplicationCommandAutocomplete) {
			const handler = this.autocompleteHandlers.get(interaction.data.name);
			if (!handler) return this.fallbackHandler?.(interaction, ctx);

			const autocomplete = new AutocompleteContext(interaction);
			await handler(autocomplete, ctx);
			return autocomplete.result;
		}

		return this.fallbackHandler?.(interaction, ctx);
	}

	/**
	 * Resolves a component handler: exact id first, then glob prefix patterns
	 * (longest prefix wins), then regex patterns in registration order.
	 */
	private matchComponent(customId: string): ComponentHandler | undefined {
		const exact = this.exactComponentHandlers.get(customId);
		if (exact) return exact;

		for (const entry of this.globComponentEntries) {
			if (customId.startsWith(entry.prefix)) {
				return entry.handler;
			}
		}

		for (const entry of this.regexComponentEntries) {
			entry.matcher.lastIndex = 0;
			const matches = entry.matcher.test(customId);
			entry.matcher.lastIndex = 0;
			if (matches) {
				return entry.handler;
			}
		}

		return undefined;
	}

	private commandKey(type: ApplicationCommandType, name: string): string {
		return `${type}:${name}`;
	}

	private resolveRest(): DiscordRestClient | undefined {
		const rest = this.options.rest;
		return typeof rest === "function" ? rest() : rest;
	}

	private async runCapturedHandler(
		interaction: APIInteraction,
		executionContext: RouterExecutionContext | undefined,
		invoke: (
			helpers: ReturnType<InteractionRouter["buildHelpers"]>,
		) => Promise<APIInteractionResponse | void> | APIInteractionResponse | void,
	): Promise<APIInteractionResponse | void> {
		const captured: APIInteractionResponse[] = [];
		const lifecycle: InitialResponseLifecycle = { initialResponseCommitted: false, followUpSent: false };
		const helpers = this.buildHelpers(captured, lifecycle);
		const result = invoke(helpers);
		const outcome = await Promise.race([
			Promise.resolve(result).then((value) => ({ settled: true as const, value })),
			Promise.resolve().then(() => ({ settled: false as const })),
		]);

		if (outcome.settled) {
			return outcome.value ?? captured[0];
		}

		if (!captured[0] || !this.isDeferredInitialResponse(captured[0])) {
			return (await result) ?? captured[0];
		}

		lifecycle.initialResponseCommitted = true;
		const initialResponse = captured[0];
		const background = Promise.resolve(result)
			.then(async (finalResult) => {
				if (!finalResult || lifecycle.followUpSent || this.isDeferredInitialResponse(finalResult)) return;
				const rest = this.resolveRest();
				if (!rest) return;
				const data = "data" in finalResult ? finalResult.data ?? {} : {};
				await rest.editOriginal(interaction.token, data);
			})
			.catch((error) => {
				console.error("[mini-interactions] background interaction handler failed", error);
			});
		try {
			executionContext?.waitUntil?.(background);
		} catch {
			// The promise is already running; waitUntil is only a runtime lifetime hint.
		}
		void background;
		return initialResponse;
	}

	private isDeferredInitialResponse(response: APIInteractionResponse): boolean {
		return (
			response.type === InteractionResponseType.DeferredChannelMessageWithSource ||
			response.type === InteractionResponseType.DeferredMessageUpdate
		);
	}

	private buildHelpers(
		captured: APIInteractionResponse[],
		lifecycle: InitialResponseLifecycle,
	) {
		return {
			canRespond: (_interactionId: string) => true,
			trackResponse: () => {},
			onAck: (response: APIInteractionResponse) => {
				if (!captured.includes(response)) captured.push(response);
			},
			sendFollowUp: this.resolveRest()
				? async (
						token: string,
						response: APIInteractionResponse,
						messageId?: string,
					) => {
						if (!lifecycle.initialResponseCommitted) {
							captured[0] = response;
							return;
						}
						// Let the returned initial response flush before webhook edits can start.
						await new Promise((resolve) => setTimeout(resolve, 0));
						const rest = this.resolveRest()!;
						const data = "data" in response ? response.data ?? {} : {};
						if (messageId === "@original") {
							await rest.editOriginal(token, data);
						} else {
							await rest.createFollowup(token, data);
						}
						lifecycle.followUpSent = true;
					}
				: undefined,
		};
	}
}
