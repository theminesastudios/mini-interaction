import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { waitUntil as vercelWaitUntil } from "@vercel/functions";

import {
	ApplicationCommandType,
	InteractionResponseType,
	InteractionType,
	type APIApplicationCommandInteraction,
	type APIInteraction,
	type APIInteractionResponse,
	type APIMessageComponentInteraction,
	type APIModalSubmitInteraction,
} from "discord-api-types/v10";

import type {
	AppCommandHandler,
	CommandHandler,
	ComponentInteraction,
	InteractionCommand,
	InteractionComponent,
	InteractionModal,
	MessageCommandHandler,
	SlashCommandHandler,
	UserCommandHandler,
} from "../types/Commands.js";
import { createCommandInteraction } from "../utils/CommandInteractionOptions.js";
import {
	createAppCommandInteraction,
	createMessageContextMenuInteraction,
	createUserContextMenuInteraction,
} from "../utils/ContextMenuInteraction.js";
import { createMessageComponentInteraction } from "../utils/MessageComponentInteraction.js";
import { createModalSubmitInteraction } from "../utils/ModalSubmitInteraction.js";
import { DiscordRestClient, type DiscordRestClientOptions } from "../core/http/DiscordRestClient.js";
import { verifyAndParseInteraction } from "../core/interactions/InteractionVerifier.js";
import {
	generateOAuthUrl,
	getDiscordUser,
	getOAuthTokens,
	type DiscordUser,
	type OAuthTokens,
} from "../oauth2/DiscordOAuth.js";
import type {
	RegisterMetadataResult,
	RoleConnectionMetadataInput,
} from "../types/RoleConnectionMetadata.js";
import type {
	ApplicationRoleConnectionMetadataType,
	RESTPutAPIApplicationRoleConnectionMetadataJSONBody,
} from "discord-api-types/v10";

type TimeoutConfig = {
	initialResponseTimeout?: number;
	autoDeferSlowOperations?: boolean;
	enableTimeoutWarnings?: boolean;
	enableResponseDebugLogging?: boolean;
};

export type MiniInteractionOptions = {
	commandsDirectory?: string;
	componentsDirectory?: string;
	utilsDirectory?: string;
	timeoutConfig?: TimeoutConfig;
	debug?: boolean;
	cwd?: string;
	publicKey?: string;
	applicationId?: string;
	token?: string;
	guildId?: string;
	apiBaseUrl?: DiscordRestClientOptions["apiBaseUrl"];
	maxRetries?: DiscordRestClientOptions["maxRetries"];
	fetchImplementation?: DiscordRestClientOptions["fetchImplementation"];
};

type LoadedModules = {
	commands: InteractionCommand[];
	components: InteractionComponent[];
	modals: InteractionModal[];
	commandLookup: Map<string, InteractionCommand>;
	componentLookup: Map<string, InteractionComponent>;
	modalLookup: Map<string, InteractionModal>;
};

type ResponseState = "pending" | "deferred" | "responded";

type OAuthPageTemplate = {
	htmlFile: string;
};

type OAuthCallbackTemplates = {
	success: OAuthPageTemplate;
	missingCode: OAuthPageTemplate;
	oauthError: OAuthPageTemplate;
	invalidState: OAuthPageTemplate;
	serverError: OAuthPageTemplate;
};

type InitialResponseCommitter = (response: APIInteractionResponse) => boolean;

export type CloudflareEnv = Record<string, string>;

export type CloudflareExecutionContext = {
	waitUntil: (promise: Promise<unknown>) => void;
};

type NodeRequest = {
	body?: unknown;
	rawBody?: string | Uint8Array | Buffer;
	headers: Record<string, string | string[] | undefined> | { get(name: string): string | null };
	method?: string;
	url?: string;
	[Symbol.asyncIterator]?: () => AsyncIterableIterator<Uint8Array>;
	on?: (event: string, listener: (...args: unknown[]) => void) => void;
};

type NodeResponse = {
	statusCode?: number;
	setHeader?: (name: string, value: string) => void;
	end: (body?: string) => void;
	status?: (code: number) => NodeResponse;
	json?: (body: unknown) => void;
};

export class MiniInteraction {
	private readonly options: MiniInteractionOptions;
	private readonly projectRoot: string;
	private rest?: DiscordRestClient;
	private readonly responseStates = new Map<string, ResponseState>();
	private loadedModulesPromise?: Promise<LoadedModules>;

	constructor(options: MiniInteractionOptions = {}) {
		this.options = options;
		this.projectRoot = path.resolve(options.cwd ?? (typeof process !== "undefined" ? process.cwd() : "/"));

		const applicationId = this.resolveApplicationId();
		const token = this.resolveToken();

		if (applicationId && token) {
			this.rest = this.createRestClient(applicationId, token);
		}
	}

	private createRestClient(applicationId: string, token: string): DiscordRestClient {
		return new DiscordRestClient({
			applicationId,
			token,
			apiBaseUrl: this.options.apiBaseUrl,
			maxRetries: this.options.maxRetries,
			fetchImplementation: this.options.fetchImplementation,
		});
	}

	private resolveApplicationId(env?: CloudflareEnv): string | undefined {
		const processEnv = typeof process !== "undefined" ? process.env : undefined;
		return (
			this.options.applicationId ??
			env?.DISCORD_APPLICATION_ID ??
			env?.DISCORD_APP_ID ??
			processEnv?.DISCORD_APPLICATION_ID ??
			processEnv?.DISCORD_APP_ID
		);
	}

