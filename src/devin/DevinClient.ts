const DEFAULT_DEVIN_API_BASE_URL = "https://api.devin.ai";

/**
 * Mode id used by Devin's web app for Teams Free cloud sessions.
 * shortcut: this value is not documented in the v3 API enum; replace it when
 * Devin publishes an official Free mode value. If the API rejects it, session
 * creation fails before a session is started rather than falling back to a paid mode.
 */
export const DEVIN_FREE_CLOUD_MODE = "free-for-teams";

export type DevinDocumentedMode =
	| "normal"
	| "fast"
	| "fusion"
	| "lite"
	| "ultra"
	| "fast-ultra"
	| "swe-2-medium"
	| "swe-2-high"
	| "swe-2-max";

export type DevinMode = DevinDocumentedMode | typeof DEVIN_FREE_CLOUD_MODE;

export type DevinSessionStatus =
	| "new"
	| "claimed"
	| "running"
	| "exit"
	| "error"
	| "suspended"
	| "resuming";

export type DevinSessionStatusDetail =
	| "working"
	| "waiting_for_user"
	| "waiting_for_approval"
	| "finished"
	| "inactivity"
	| "user_request"
	| "usage_limit_exceeded"
	| "out_of_credits"
	| "out_of_quota"
	| "no_quota_allocation"
	| "payment_declined"
	| "org_usage_limit_exceeded"
	| "user_usage_limit_exceeded"
	| "total_session_limit_exceeded"
	| "contract_expired"
	| "error";

export type DevinSession = {
	session_id: string;
	url: string;
	status: DevinSessionStatus;
	status_detail?: DevinSessionStatusDetail | null;
	title?: string | null;
	org_id?: string | null;
	created_at: number;
	updated_at: number;
	acus_consumed: number;
	devin_mode?: DevinMode | null;
	is_archived?: boolean;
	on_demand_usage?: number | null;
	tags: string[];
	pull_requests: Array<{ pr_url: string; pr_state: string | null }>;
	child_session_ids?: string[] | null;
	parent_session_id?: string | null;
	structured_output?: Record<string, unknown> | null;
};

export type DevinSessionMessage = {
	event_id: string;
	source: "devin" | "user";
	message: string;
	created_at: number;
	origin?: string | null;
	user_id?: string | null;
	username?: string | null;
};

export type DevinAttachment = {
	attachment_id: string;
	name: string;
	url: string;
};

export type DevinPaginatedResponse<T> = {
	items: T[];
	end_cursor?: string | null;
	has_next_page?: boolean;
	total?: number | null;
};

export type DevinClientOptions = {
	token: string;
	orgId: string;
	apiBaseUrl?: string;
	fetch?: typeof fetch;
};

export type DevinRequestOptions = {
	method?: string;
	body?: unknown;
	headers?: HeadersInit;
};

export type CreateDevinSessionOptions = {
	prompt: string;
	title?: string;
	devinMode: DevinMode;
	repos?: string[];
	tags?: string[];
	playbookId?: string;
	maxAcuLimit?: number;
	resumable?: boolean;
	attachmentUrls?: string[];
	structuredOutputSchema?: Record<string, unknown>;
	structuredOutputRequired?: boolean;
	createAsUserId?: string;
};

export type CreateFreeCloudSessionOptions = Omit<CreateDevinSessionOptions, "devinMode">;

export type ListDevinSessionMessagesOptions = {
	after?: string;
	first?: number;
};

export class DevinApiError extends Error {
	constructor(
		readonly status: number,
		readonly method: string,
		readonly path: string,
		readonly body: string,
	) {
		super(`[DevinClient] ${method} ${path} failed: ${status}${body ? ` ${body}` : ""}`);
		this.name = "DevinApiError";
	}
}

export class DevinPaidSessionRefusalError extends Error {
	constructor(readonly session: DevinSession) {
		super(
			`[DevinClient] Free cloud session creation resolved to billed mode ${session.devin_mode ?? "unknown"}; the session was terminated.`,
		);
		this.name = "DevinPaidSessionRefusalError";
	}
}

export function isDevinFreeModeUnsupportedError(error: unknown): boolean {
	return error instanceof DevinApiError && [400, 422].includes(error.status) && error.body.includes(DEVIN_FREE_CLOUD_MODE);
}

// workerd throws "Illegal invocation" when the global fetch is invoked with a
// non-global `this`; wrap it unbound.
const workerSafeFetch: typeof fetch = (input, init) => fetch(input, init);

export class DevinClient {
	private readonly fetchImpl: typeof fetch;
	private readonly baseUrl: string;

	constructor(private readonly options: DevinClientOptions) {
		this.fetchImpl = options.fetch ?? workerSafeFetch;
		this.baseUrl = trimTrailingSlash(options.apiBaseUrl ?? DEFAULT_DEVIN_API_BASE_URL);
	}

