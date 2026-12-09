import {
	ButtonStyle,
	ComponentType,
	TextInputStyle,
	type APIButtonComponent,
	type APIModalInteractionResponseCallbackData,
	type APIStringSelectComponent,
} from "discord-api-types/v10";

import type { DiscordRestClient } from "../core/http/DiscordRestClient.js";
import type { BaseDiscordMessageOptions } from "../core/messages/message-payloads.js";
import type { MessageMiniActionRow } from "../types/ComponentTypes.js";
import type {
	CreateFreeCloudSessionOptions,
	DevinClient,
	DevinSession,
	DevinSessionMessage,
} from "./DevinClient.js";

const DEVIN_CUSTOM_ID_PREFIX = "dv";
const MAX_DISCORD_CONTENT_LENGTH = 1900;
const MAX_COMPONENT_LABEL_LENGTH = 80;
const MAX_SELECT_TEXT_LENGTH = 100;

export type DevinDecision = {
	question: string;
	options: string[];
};

export type DevinBridgeState = {
	channelId: string;
	messageId?: string;
	contentHash?: string;
	decisionOptions?: string[];
	ownerUserId?: string;
	updatedAt?: number;
};

export interface DevinBridgeStore {
	get(sessionId: string): Promise<DevinBridgeState | undefined>;
	set(sessionId: string, state: DevinBridgeState): Promise<void>;
	list?(): Promise<Array<[string, DevinBridgeState]>>;
}

export class MemoryDevinBridgeStore implements DevinBridgeStore {
	private readonly states = new Map<string, DevinBridgeState>();

	async get(sessionId: string): Promise<DevinBridgeState | undefined> {
		const state = this.states.get(sessionId);
		return state ? { ...state } : undefined;
	}

	async set(sessionId: string, state: DevinBridgeState): Promise<void> {
		this.states.set(sessionId, { ...state });
	}

	async list(): Promise<Array<[string, DevinBridgeState]>> {
		return [...this.states.entries()].map(([sessionId, state]) => [sessionId, { ...state }]);
	}
}

export type DevinDiscordBridgeOptions = {
	devin: DevinClient;
	discord: DiscordRestClient;
	store?: DevinBridgeStore;
};

export type CreateBridgedFreeSessionOptions = CreateFreeCloudSessionOptions & {
	channelId: string;
	ownerUserId: string;
};

export type DevinBridgeSyncResult = {
	changed: boolean;
	payload: BaseDiscordMessageOptions;
	session: DevinSession;
	state: DevinBridgeState;
};

export type DevinComponentAction =
	| { type: "reply"; sessionId: string }
	| { type: "refresh"; sessionId: string }
	| { type: "stop"; sessionId: string }
	| { type: "decision-yes"; sessionId: string }
	| { type: "decision-no"; sessionId: string }
	| { type: "decision-select"; sessionId: string };

export type DevinBridgeComponentResult =
	| { handled: false }
	| { handled: true; action: "modal"; modal: APIModalInteractionResponseCallbackData }
	| { handled: true; action: "synced"; result: DevinBridgeSyncResult }
	| { handled: true; action: "stopped"; result: DevinBridgeSyncResult };

export class DevinDiscordBridge {
	private readonly store: DevinBridgeStore;

	constructor(private readonly options: DevinDiscordBridgeOptions) {
		this.store = options.store ?? new MemoryDevinBridgeStore();
	}

	async createFreeSession(options: CreateBridgedFreeSessionOptions): Promise<DevinBridgeSyncResult> {
		const { channelId, ownerUserId, ...sessionOptions } = options;
		const session = await this.options.devin.createFreeCloudSession(sessionOptions);
		const payload = renderDevinSession(session, []);
		const message = await this.options.discord.sendMessage({ channelId, ...payload });
		const state: DevinBridgeState = {
			channelId,
			messageId: message.id,
			contentHash: hashDiscordPayload(payload),
			ownerUserId,
			updatedAt: Date.now(),
		};
		await this.store.set(session.session_id, state);
		return { changed: true, payload, session, state };
	}

	async attachSession(
		sessionId: string,
		channelId: string,
		messageId?: string,
		ownerUserId?: string,
	): Promise<DevinBridgeState> {
		const state: DevinBridgeState = { channelId, messageId, ownerUserId, updatedAt: Date.now() };
		await this.store.set(normaliseSessionId(sessionId), state);
		return state;
	}