	private resolveToken(env?: CloudflareEnv): string | undefined {
		const processEnv = typeof process !== "undefined" ? process.env : undefined;
		return (
			this.options.token ??
			env?.DISCORD_BOT_TOKEN ??
			env?.DISCORD_TOKEN ??
			processEnv?.DISCORD_BOT_TOKEN ??
			processEnv?.DISCORD_TOKEN
		);
	}

	private primeRestClient(env?: CloudflareEnv): void {
		if (this.rest) return;

		const applicationId = this.resolveApplicationId(env);
		const token = this.resolveToken(env);
		if (applicationId && token) {
			this.rest = this.createRestClient(applicationId, token);
		}
	}

	private getRestClient(env?: CloudflareEnv): DiscordRestClient {
		this.primeRestClient(env);

		if (!this.rest) {
			throw new Error(
				"[MiniInteraction] Missing Discord REST credentials. Set applicationId/token or DISCORD_APPLICATION_ID + DISCORD_BOT_TOKEN.",
			);
		}

		return this.rest;
	}

	createNodeHandler() {
		return async (req: NodeRequest, res: NodeResponse): Promise<void> => {
			let responseSent = false;
			let resolveInitialCommit: (() => void) | undefined;
			const initialCommitPromise = new Promise<void>((resolve) => {
				resolveInitialCommit = resolve;
			});
			const commitInitialResponse: InitialResponseCommitter = (response) => {
				if (responseSent) return false;
				this.sendJson(res, 200, response);
				responseSent = true;
				resolveInitialCommit?.();
				return true;
			};

			try {
				const body = await this.readRawBody(req);
				const signature = this.getHeader(req.headers, "x-signature-ed25519");
				const timestamp = this.getHeader(req.headers, "x-signature-timestamp");
				const publicKey = this.options.publicKey ?? process.env.DISCORD_PUBLIC_KEY;

				if (!publicKey) {
					this.sendJson(res, 500, {
						error: "[MiniInteraction] Missing DISCORD_PUBLIC_KEY.",
					});
					return;
				}

				if (!signature || !timestamp) {
					this.sendJson(res, 401, {
						error: "[MiniInteraction] Missing Discord signature headers.",
					});
					return;
				}

				const interaction = await verifyAndParseInteraction({
					body,
					signature,
					timestamp,
					publicKey,
				});

				if (interaction.type === InteractionType.Ping) {
					this.sendJson(res, 200, { type: InteractionResponseType.Pong });
					return;
				}

				const dispatchPromise = this.dispatch(interaction, commitInitialResponse);
				const backgroundPromise = dispatchPromise.catch((error) => {
					if (this.options.debug) {
						console.error(
							"[MiniInteraction] Background interaction processing failed",
							error,
						);
					}
				});
				const settled = await Promise.race([
					dispatchPromise.then(
						(response) => ({ kind: "result" as const, response }),
						(error) => ({ kind: "error" as const, error }),
					),
					initialCommitPromise.then(() => ({ kind: "committed" as const })),
				]);

				if (settled.kind === "committed") {
					this.scheduleBackgroundTask(backgroundPromise);
					return;
				}

				if (settled.kind === "error") {
					throw settled.error;
				}

				const response = settled.response;
				if (!responseSent) {
					this.sendJson(
						res,
						200,
						response ?? this.getDefaultInitialResponse(interaction),
					);
					responseSent = true;
				}
			} catch (error) {
				const message =
					error instanceof Error ? error.message : "[MiniInteraction] Unknown error";
				if (this.options.debug) {
					console.error("[MiniInteraction] createNodeHandler failed", error);
				}
				if (!responseSent) {
					this.sendJson(res, 500, { error: message });
				}
			}
		};
	}

	async registerMetadata(
		botToken: string,
		metadata: RoleConnectionMetadataInput[],
	): Promise<RegisterMetadataResult> {
		if (!botToken) {
			throw new Error("[MiniInteraction] botToken is required");
		}

		if (!Array.isArray(metadata) || metadata.length === 0) {
			throw new Error(
				"[MiniInteraction] metadata must be a non-empty array payload",
			);
		}

		const payload: RESTPutAPIApplicationRoleConnectionMetadataJSONBody =
			metadata.map((field) => ({
				...field,
				type: field.type as unknown as ApplicationRoleConnectionMetadataType,
			}));

		const applicationId = this.resolveApplicationId();
		if (!applicationId) {
			throw new Error(
				"[MiniInteraction] Missing Discord application ID. Set options.applicationId or DISCORD_APPLICATION_ID.",
			);
		}

		return this.createRestClient(applicationId, botToken).putApplicationRoleConnectionMetadata(payload);
	}

