import type {
	APIInteractionResponse,
	APIInteractionResponseCallbackData,
	APIModalInteractionResponseCallbackData,
} from "discord-api-types/v10";

import type { ParsedInteraction } from "../../types/discord.js";
import { DiscordRestClient } from "../http/DiscordRestClient.js";
import type { DiscordSentMessage } from "../messages/DiscordSentMessage.js";
import type {
	BaseDiscordMessageOptions,
	DiscordSendMessageOptions,
} from "../messages/message-payloads.js";

export type InteractionContextOptions = {
	interaction: ParsedInteraction;
	rest?: DiscordRestClient;
	autoAck?: { enabled: boolean; delayMs?: number };
	onDiagnostic?: (message: string) => void;
};

export class InteractionContext {
	private responded = false;
	private autoAckTimer?: ReturnType<typeof setTimeout>;

	constructor(private readonly options: InteractionContextOptions) {
		if (options.autoAck?.enabled) {
			const delay = options.autoAck.delayMs ?? 2000;
			this.autoAckTimer = setTimeout(() => {
				if (!this.responded) {
					options.onDiagnostic?.(
						`[InteractionContext] auto-ack triggered for ${this.options.interaction.id}`,
					);
				}
			}, delay);
		}
	}

	reply(data: APIInteractionResponseCallbackData): APIInteractionResponse {
		this.responded = true;
		this.clearAutoAck();
		return { type: 4, data };
	}

	deferReply(ephemeral = false): APIInteractionResponse {
		this.responded = true;
		this.clearAutoAck();
		return { type: 5, data: ephemeral ? { flags: 64 } : undefined };
	}

	showModal(data: APIModalInteractionResponseCallbackData): APIInteractionResponse {
		this.responded = true;
		this.clearAutoAck();
		return { type: 9, data };
	}

	editReply(body: BaseDiscordMessageOptions): Promise<DiscordSentMessage> {
		return this.requireRest().editOriginalMessage(this.options.interaction.token, body);
	}

	followUp(body: BaseDiscordMessageOptions): Promise<DiscordSentMessage> {
		return this.requireRest().createFollowupMessage(this.options.interaction.token, body);
	}

	/** Deletes the original interaction response. */
	deleteOriginal(): Promise<void> {
		return this.requireRest().deleteOriginal(this.options.interaction.token);
	}

	/** Deletes a follow-up message sent for this interaction. */
	deleteFollowup(messageId: string): Promise<void> {
		return this.requireRest().deleteFollowup(this.options.interaction.token, messageId);
	}

	send(body: DiscordSendMessageOptions): Promise<DiscordSentMessage> {
		return this.requireRest().sendMessage(body);
	}

	get hasResponded(): boolean {
		return this.responded;
	}

	private requireRest(): DiscordRestClient {
		if (!this.options.rest) {
			throw new Error(
				"[InteractionContext] A Discord REST client is required for follow-up messages. Provide applicationId and token when creating the bot.",
			);
		}
		return this.options.rest;
	}

	private clearAutoAck(): void {
		if (this.autoAckTimer) clearTimeout(this.autoAckTimer);
	}
}