	async request<T>(path: string, options: DevinRequestOptions = {}): Promise<T> {
		const method = options.method ?? (options.body === undefined ? "GET" : "POST");
		const headers = new Headers(options.headers);
		if (!headers.has("Authorization")) headers.set("Authorization", `Bearer ${this.options.token}`);
		if (!headers.has("Accept")) headers.set("Accept", "application/json");
		if (options.body !== undefined && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");

		const response = await this.fetchImpl(`${this.baseUrl}${path}`, {
			method,
			headers,
			body: options.body === undefined ? undefined : JSON.stringify(options.body),
		});

		if (!response.ok) {
			throw new DevinApiError(response.status, method, path, await response.text());
		}
		if (response.status === 204) return undefined as T;
		const text = await response.text();
		return (text ? JSON.parse(text) : undefined) as T;
	}

	createSession(options: CreateDevinSessionOptions): Promise<DevinSession> {
		return this.request<DevinSession>(this.organizationPath("/sessions"), {
			body: {
				prompt: options.prompt,
				title: options.title,
				devin_mode: options.devinMode,
				repos: options.repos,
				tags: options.tags,
				playbook_id: options.playbookId,
				max_acu_limit: options.maxAcuLimit,
				resumable: options.resumable,
				attachment_urls: options.attachmentUrls,
				structured_output_schema: options.structuredOutputSchema,
				structured_output_required: options.structuredOutputRequired,
				create_as_user_id: options.createAsUserId,
			},
		});
	}

	/**
	 * Creates a Teams Free cloud session without silently falling back to a billed mode.
	 * Devin's public v3 schema does not document the Free mode value yet, so a 400/422
	 * should be treated as "Free creation is unavailable" rather than retried as paid.
	 */
	async createFreeCloudSession(options: CreateFreeCloudSessionOptions): Promise<DevinSession> {
		const session = await this.createSession({ ...options, devinMode: DEVIN_FREE_CLOUD_MODE });
		if (session.devin_mode && session.devin_mode !== DEVIN_FREE_CLOUD_MODE) {
			try {
				await this.terminateSession(session.session_id);
			} catch {
				// The refusal error below is more actionable than a best-effort cleanup failure.
			}
			throw new DevinPaidSessionRefusalError(session);
		}
		return session;
	}

	getSession(sessionId: string): Promise<DevinSession> {
		return this.request<DevinSession>(this.organizationPath(`/sessions/${encodeSessionId(sessionId)}`));
	}

	listMessages(
		sessionId: string,
		options: ListDevinSessionMessagesOptions = {},
	): Promise<DevinPaginatedResponse<DevinSessionMessage>> {
		const params = new URLSearchParams();
		if (options.after) params.set("after", options.after);
		if (options.first !== undefined) params.set("first", String(options.first));
		const query = params.size > 0 ? `?${params.toString()}` : "";
		return this.request<DevinPaginatedResponse<DevinSessionMessage>>(
			this.organizationPath(`/sessions/${encodeSessionId(sessionId)}/messages${query}`),
		);
	}

	async listAllMessages(sessionId: string, options: { first?: number; maxPages?: number } = {}): Promise<DevinSessionMessage[]> {
		const messages: DevinSessionMessage[] = [];
		let after: string | undefined;
		const maxPages = options.maxPages ?? 10;

		for (let page = 0; page < maxPages; page += 1) {
			const result = await this.listMessages(sessionId, { after, first: options.first ?? 100 });
			messages.push(...result.items);
			if (!result.has_next_page || !result.end_cursor) break;
			after = result.end_cursor;
		}

		return messages;
	}

	sendMessage(sessionId: string, message: string, attachmentUrls?: string[]): Promise<DevinSession> {
		return this.request<DevinSession>(this.organizationPath(`/sessions/${encodeSessionId(sessionId)}/messages`), {
			body: {
				message,
				attachment_urls: attachmentUrls,
			},
		});
	}

	terminateSession(sessionId: string): Promise<DevinSession> {
		return this.request<DevinSession>(this.organizationPath(`/sessions/${encodeSessionId(sessionId)}`), {
			method: "DELETE",
		});
	}

	/** Uploads a file so its url can be passed to sendMessage; multipart, so the json request path is bypassed. */
	async uploadAttachment(file: Blob, filename: string): Promise<DevinAttachment> {
		const path = this.organizationPath("/attachments");
		const form = new FormData();
		form.append("file", file, filename);
		const response = await this.fetchImpl(`${this.baseUrl}${path}`, {
			method: "POST",
			headers: { Authorization: `Bearer ${this.options.token}`, Accept: "application/json" },
			body: form,
		});
		if (!response.ok) {
			throw new DevinApiError(response.status, "POST", path, await response.text());
		}
		return (await response.json()) as DevinAttachment;
	}

	private organizationPath(path: string): string {
		return `/v3/organizations/${encodeURIComponent(this.options.orgId)}${path}`;
	}
}

function encodeSessionId(sessionId: string): string {
	return encodeURIComponent(sessionId.startsWith("devin-") ? sessionId : `devin-${sessionId}`);
}

function trimTrailingSlash(value: string): string {
	return value.endsWith("/") ? value.slice(0, -1) : value;
}