	async registerCommands(tokenOverride?: string): Promise<unknown> {
		const modules = await this.loadModules();
		const payload = modules.commands.map((command) => this.resolveCommandPayload(command));
		const applicationId =
			this.options.applicationId ??
			process.env.DISCORD_APPLICATION_ID ??
			process.env.DISCORD_APP_ID;

		if (!applicationId) {
			throw new Error(
				"[MiniInteraction] Missing applicationId for command registration.",
			);
		}

		const token =
			tokenOverride ??
			this.options.token ??
			process.env.DISCORD_BOT_TOKEN ??
			process.env.DISCORD_TOKEN;

		if (!token) {
			throw new Error(
				"[MiniInteraction] Missing bot token for command registration.",
			);
		}

		const rest = this.createRestClient(applicationId, token);
		const guildId = this.options.guildId ?? process.env.DISCORD_GUILD_ID;
		const route = guildId
			? `/applications/${applicationId}/guilds/${guildId}/commands`
			: `/applications/${applicationId}/commands`;

		if (this.options.debug) {
			console.debug(
				`[MiniInteraction] Registering ${payload.length} command(s) on ${guildId ? `guild ${guildId}` : "global"} scope.`,
			);
		}

		return rest.request(route, {
			method: "PUT",
			body: JSON.stringify(payload),
		});
	}

	discordOAuthVerificationPage(options: {
		htmlFile: string;
		scopes?: string[];
	}): (req: NodeRequest, res: NodeResponse) => Promise<void> {
		return async (_req: NodeRequest, res: NodeResponse) => {
			const oauthConfig = this.getOAuthConfig();
			const { url, state } = generateOAuthUrl(
				oauthConfig,
				options.scopes ?? [
					"applications.commands",
					"identify",
					"guilds",
					"role_connections.write",
				],
			);
			const html = await this.loadHtmlFile(options.htmlFile);
			const rendered = html.replaceAll("{{OAUTH_URL_RAW}}", url);
			res.setHeader?.(
				"Set-Cookie",
				`mini_oauth_state=${encodeURIComponent(state)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=900`,
			);
			this.sendHtml(res, 200, rendered);
		};
	}

	connectedOAuthPage(htmlFile: string): OAuthPageTemplate {
		return { htmlFile };
	}

	failedOAuthPage(htmlFile: string): OAuthPageTemplate {
		return { htmlFile };
	}

	discordOAuthCallback(options: {
		templates: OAuthCallbackTemplates;
		onAuthorize?: (payload: {
			user: DiscordUser;
			tokens: OAuthTokens;
			req: NodeRequest;
			res: NodeResponse;
		}) => Promise<void> | void;
	}): (req: NodeRequest, res: NodeResponse) => Promise<void> {
		return async (req: NodeRequest, res: NodeResponse) => {
			try {
				const requestUrl = new URL(
					req.url ?? "/",
					process.env.DISCORD_REDIRECT_URI ?? "http://localhost",
				);
				const error = requestUrl.searchParams.get("error");
				const code = requestUrl.searchParams.get("code");
				const state = requestUrl.searchParams.get("state");
				const cookieState = this.getCookie(req, "mini_oauth_state");

				if (error) {
					await this.renderOAuthTemplate(res, options.templates.oauthError);
					return;
				}

				if (!code) {
					await this.renderOAuthTemplate(res, options.templates.missingCode);
					return;
				}

				if (!state || !cookieState || state !== cookieState) {
					await this.renderOAuthTemplate(res, options.templates.invalidState);
					return;
				}

				const tokens = await getOAuthTokens(code, this.getOAuthConfig());
				const user = await getDiscordUser(tokens.access_token);

				await options.onAuthorize?.({ user, tokens, req, res });

				res.setHeader?.(
					"Set-Cookie",
					"mini_oauth_state=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0",
				);
				await this.renderOAuthTemplate(res, options.templates.success);
			} catch (error) {
				if (this.options.debug) {
					console.error("[MiniInteraction] discordOAuthCallback failed", error);
				}
				await this.renderOAuthTemplate(res, options.templates.serverError);
			}
		};
	}

	private async dispatch(
		interaction: APIInteraction,
		commitInitialResponse?: InitialResponseCommitter,
	): Promise<APIInteractionResponse | void> {
		const modules = await this.loadModules();

		if (interaction.type === InteractionType.ApplicationCommand) {
			const command = modules.commandLookup.get(
				this.commandLookupKey(interaction.data.type, interaction.data.name),
			);
			if (!command) return undefined;
			return this.executeCommandHandler(
				command.handler,
				interaction,
				commitInitialResponse,
			);
		}

		if (interaction.type === InteractionType.MessageComponent) {
			const component = modules.componentLookup.get(interaction.data.custom_id);
			if (!component) return undefined;
			return this.executeComponentHandler(
				component.handler,
				interaction,
				commitInitialResponse,
			);
		}

		if (interaction.type === InteractionType.ModalSubmit) {
			const modal = modules.modalLookup.get(interaction.data.custom_id);
			if (!modal) return undefined;
			return this.executeModalHandler(
				modal.handler,
				interaction,
				commitInitialResponse,
			);
		}

		return undefined;
	}

	private async executeCommandHandler(
		handler: CommandHandler,
		interaction: APIApplicationCommandInteraction,
		commitInitialResponse?: InitialResponseCommitter,
	): Promise<APIInteractionResponse | void> {
		return this.runWithResponseLifecycle(
			interaction,
			async (helpers) => {
				switch (interaction.data.type) {
					case ApplicationCommandType.ChatInput:
						return (handler as SlashCommandHandler)(
							createCommandInteraction(interaction as never, helpers),
						);
					case ApplicationCommandType.User:
						return (handler as UserCommandHandler)(
							createUserContextMenuInteraction(interaction as never, helpers),
						);
					case ApplicationCommandType.Message:
						return (handler as MessageCommandHandler)(
							createMessageContextMenuInteraction(interaction as never, helpers),
						);
					default:
						if ((interaction.data as { type?: number }).type === ApplicationCommandType.PrimaryEntryPoint) {
							return (handler as AppCommandHandler)(
								createAppCommandInteraction(interaction as never, helpers),
							);
						}
						throw new Error(
							`[MiniInteraction] Unsupported application command type: ${String((interaction.data as { type?: number }).type)}`,
						);
				}
			},
			commitInitialResponse,
		);
	}

