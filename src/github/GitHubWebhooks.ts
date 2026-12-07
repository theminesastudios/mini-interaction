import type {
	GitHubCheckRunEvent,
	GitHubCheckSuiteEvent,
	GitHubIssueCommentEvent,
	GitHubIssuesEvent,
	GitHubMilestoneEvent,
	GitHubPullRequestEvent,
	GitHubPushEvent,
	GitHubReleaseEvent,
	GitHubWebhookEventMap,
	GitHubWebhookPayload,
	GitHubWebhookRepository,
	GitHubWebhookRequest,
	GitHubWebhookSender,
	GitHubWorkflowJobEvent,
	GitHubWorkflowRunEvent,
} from "./GitHubWebhookEvents.js";
import {
	InvalidGitHubWebhookSignatureError,
	verifyGitHubWebhookRequest,
} from "./GitHubWebhookVerifier.js";

export type GitHubWebhookContext = {
	event: string;
	/** Delivery id from `X-GitHub-Delivery`; use it for idempotency because GitHub retries failures. */
	delivery: string;
	action: string | undefined;
	repository: GitHubWebhookRepository | undefined;
	sender: GitHubWebhookSender | undefined;
	installationId: number | undefined;
};

export type GitHubWebhookHandler<TPayload = GitHubWebhookPayload> = (
	payload: TPayload,
	ctx: GitHubWebhookContext,
) => Promise<void> | void;

export type GitHubWebhookErrorHandler = (
	error: unknown,
	request: GitHubWebhookRequest,
	ctx: GitHubWebhookContext,
) => Promise<void> | void;

type StoredHandler = GitHubWebhookHandler<GitHubWebhookPayload>;

/** Routes verified GitHub webhook deliveries by event name and optional action. */
export class GitHubWebhookRouter {
	private readonly handlers = new Map<string, StoredHandler>();
	private anyHandler: StoredHandler | undefined;
	private errorHandler: GitHubWebhookErrorHandler | undefined;

	on<TName extends keyof GitHubWebhookEventMap>(
		event: TName,
		handler: GitHubWebhookHandler<GitHubWebhookEventMap[TName]>,
	): this;
	on<TName extends keyof GitHubWebhookEventMap>(
		event: TName,
		action: string,
		handler: GitHubWebhookHandler<GitHubWebhookEventMap[TName]>,
	): this;
	on(event: string, handler: GitHubWebhookHandler): this;
	on(event: string, action: string, handler: GitHubWebhookHandler): this;
	on(
		event: string,
		actionOrHandler: string | GitHubWebhookHandler,
		maybeHandler?: GitHubWebhookHandler,
	): this {
		const action = typeof actionOrHandler === "string" ? actionOrHandler : undefined;
		const handler = typeof actionOrHandler === "function" ? actionOrHandler : maybeHandler;
		if (!handler) throw new TypeError("[GitHubWebhookRouter] handler is required");
		this.handlers.set(handlerKey(event, action), handler as StoredHandler);
		return this;
	}

	onPush(handler: GitHubWebhookHandler<GitHubPushEvent>): this {
		return this.on("push", handler);
	}

	onPullRequest(handler: GitHubWebhookHandler<GitHubPullRequestEvent>): this;
	onPullRequest(action: string, handler: GitHubWebhookHandler<GitHubPullRequestEvent>): this;
	onPullRequest(
		actionOrHandler: string | GitHubWebhookHandler<GitHubPullRequestEvent>,
		maybeHandler?: GitHubWebhookHandler<GitHubPullRequestEvent>,
	): this {
		return this.registerKnown("pull_request", actionOrHandler, maybeHandler);
	}

	onIssues(handler: GitHubWebhookHandler<GitHubIssuesEvent>): this;
	onIssues(action: string, handler: GitHubWebhookHandler<GitHubIssuesEvent>): this;
	onIssues(
		actionOrHandler: string | GitHubWebhookHandler<GitHubIssuesEvent>,
		maybeHandler?: GitHubWebhookHandler<GitHubIssuesEvent>,
	): this {
		return this.registerKnown("issues", actionOrHandler, maybeHandler);
	}