	async syncSession(sessionId: string): Promise<DevinBridgeSyncResult> {
		const id = normaliseSessionId(sessionId);
		const currentState = await this.requireState(id);
		const [session, messages] = await Promise.all([
			this.options.devin.getSession(id),
			this.options.devin.listAllMessages(id),
		]);
		const decision = latestDevinDecision(messages);
		const payload = renderDevinSession(session, messages, decision);
		const contentHash = hashDiscordPayload(payload);
		const nextState: DevinBridgeState = {
			...currentState,
			contentHash,
			decisionOptions: decision?.options,
			updatedAt: Date.now(),
		};

		if (currentState.contentHash !== contentHash) {
			if (currentState.messageId) {
				await this.options.discord.editMessage(currentState.channelId, currentState.messageId, payload);
			} else {
				const message = await this.options.discord.sendMessage({ channelId: currentState.channelId, ...payload });
				nextState.messageId = message.id;
			}
		}

		await this.store.set(id, nextState);
		return {
			changed: currentState.contentHash !== contentHash,
			payload,
			session,
			state: nextState,
		};
	}

	async syncAll(): Promise<DevinBridgeSyncResult[]> {
		if (!this.store.list) {
			throw new Error("[DevinDiscordBridge] the configured store cannot list attached sessions");
		}
		const results: DevinBridgeSyncResult[] = [];
		for (const [sessionId] of await this.store.list()) {
			results.push(await this.syncSession(sessionId));
		}
		return results;
	}

	async reply(sessionId: string, message: string): Promise<DevinBridgeSyncResult> {
		const id = normaliseSessionId(sessionId);
		await this.options.devin.sendMessage(id, message);
		return this.syncSession(id);
	}

	async stop(sessionId: string): Promise<DevinBridgeSyncResult> {
		const id = normaliseSessionId(sessionId);
		await this.options.devin.terminateSession(id);
		return this.syncSession(id);
	}

	async handleComponent(
		customId: string,
		values: readonly string[] = [],
		userId?: string,
	): Promise<DevinBridgeComponentResult> {
		const action = parseDevinComponentCustomId(customId);
		if (!action) return { handled: false };
		await this.assertCanUseSession(action.sessionId, userId);

		if (action.type === "reply") {
			return { handled: true, action: "modal", modal: buildDevinReplyModal(action.sessionId) };
		}
		if (action.type === "refresh") {
			return { handled: true, action: "synced", result: await this.syncSession(action.sessionId) };
		}
		if (action.type === "stop") {
			return { handled: true, action: "stopped", result: await this.stop(action.sessionId) };
		}

		let answer: string | undefined;
		if (action.type === "decision-yes") answer = "Yes";
		if (action.type === "decision-no") answer = "No";
		if (action.type === "decision-select") answer = decodeDecisionSelectValue(values[0]);
		if (!answer) {
			throw new Error("[DevinDiscordBridge] a decision selection is required");
		}

		return { handled: true, action: "synced", result: await this.reply(action.sessionId, answer) };
	}

	async handleReplyModal(customId: string, text: string, userId?: string): Promise<DevinBridgeSyncResult | undefined> {
		const sessionId = parseDevinReplyModalCustomId(customId);
		if (!sessionId) return undefined;
		await this.assertCanUseSession(sessionId, userId);
		return this.reply(sessionId, text);
	}

	private async assertCanUseSession(sessionId: string, userId?: string): Promise<void> {
		const state = await this.requireState(sessionId);
		if (state.ownerUserId && state.ownerUserId !== userId) {
			throw new Error(`[DevinDiscordBridge] Discord user is not allowed to control ${sessionId}`);
		}
	}

	private async requireState(sessionId: string): Promise<DevinBridgeState> {
		const state = await this.store.get(sessionId);
		if (!state) {
			throw new Error(`[DevinDiscordBridge] no Discord message is attached to ${sessionId}`);
		}
		return state;
	}
}