	private async executeComponentHandler(
		handler: InteractionComponent["handler"],
		interaction: APIMessageComponentInteraction,
		commitInitialResponse?: InitialResponseCommitter,
	): Promise<APIInteractionResponse | void> {
		return this.runWithResponseLifecycle(
			interaction,
			async (helpers) =>
				handler(
					createMessageComponentInteraction(
						interaction,
						helpers,
					) as ComponentInteraction,
				),
			commitInitialResponse,
		);
	}

	private async executeModalHandler(
		handler: InteractionModal["handler"],
		interaction: APIModalSubmitInteraction,
		commitInitialResponse?: InitialResponseCommitter,
	): Promise<APIInteractionResponse | void> {
		return this.runWithResponseLifecycle(
			interaction,
			async (helpers) =>
				handler(createModalSubmitInteraction(interaction, helpers)),
			commitInitialResponse,
		);
	}

	private async runWithResponseLifecycle<T extends APIInteraction>(
		interaction: T,
		executor: (
			helpers: {
				canRespond: (interactionId: string) => boolean;
				trackResponse: (
					interactionId: string,
					token: string,
					state: "deferred" | "responded",
				) => void;
				onAck: (response: APIInteractionResponse) => void;
				sendFollowUp: (
					token: string,
					response: APIInteractionResponse,
					messageId?: string,
				) => Promise<void>;
			},
		) => Promise<APIInteractionResponse | void> | APIInteractionResponse | void,
		commitInitialResponse?: InitialResponseCommitter,
	): Promise<APIInteractionResponse | void> {
		let ackResponse: APIInteractionResponse | undefined;
		let initialResponseCommitted = false;
		let followUpSent = false;
		let committedInitialResponse: APIInteractionResponse | undefined;
		const helpers = {
			// Legacy helper contracts use canRespond for both initial acknowledgements
			// and later editReply/followUp calls. The compat layer does not currently
			// track Discord token expiry, so we only block on real expiry outside of
			// this helper and allow the wrapped interaction methods to complete.
			canRespond: (_interactionId: string) => true,
			trackResponse: (
				interactionId: string,
				_token: string,
				state: "deferred" | "responded",
			) => {
				this.responseStates.set(interactionId, state);
			},
			onAck: (response: APIInteractionResponse) => {
				ackResponse = response;
				if (!initialResponseCommitted && commitInitialResponse?.(response)) {
					initialResponseCommitted = true;
					committedInitialResponse = response;
				}
			},
			sendFollowUp: async (
				token: string,
				response: APIInteractionResponse,
				messageId?: string,
			) => {
				// If the initial interaction response has not been sent yet, collapse the
				// deferred/edit flow back into a single immediate response instead of
				// calling the webhook endpoints early.
				if (!initialResponseCommitted) {
					ackResponse = response;
					this.responseStates.set(interaction.id, "responded");
					return;
				}

				const responseData = "data" in response ? response.data ?? {} : {};
				if (messageId === "@original") {
					await this.getRestClient().editOriginal(token, responseData);
					followUpSent = true;
					return;
				}
				await this.getRestClient().createFollowup(token, responseData);
				followUpSent = true;
			},
		};

		const autoDeferMs = Math.min(
			2500,
			this.options.timeoutConfig?.initialResponseTimeout ?? 2500,
		);
		const autoDeferTimer =
			this.options.timeoutConfig?.autoDeferSlowOperations === true
				? setTimeout(() => {
						if (initialResponseCommitted) return;
						if (this.responseStates.get(interaction.id)) return;
						if (!helpers.canRespond(interaction.id)) return;
						if (this.options.debug || this.options.timeoutConfig?.enableResponseDebugLogging) {
							console.warn(
								`[MiniInteraction] Auto-deferred interaction ${interaction.id} after ${autoDeferMs}ms.`,
							);
						}
						const deferredResponse =
							this.getDefaultInitialResponse(interaction);
						ackResponse = deferredResponse;
						helpers.trackResponse(interaction.id, interaction.token, "deferred");
						if (!initialResponseCommitted && commitInitialResponse?.(deferredResponse)) {
							initialResponseCommitted = true;
							committedInitialResponse = deferredResponse;
						}
					}, autoDeferMs)
				: undefined;

		const timeoutWarningMs = this.options.timeoutConfig?.initialResponseTimeout;
		const timeoutWarningTimer =
			this.options.timeoutConfig?.enableTimeoutWarnings && timeoutWarningMs
				? setTimeout(() => {
						if (this.responseStates.get(interaction.id)) return;
						console.warn(
							`[MiniInteraction] Interaction ${interaction.id} exceeded ${timeoutWarningMs}ms without a response.`,
						);
					}, timeoutWarningMs)
				: undefined;

		try {
			const result = await executor(helpers);
			if (this.options.debug || this.options.timeoutConfig?.enableResponseDebugLogging) {
				console.debug(
					`[MiniInteraction] Interaction ${interaction.id} completed with ${result ? "explicit" : "fallback"} response.`,
				);
			}
			if (
				initialResponseCommitted &&
				result &&
				!followUpSent &&
				committedInitialResponse &&
				this.isDeferredResponse(committedInitialResponse) &&
				!this.isDeferredResponse(result)
			) {
				const responseData = "data" in result ? result.data ?? {} : {};
				await this.getRestClient().editOriginal(interaction.token, responseData);
			}
			if (initialResponseCommitted) {
				return undefined;
			}
			initialResponseCommitted = true;
			return result ?? ackResponse;
		} finally {
			if (autoDeferTimer) clearTimeout(autoDeferTimer);
			if (timeoutWarningTimer) clearTimeout(timeoutWarningTimer);
			this.responseStates.delete(interaction.id);
		}
	}