	onIssueComment(handler: GitHubWebhookHandler<GitHubIssueCommentEvent>): this;
	onIssueComment(action: string, handler: GitHubWebhookHandler<GitHubIssueCommentEvent>): this;
	onIssueComment(
		actionOrHandler: string | GitHubWebhookHandler<GitHubIssueCommentEvent>,
		maybeHandler?: GitHubWebhookHandler<GitHubIssueCommentEvent>,
	): this {
		return this.registerKnown("issue_comment", actionOrHandler, maybeHandler);
	}

	onMilestone(handler: GitHubWebhookHandler<GitHubMilestoneEvent>): this;
	onMilestone(action: string, handler: GitHubWebhookHandler<GitHubMilestoneEvent>): this;
	onMilestone(
		actionOrHandler: string | GitHubWebhookHandler<GitHubMilestoneEvent>,
		maybeHandler?: GitHubWebhookHandler<GitHubMilestoneEvent>,
	): this {
		return this.registerKnown("milestone", actionOrHandler, maybeHandler);
	}

	onWorkflowRun(handler: GitHubWebhookHandler<GitHubWorkflowRunEvent>): this;
	onWorkflowRun(action: string, handler: GitHubWebhookHandler<GitHubWorkflowRunEvent>): this;
	onWorkflowRun(
		actionOrHandler: string | GitHubWebhookHandler<GitHubWorkflowRunEvent>,
		maybeHandler?: GitHubWebhookHandler<GitHubWorkflowRunEvent>,
	): this {
		return this.registerKnown("workflow_run", actionOrHandler, maybeHandler);
	}

	onWorkflowJob(handler: GitHubWebhookHandler<GitHubWorkflowJobEvent>): this;
	onWorkflowJob(action: string, handler: GitHubWebhookHandler<GitHubWorkflowJobEvent>): this;
	onWorkflowJob(
		actionOrHandler: string | GitHubWebhookHandler<GitHubWorkflowJobEvent>,
		maybeHandler?: GitHubWebhookHandler<GitHubWorkflowJobEvent>,
	): this {
		return this.registerKnown("workflow_job", actionOrHandler, maybeHandler);
	}

	onCheckRun(handler: GitHubWebhookHandler<GitHubCheckRunEvent>): this;
	onCheckRun(action: string, handler: GitHubWebhookHandler<GitHubCheckRunEvent>): this;
	onCheckRun(
		actionOrHandler: string | GitHubWebhookHandler<GitHubCheckRunEvent>,
		maybeHandler?: GitHubWebhookHandler<GitHubCheckRunEvent>,
	): this {
		return this.registerKnown("check_run", actionOrHandler, maybeHandler);
	}

	onCheckSuite(handler: GitHubWebhookHandler<GitHubCheckSuiteEvent>): this;
	onCheckSuite(action: string, handler: GitHubWebhookHandler<GitHubCheckSuiteEvent>): this;
	onCheckSuite(
		actionOrHandler: string | GitHubWebhookHandler<GitHubCheckSuiteEvent>,
		maybeHandler?: GitHubWebhookHandler<GitHubCheckSuiteEvent>,
	): this {
		return this.registerKnown("check_suite", actionOrHandler, maybeHandler);
	}

	onRelease(handler: GitHubWebhookHandler<GitHubReleaseEvent>): this;
	onRelease(action: string, handler: GitHubWebhookHandler<GitHubReleaseEvent>): this;
	onRelease(
		actionOrHandler: string | GitHubWebhookHandler<GitHubReleaseEvent>,
		maybeHandler?: GitHubWebhookHandler<GitHubReleaseEvent>,
	): this {
		return this.registerKnown("release", actionOrHandler, maybeHandler);
	}

	/** Fallback for events without a matching specific handler. */
	onAny(handler: GitHubWebhookHandler): this {
		this.anyHandler = handler as StoredHandler;
		return this;
	}

	/** Handles handler failures. Returning normally acks the delivery; rethrow to make GitHub retry it. */
	onError(handler: GitHubWebhookErrorHandler): this {
		this.errorHandler = handler;
		return this;
	}