export function renderDevinSession(
	session: DevinSession,
	messages: readonly DevinSessionMessage[],
	decision: DevinDecision | null = latestDevinDecision(messages),
): BaseDiscordMessageOptions {
	const status = session.status_detail ?? session.status;
	const title = session.title || "Devin session";
	const transcript = formatTranscript(messages);
	const pullRequests = session.pull_requests.map((pr) => pr.pr_url);
	const contentLines = [
		`**Devin: ${truncatePlainText(title, 100)}**`,
		`\`${status}\` · <${session.url}>`,
	];

	if (decision) {
		contentLines.push("", `**Devin asks:** ${truncatePlainText(decision.question, 180)}`);
	}
	if (transcript) {
		contentLines.push("", transcript);
	}
	if (pullRequests.length > 0) {
		contentLines.push("", `**PRs:** ${pullRequests.map((url) => `<${url}>`).join(" · ")}`);
	}

	return {
		content: truncateDiscordContent(contentLines.join("\n")),
		components: buildDevinSessionComponents(session.session_id, session.url, decision),
		allowedMentions: { parse: [] },
	};
}

export function buildDevinSessionComponents(
	sessionId: string,
	sessionUrl: string,
	decision: DevinDecision | null,
): MessageMiniActionRow[] {
	const id = normaliseSessionId(sessionId);
	const rows: MessageMiniActionRow[] = [
		{
			type: ComponentType.ActionRow,
			components: [
				linkButton("Open in Devin", sessionUrl),
				button("Reply", ButtonStyle.Primary, devinComponentCustomId("r", id)),
				button("Refresh", ButtonStyle.Secondary, devinComponentCustomId("rf", id)),
				button("Stop", ButtonStyle.Danger, devinComponentCustomId("x", id)),
			],
		},
	];

	if (!decision) return rows;
	if (isYesNoDecision(decision)) {
		rows.push({
			type: ComponentType.ActionRow,
			components: [
				button("Yes", ButtonStyle.Success, devinComponentCustomId("dy", id)),
				button("No", ButtonStyle.Secondary, devinComponentCustomId("dn", id)),
			],
		});
		return rows;
	}

	rows.push({
		type: ComponentType.ActionRow,
		components: [decisionSelect(id, decision.options)],
	});
	return rows;
}

export function buildDevinReplyModal(sessionId: string): APIModalInteractionResponseCallbackData {
	return {
		custom_id: devinComponentCustomId("rm", normaliseSessionId(sessionId)),
		title: "Reply to Devin",
		components: [
			{
				type: ComponentType.Label,
				label: "Message",
				description: "Sent to the Devin session",
				component: {
					type: ComponentType.TextInput,
					custom_id: "reply",
					style: TextInputStyle.Paragraph,
					required: true,
					max_length: 4000,
					placeholder: "Tell Devin what to do next",
				},
			},
		],
	};
}

export function parseDevinComponentCustomId(customId: string): DevinComponentAction | undefined {
	const [prefix, action, sessionId] = customId.split(":");
	if (prefix !== DEVIN_CUSTOM_ID_PREFIX || !sessionId) return undefined;
	const id = normaliseSessionId(sessionId);
	switch (action) {
		case "r":
			return { type: "reply", sessionId: id };
		case "rf":
			return { type: "refresh", sessionId: id };
		case "x":
			return { type: "stop", sessionId: id };
		case "dy":
			return { type: "decision-yes", sessionId: id };
		case "dn":
			return { type: "decision-no", sessionId: id };
		case "ds":
			return { type: "decision-select", sessionId: id };
		default:
			return undefined;
	}
}

export function parseDevinReplyModalCustomId(customId: string): string | undefined {
	const [prefix, action, sessionId] = customId.split(":");
	return prefix === DEVIN_CUSTOM_ID_PREFIX && action === "rm" && sessionId
		? normaliseSessionId(sessionId)
		: undefined;
}

export function latestDevinDecision(messages: readonly DevinSessionMessage[]): DevinDecision | null {
	const latestDevinMessage = [...messages].reverse().find((message) => message.source === "devin");
	return latestDevinMessage ? extractDevinDecision(latestDevinMessage.message) : null;
}

export function extractDevinDecision(message: string): DevinDecision | null {
	const lines = message.split(/\r?\n/).map((line) => line.trim());
	const optionIndexes: number[] = [];
	const options: string[] = [];

	lines.forEach((line, index) => {
		const match = /^(?:\d{1,2}[.)]|[-*•]|[A-E][.)])\s+(.{2,160})$/.exec(line);
		if (!match) return;
		const option = stripMarkdown(match[1]).trim();
		if (option) {
			optionIndexes.push(index);
			options.push(option);
		}
	});

	if (options.length >= 2 && options.length <= 25) {
		const firstOptionIndex = optionIndexes[0];
		const question = nearestQuestionBefore(lines, firstOptionIndex) ?? firstQuestion(lines) ?? "Devin asks for a decision.";
		return { question, options: uniqueStrings(options).slice(0, 25) };
	}

	const question = lastQuestion(lines);
	if (question && isYesNoQuestion(question)) {
		return { question, options: ["Yes", "No"] };
	}
	return null;
}