	private async loadModules(): Promise<LoadedModules> {
		if (!this.loadedModulesPromise) {
			this.loadedModulesPromise = this.discoverModules();
		}
		return this.loadedModulesPromise;
	}

	private async discoverModules(): Promise<LoadedModules> {
		const commands = this.options.commandsDirectory
			? await this.loadDirectory(this.options.commandsDirectory)
			: [];
		const components = this.options.componentsDirectory
			? await this.loadDirectory(this.options.componentsDirectory)
			: [];

		const loaded: LoadedModules = {
			commands: [],
			components: [],
			modals: [],
			commandLookup: new Map(),
			componentLookup: new Map(),
			modalLookup: new Map(),
		};

		for (const { filePath, value } of commands) {
			if (this.isInteractionCommand(value)) {
				loaded.commands.push(value);
			} else if (this.options.debug) {
				console.warn(`[MiniInteraction] Ignored non-command module: ${filePath}`);
			}
		}

		for (const { filePath, value } of components) {
			if (!this.isCustomIdHandler(value)) {
				if (this.options.debug) {
					console.warn(`[MiniInteraction] Ignored non-component module: ${filePath}`);
				}
				continue;
			}

			if (this.looksLikeModalFile(filePath)) {
				loaded.modals.push(value as InteractionModal);
			} else {
				loaded.components.push(value as InteractionComponent);
			}
		}

		for (const command of loaded.commands) {
			let payload: { name?: unknown; type?: unknown };
			try {
				payload = this.resolveCommandPayload(command) as {
					name?: unknown;
					type?: unknown;
				};
			} catch (error) {
				if (this.options.debug) {
					console.warn("[MiniInteraction] Ignored invalid command module:", error);
				}
				continue;
			}
			if (typeof payload.name !== "string") continue;
			const type =
				typeof payload.type === "number"
					? (payload.type as ApplicationCommandType)
					: ApplicationCommandType.ChatInput;
			const key = this.commandLookupKey(type, payload.name);
			if (!loaded.commandLookup.has(key)) {
				loaded.commandLookup.set(key, command);
			}
		}

		for (const component of loaded.components) {
			if (!loaded.componentLookup.has(component.customId)) {
				loaded.componentLookup.set(component.customId, component);
			}
		}

		for (const modal of loaded.modals) {
			if (!loaded.modalLookup.has(modal.customId)) {
				loaded.modalLookup.set(modal.customId, modal);
			}
		}

		return loaded;
	}

	private commandLookupKey(type: ApplicationCommandType, name: string): string {
		return `${type}:${name}`;
	}

	private async loadDirectory(directory: string): Promise<Array<{ filePath: string; value: unknown }>> {
		const absoluteDirectory = path.resolve(this.projectRoot, directory);
		const files = await this.walkFiles(absoluteDirectory);
		const loaded = await Promise.all(
			files
				.filter((filePath) => this.isImportableModule(filePath))
				.map(async (filePath) => ({
					filePath,
					values: this.normalizeModuleExports(
						await import(pathToFileURL(filePath).href),
					),
				})),
		);

		return loaded.flatMap(({ filePath, values }) =>
			values.map((value) => ({ filePath, value })),
		);
	}

	private normalizeModuleExports(moduleValue: Record<string, unknown>): unknown[] {
		const values: unknown[] = [];
		if ("default" in moduleValue) {
			values.push(...this.normalizeExportValue(moduleValue.default));
		}

		for (const [key, value] of Object.entries(moduleValue)) {
			if (key === "default") continue;
			values.push(...this.normalizeExportValue(value));
		}

		return values;
	}

	private normalizeExportValue(value: unknown): unknown[] {
		if (Array.isArray(value)) return value;
		return [value];
	}

	private async walkFiles(directory: string): Promise<string[]> {
		const entries = await readdir(directory, { withFileTypes: true });
		const results = await Promise.all(
			entries.map(async (entry) => {
				const resolvedPath = path.join(directory, entry.name);
				if (entry.isDirectory()) {
					return this.walkFiles(resolvedPath);
				}
				return [resolvedPath];
			}),
		);

		return results.flat();
	}

	private scheduleBackgroundTask(
		promise: Promise<unknown>,
		fallbackWaitUntil?: (promise: Promise<unknown>) => void,
	): void {
		if (fallbackWaitUntil) {
			try {
				fallbackWaitUntil(promise);
			} catch {
				void promise;
			}
		} else {
			try {
				vercelWaitUntil(promise);
			} catch {
				void promise;
			}
		}
	}