	async dispatch(request: GitHubWebhookRequest): Promise<void> {
		const payload = request.payload;
		const ctx: GitHubWebhookContext = {
			event: request.event,
			delivery: request.delivery,
			action: payload.action,
			repository: payload.repository,
			sender: payload.sender,
			installationId: payload.installation?.id,
		};

		try {
			const exact = payload.action
				? this.handlers.get(handlerKey(request.event, payload.action))
				: undefined;
			const wildcard = this.handlers.get(handlerKey(request.event, undefined));
			const handler = exact ?? wildcard;
			if (handler) {
				await handler(payload, ctx);
				return;
			}
			await this.anyHandler?.(payload, ctx);
		} catch (error) {
			if (!this.errorHandler) throw error;
			await this.errorHandler(error, request, ctx);
		}
	}

	private registerKnown<TPayload>(
		event: keyof GitHubWebhookEventMap,
		actionOrHandler: string | GitHubWebhookHandler<TPayload>,
		maybeHandler: GitHubWebhookHandler<TPayload> | undefined,
	): this {
		if (typeof actionOrHandler === "function") {
			return this.on(event, actionOrHandler as never);
		}
		return this.on(event, actionOrHandler, maybeHandler as never);
	}
}

export type GitHubWebhookEndpointResult = {
	/** `204` acked · `401` bad signature · `400` malformed delivery · `500` handler threw. */
	status: 204 | 400 | 401 | 500;
	body: "";
};

export type GitHubWebhookHttpRequest = {
	body: string | Uint8Array;
	signature?: string;
	event?: string;
	delivery?: string;
};

export type GitHubWebhookEndpointOptions = {
	/** Secret configured in GitHub's webhook settings. */
	secret: string;
	/** Schedules handler work after the 204 ack, for Cloudflare/Vercel `waitUntil`. */
	waitUntil?: (promise: Promise<unknown>) => void;
};

/**
 * Signature-verified GitHub webhook endpoint with chainable event helpers.
 *
 * ```ts
 * const github = createGitHubWebhooks({ secret })
 *   .onPush((push) => console.log(push.after))
 *   .onPullRequest("opened", ({ pull_request }) => console.log(pull_request.title));
 *
 * export const POST = github.fetch;
 * ```
 */
export class GitHubWebhookEndpoint extends GitHubWebhookRouter {
	readonly fetch = (request: Request): Promise<Response> => this.handleFetch(request);

	constructor(private readonly options: GitHubWebhookEndpointOptions) {
		super();
	}

	async handle(request: GitHubWebhookHttpRequest): Promise<GitHubWebhookEndpointResult> {
		let parsed: GitHubWebhookRequest;
		try {
			parsed = await verifyGitHubWebhookRequest({
				...request,
				secret: this.options.secret,
			});
		} catch (error) {
			return {
				status: error instanceof InvalidGitHubWebhookSignatureError ? 401 : 400,
				body: "",
			};
		}

		const dispatch = this.dispatch(parsed);
		if (this.options.waitUntil) {
			this.options.waitUntil(dispatch.catch(() => undefined));
			return { status: 204, body: "" };
		}

		try {
			await dispatch;
		} catch {
			return { status: 500, body: "" };
		}
		return { status: 204, body: "" };
	}

	async handleFetch(request: Request): Promise<Response> {
		const result = await this.handle({
			body: await request.text(),
			signature: request.headers.get("x-hub-signature-256") ?? undefined,
			event: request.headers.get("x-github-event") ?? undefined,
			delivery: request.headers.get("x-github-delivery") ?? undefined,
		});
		return new Response(null, { status: result.status });
	}
}

/** Creates the smallest useful webhook surface: chain handlers, then export `.fetch`. */
export function createGitHubWebhooks(options: GitHubWebhookEndpointOptions): GitHubWebhookEndpoint {
	return new GitHubWebhookEndpoint(options);
}

function handlerKey(event: string, action: string | undefined): string {
	return `${event}:${action ?? "*"}`;
}