function devinComponentCustomId(action: string, sessionId: string): string {
	return `${DEVIN_CUSTOM_ID_PREFIX}:${action}:${sessionId}`;
}

function normaliseSessionId(sessionId: string): string {
	return sessionId.startsWith("devin-") ? sessionId : `devin-${sessionId}`;
}

function button(
	label: string,
	style: ButtonStyle.Primary | ButtonStyle.Secondary | ButtonStyle.Success | ButtonStyle.Danger,
	customId: string,
): APIButtonComponent {
	return {
		type: ComponentType.Button,
		style,
		label: truncatePlainText(label, MAX_COMPONENT_LABEL_LENGTH),
		custom_id: customId,
	};
}

function linkButton(label: string, url: string): APIButtonComponent {
	return {
		type: ComponentType.Button,
		style: ButtonStyle.Link,
		label,
		url,
	};
}

function decisionSelect(sessionId: string, options: readonly string[]): APIStringSelectComponent {
	return {
		type: ComponentType.StringSelect,
		custom_id: devinComponentCustomId("ds", sessionId),
		placeholder: "Choose an answer for Devin",
		min_values: 1,
		max_values: 1,
		options: options.slice(0, 25).map((option, index) => {
			const label = truncatePlainText(option, MAX_SELECT_TEXT_LENGTH);
			return {
				label,
				value: `${index}:${truncatePlainText(option, MAX_SELECT_TEXT_LENGTH - 3)}`,
			};
		}),
	};
}

function decodeDecisionSelectValue(value: string | undefined): string | undefined {
	return value?.replace(/^\d{1,2}:/, "");
}

function formatTranscript(messages: readonly DevinSessionMessage[]): string {
	const recent = messages.slice(-4);
	return recent
		.map((message) => {
			const speaker = message.source === "devin" ? "Devin" : message.username ?? "User";
			const text = truncatePlainText(stripMarkdown(message.message), 420);
			return `> **${speaker}:** ${text}`;
		})
		.filter((line) => line.length > 0)
		.join("\n");
}

function nearestQuestionBefore(lines: readonly string[], beforeIndex: number): string | undefined {
	for (let index = beforeIndex - 1; index >= 0; index -= 1) {
		const line = stripMarkdown(lines[index]).trim();
		if (!line) continue;
		if (line.includes("?")) return truncatePlainText(line, 240);
		return undefined;
	}
	return undefined;
}

function firstQuestion(lines: readonly string[]): string | undefined {
	return lines.map((line) => stripMarkdown(line).trim()).find((line) => line.includes("?"));
}

function lastQuestion(lines: readonly string[]): string | undefined {
	return [...lines].reverse().map((line) => stripMarkdown(line).trim()).find((line) => line.includes("?"));
}

function isYesNoQuestion(question: string): boolean {
	return /^(should|would|do|does|did|can|could|is|are|was|were|will|may)\b/i.test(question.trim());
}

function isYesNoDecision(decision: DevinDecision): boolean {
	return decision.options.length === 2 && decision.options.every((option) => /^(yes|no)$/i.test(option));
}

function stripMarkdown(value: string): string {
	return value
		.replace(/```[\s\S]*?```/g, " ")
		.replace(/`([^`]*)`/g, "$1")
		.replace(/\[([^\]]+)\]\(([^)]+)\)/g, "$1")
		.replace(/[*_~#]/g, "")
		.replace(/\s+/g, " ")
		.trim();
}

function truncatePlainText(value: string, maxLength: number): string {
	if (value.length <= maxLength) return value;
	return `${value.slice(0, Math.max(0, maxLength - 1)).trimEnd()}…`;
}

function truncateDiscordContent(value: string): string {
	return truncatePlainText(value, MAX_DISCORD_CONTENT_LENGTH);
}

function uniqueStrings(values: readonly string[]): string[] {
	return [...new Set(values)];
}

function hashDiscordPayload(payload: BaseDiscordMessageOptions): string {
	return JSON.stringify(payload);
}