	private getDefaultInitialResponse(interaction: APIInteraction): APIInteractionResponse {
		if (interaction.type === InteractionType.MessageComponent) {
			return { type: InteractionResponseType.DeferredMessageUpdate };
		}

		return { type: InteractionResponseType.DeferredChannelMessageWithSource };
	}

	private isDeferredResponse(response: APIInteractionResponse): boolean {
		return (
			response.type === InteractionResponseType.DeferredChannelMessageWithSource ||
			response.type === InteractionResponseType.DeferredMessageUpdate
		);
	}

	private isImportableModule(filePath: string): boolean {
		if (filePath.endsWith(".d.ts")) return false;
		return /\.(ts|mts|js|mjs|cjs)$/i.test(filePath);
	}

	private isInteractionCommand(value: unknown): value is InteractionCommand {
		return (
			typeof value === "object" &&
			value !== null &&
			"data" in value &&
			"handler" in value &&
			typeof (value as { handler: unknown }).handler === "function"
		);
	}

	private resolveCommandPayload(command: InteractionCommand): Record<string, unknown> {
		const data = command.data as {
			toJSON?: () => Record<string, unknown>;
		};
		if (typeof data.toJSON === "function") {
			return data.toJSON();
		}
		return command.data as unknown as Record<string, unknown>;
	}

	private isCustomIdHandler(
		value: unknown,
	): value is InteractionComponent | InteractionModal {
		return (
			typeof value === "object" &&
			value !== null &&
			"customId" in value &&
			"handler" in value &&
			typeof (value as { customId: unknown }).customId === "string" &&
			typeof (value as { handler: unknown }).handler === "function"
		);
	}

	private looksLikeModalFile(filePath: string): boolean {
		const normalized = filePath.toLowerCase();
		return (
			normalized.includes(`${path.sep}modals${path.sep}`) ||
			normalized.endsWith(".modal.ts") ||
			normalized.endsWith(".modal.js") ||
			normalized.includes("_modal.") ||
			normalized.includes("-modal.")
		);
	}

	private async readRawBody(req: NodeRequest): Promise<string> {
		if (typeof req.rawBody === "string") return req.rawBody;
		if (req.rawBody instanceof Uint8Array) {
			return Buffer.from(req.rawBody).toString("utf8");
		}
		if (typeof req.body === "string") return req.body;
		if (req.body instanceof Uint8Array) {
			return Buffer.from(req.body).toString("utf8");
		}
		if (req.body && typeof req.body === "object") {
			return JSON.stringify(req.body);
		}
		if (typeof req[Symbol.asyncIterator] === "function") {
			const chunks: Buffer[] = [];
			for await (const chunk of req as AsyncIterable<Uint8Array>) {
				chunks.push(Buffer.from(chunk));
			}
			return Buffer.concat(chunks).toString("utf8");
		}
		return "";
	}

	private getHeader(headers: NodeRequest["headers"], name: string): string | undefined {
		if (typeof (headers as { get?: unknown }).get === "function") {
			return (headers as { get(name: string): string | null }).get(name) ?? undefined;
		}

		const recordHeaders = headers as Record<string, string | string[] | undefined>;
		const direct =
			recordHeaders[name] ??
			recordHeaders[name.toLowerCase()] ??
			recordHeaders[name.toUpperCase()];

		if (Array.isArray(direct)) return direct[0];
		return direct;
	}

	private sendJson(res: NodeResponse, statusCode: number, body: unknown): void {
		if (typeof res.status === "function" && typeof res.json === "function") {
			const response = res.status(statusCode);
			response.json?.(body);
			return;
		}

		res.statusCode = statusCode;
		res.setHeader?.("Content-Type", "application/json; charset=utf-8");
		res.end(JSON.stringify(body));
	}

	private async loadHtmlFile(htmlFile: string): Promise<string> {
		const absolutePath = path.resolve(this.projectRoot, htmlFile);
		return readFile(absolutePath, "utf8");
	}

	private async renderOAuthTemplate(
		res: NodeResponse,
		template: OAuthPageTemplate,
	): Promise<void> {
		const html = await this.loadHtmlFile(template.htmlFile);
		this.sendHtml(res, 200, html);
	}

	private sendHtml(res: NodeResponse, statusCode: number, html: string): void {
		if (typeof res.status === "function" && typeof res.end === "function") {
			res.status(statusCode);
		}
		res.statusCode = statusCode;
		res.setHeader?.("Content-Type", "text/html; charset=utf-8");
		res.end(html);
	}

	private getOAuthConfig(): {
		appId: string;
		appSecret: string;
		redirectUri: string;
	} {
		const appId =
			this.options.applicationId ??
			process.env.DISCORD_APPLICATION_ID ??
			process.env.DISCORD_APP_ID;
		const appSecret = process.env.DISCORD_CLIENT_SECRET ?? process.env.DISCORD_APPLICATION_SECRET;
		const redirectUri = process.env.DISCORD_REDIRECT_URI;

		if (!appId || !appSecret || !redirectUri) {
			throw new Error(
				"[MiniInteraction] Missing OAuth config. Expected DISCORD_APPLICATION_ID, DISCORD_CLIENT_SECRET and DISCORD_REDIRECT_URI.",
			);
		}

		return { appId, appSecret, redirectUri };
	}

	private getCookie(req: NodeRequest, name: string): string | undefined {
		const cookieHeader = this.getHeader(req.headers, "cookie");
		if (!cookieHeader) return undefined;

		for (const rawPart of cookieHeader.split(";")) {
			const [rawKey, ...rawValue] = rawPart.trim().split("=");
			if (rawKey === name) {
				return decodeURIComponent(rawValue.join("="));
			}
		}

		return undefined;
	}

	// ───────────────────────────────────────────────
	// Cloudflare Workers support
	// ───────────────────────────────────────────────

	/**
	 * Create a Cloudflare Workers handler.
	 *
	 * ```ts
	 * import { MiniInteraction } from "mini-interactions/node";
	 * const mini = new MiniInteraction();
	 * export default {
	 *   async fetch(request: Request, env: Record<string, string>, ctx: ExecutionContext): Promise<Response> {
	 *     return mini.createCloudflareHandler()(request, env, ctx);
	 *   }
	 * };
	 * ```
	 */
	createCloudflareHandler(): (
		request: Request,
		env: CloudflareEnv,
		ctx: CloudflareExecutionContext,
	) => Promise<Response> {
		return async (
			request: Request,
			env: CloudflareEnv,
			ctx: CloudflareExecutionContext,
		): Promise<Response> => {
			let responseSent = false;
			let committedResponse: Response | undefined;
			let resolveInitialCommit: (() => void) | undefined;
			const initialCommitPromise = new Promise<void>((resolve) => {
				resolveInitialCommit = resolve;
			});

			const commitInitialResponse: InitialResponseCommitter = (response) => {
				if (responseSent) return false;
				committedResponse = new Response(JSON.stringify(response), {
					status: 200,
					headers: { "Content-Type": "application/json; charset=utf-8" },
				});
				responseSent = true;
				resolveInitialCommit?.();
				return true;
			};

			try {
				const body = await request.text();
				const signature = request.headers.get("x-signature-ed25519") ?? undefined;
				const timestamp = request.headers.get("x-signature-timestamp") ?? undefined;
				const publicKey =
					this.options.publicKey ??
					env.DISCORD_PUBLIC_KEY ??
					(typeof process !== "undefined" ? process.env.DISCORD_PUBLIC_KEY : undefined);

				if (!publicKey) {
					return new Response(
						JSON.stringify({ error: "[MiniInteraction] Missing DISCORD_PUBLIC_KEY." }),
						{ status: 500, headers: { "Content-Type": "application/json" } },
					);
				}

				if (!signature || !timestamp) {
					return new Response(
						JSON.stringify({ error: "[MiniInteraction] Missing Discord signature headers." }),
						{ status: 401, headers: { "Content-Type": "application/json" } },
					);
				}

				const interaction = await verifyAndParseInteraction({
					body,
					signature,
					timestamp,
					publicKey,
				});

				if (interaction.type === InteractionType.Ping) {
					return new Response(
						JSON.stringify({ type: InteractionResponseType.Pong }),
						{ status: 200, headers: { "Content-Type": "application/json" } },
					);
				}

				this.primeRestClient(env);
				const dispatchPromise = this.dispatch(interaction, commitInitialResponse);
				const backgroundPromise = dispatchPromise.catch((error) => {
					if (this.options.debug) {
						console.error(
							"[MiniInteraction] Background interaction processing failed",
							error,
						);
					}
				});
				const settled = await Promise.race([
					dispatchPromise.then(
						(response) => ({ kind: "result" as const, response }),
						(error) => ({ kind: "error" as const, error }),
					),
					initialCommitPromise.then(() => ({ kind: "committed" as const })),
				]);

				if (settled.kind === "committed") {
					this.scheduleBackgroundTask(backgroundPromise, ctx.waitUntil);
					return committedResponse!;
				}

				if (settled.kind === "error") {
					throw settled.error;
				}

				const response = settled.response;
				if (!responseSent) {
					const body = response ?? this.getDefaultInitialResponse(interaction);
					committedResponse = new Response(JSON.stringify(body), {
						status: 200,
						headers: { "Content-Type": "application/json; charset=utf-8" },
					});
					responseSent = true;
				}

				return committedResponse!;
			} catch (error) {
				const message =
					error instanceof Error ? error.message : "[MiniInteraction] Unknown error";
				if (this.options.debug) {
					console.error("[MiniInteraction] createCloudflareHandler failed", error);
				}
				return new Response(
					JSON.stringify({ error: message }),
					{ status: 500, headers: { "Content-Type": "application/json" } },
				);
			}
		};
	}

	/**
	 * Cloudflare Workers version of discordOAuthVerificationPage().
	 * Returns a handler that reads HTML from the provided string instead of the filesystem.
	 *
	 * ```ts
	 * import { MiniInteraction } from "mini-interactions/node";
	 * import landingHtml from "../index.html";
	 * const mini = new MiniInteraction();
	 * export const oauthLanding = mini.cloudflareOAuthVerificationPage({
	 *   html: landingHtml,
	 * });
	 * ```
	 */
	cloudflareOAuthVerificationPage(options: {
		html: string;
		scopes?: string[];
	}): (request: Request, env: CloudflareEnv, ctx: CloudflareExecutionContext) => Promise<Response> {
		return async (
			request: Request,
			env: CloudflareEnv,
			_ctx: CloudflareExecutionContext,
		): Promise<Response> => {
			const oauthConfig = this.getOAuthConfigFromEnv(env);
			const { url, state } = generateOAuthUrl(
				oauthConfig,
				options.scopes ?? [
					"applications.commands",
					"identify",
					"guilds",
					"role_connections.write",
				],
			);
			const rendered = options.html.replaceAll("{{OAUTH_URL_RAW}}", url);
			return new Response(rendered, {
				status: 200,
				headers: {
					"Content-Type": "text/html; charset=utf-8",
					"Set-Cookie": `mini_oauth_state=${encodeURIComponent(state)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=900`,
				},
			});
		};
	}

	/**
	 * Cloudflare Workers version of discordOAuthCallback().
	 * Returns a handler that renders HTML from strings instead of reading from the filesystem.
	 *
	 * ```ts
	 * import { MiniInteraction } from "mini-interactions/node";
	 * import successHtml from "../public/pages/connected.html";
	 * import failedHtml from "../public/pages/failed.html";
	 * const mini = new MiniInteraction();
	 * export const oauthCallback = mini.cloudflareOAuthCallback({
	 *   templates: {
	 *     success: { html: successHtml },
	 *     missingCode: { html: failedHtml },
	 *     oauthError: { html: failedHtml },
	 *     invalidState: { html: failedHtml },
	 *     serverError: { html: failedHtml },
	 *   },
	 *   onAuthorize: async ({ user, tokens }) => {
	 *     // Store tokens, update metadata, etc.
	 *   },
	 * });
	 * ```
	 */
	cloudflareOAuthCallback(options: {
		templates: {
			success: { html: string };
			missingCode: { html: string };
			oauthError: { html: string };
			invalidState: { html: string };
			serverError: { html: string };
		};
		onAuthorize?: (payload: {
			user: DiscordUser;
			tokens: OAuthTokens;
			request: Request;
			env: CloudflareEnv;
		}) => Promise<void> | void;
	}): (
		request: Request,
		env: CloudflareEnv,
		ctx: CloudflareExecutionContext,
	) => Promise<Response> {
		return async (
			request: Request,
			env: CloudflareEnv,
			_ctx: CloudflareExecutionContext,
		): Promise<Response> => {
			try {
				const requestUrl = new URL(request.url);
				const error = requestUrl.searchParams.get("error");
				const code = requestUrl.searchParams.get("code");
				const state = requestUrl.searchParams.get("state");
				const cookieState = this.getCookieFromHeaders(request.headers, "mini_oauth_state");

				if (error) {
					return this.renderTemplateResponse(options.templates.oauthError);
				}

				if (!code) {
					return this.renderTemplateResponse(options.templates.missingCode);
				}

				if (!state || !cookieState || state !== cookieState) {
					return this.renderTemplateResponse(options.templates.invalidState);
				}

				const tokens = await getOAuthTokens(code, this.getOAuthConfigFromEnv(env));
				const user = await getDiscordUser(tokens.access_token);

				await options.onAuthorize?.({ user, tokens, request, env });

				const response = this.renderTemplateResponse(options.templates.success);
				response.headers.set(
					"Set-Cookie",
					"mini_oauth_state=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0",
				);
				return response;
			} catch (error) {
				if (this.options.debug) {
					console.error("[MiniInteraction] cloudflareOAuthCallback failed", error);
				}
				return this.renderTemplateResponse(options.templates.serverError);
			}
		};
	}

	private getOAuthConfigFromEnv(env?: CloudflareEnv): {
		appId: string;
		appSecret: string;
		redirectUri: string;
	} {
		const processEnv = typeof process !== "undefined" ? process.env : undefined;
		const appId =
			this.options.applicationId ??
			(env?.DISCORD_APPLICATION_ID) ??
			processEnv?.DISCORD_APPLICATION_ID ??
			processEnv?.DISCORD_APP_ID;
		const appSecret =
			(env?.DISCORD_CLIENT_SECRET) ??
			processEnv?.DISCORD_CLIENT_SECRET ??
			processEnv?.DISCORD_APPLICATION_SECRET;
		const redirectUri =
			(env?.DISCORD_REDIRECT_URI) ??
			processEnv?.DISCORD_REDIRECT_URI;

		if (!appId || !appSecret || !redirectUri) {
			throw new Error(
				"[MiniInteraction] Missing OAuth config. Expected DISCORD_APPLICATION_ID, DISCORD_CLIENT_SECRET and DISCORD_REDIRECT_URI.",
			);
		}

		return { appId, appSecret, redirectUri };
	}

	private getCookieFromHeaders(headers: Headers, name: string): string | undefined {
		const cookieHeader = headers.get("cookie");
		if (!cookieHeader) return undefined;

		for (const rawPart of cookieHeader.split(";")) {
			const [rawKey, ...rawValue] = rawPart.trim().split("=");
			if (rawKey === name) {
				return decodeURIComponent(rawValue.join("="));
			}
		}

		return undefined;
	}

	private renderTemplateResponse(template: { html: string }): Response {
		return new Response(template.html, {
			status: 200,
			headers: { "Content-Type": "text/html; charset=utf-8" },
		});
	}
}

export const LegacyMiniInteractionAdapter = MiniInteraction;
