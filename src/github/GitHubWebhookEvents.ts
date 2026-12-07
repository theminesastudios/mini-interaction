import type {
	GitHubIssue,
	GitHubMilestone,
	GitHubPullRequest,
	GitHubUser,
	GitHubWorkflowRun,
} from "./GitHubClient.js";

export type GitHubWebhookRepository = {
	id: number;
	node_id: string;
	name: string;
	full_name: string;
	html_url: string;
	private: boolean;
	default_branch?: string;
};

export type GitHubWebhookSender = Pick<GitHubUser, "id" | "login" | "avatar_url" | "html_url" | "type">;

export type GitHubWebhookPayload = {
	action?: string;
	repository?: GitHubWebhookRepository;
	sender?: GitHubWebhookSender;
	installation?: { id: number; node_id?: string };
	[key: string]: unknown;
};

export type GitHubPushCommit = {
	id: string;
	message: string;
	timestamp: string;
	url: string;
	author: { name: string; email: string; username?: string };
	added: string[];
	removed: string[];
	modified: string[];
};

export type GitHubPushEvent = GitHubWebhookPayload & {
	ref: string;
	before: string;
	after: string;
	created: boolean;
	deleted: boolean;
	forced: boolean;
	commits: GitHubPushCommit[];
	head_commit: GitHubPushCommit | null;
	pusher?: { name: string; email?: string | null; username?: string };
};

export type GitHubPullRequestEvent = GitHubWebhookPayload & {
	action: string;
	number: number;
	pull_request: GitHubPullRequest;
};

export type GitHubIssuesEvent = GitHubWebhookPayload & {
	action: string;
	issue: GitHubIssue;
};

export type GitHubIssueCommentEvent = GitHubWebhookPayload & {
	action: string;
	issue: GitHubIssue;
	comment: {
		id: number;
		body: string;
		html_url: string;
		user?: GitHubWebhookSender;
	};
};

export type GitHubWorkflowRunEvent = GitHubWebhookPayload & {
	action: string;
	workflow_run: GitHubWorkflowRun & {
		event?: string;
		run_started_at?: string;
		created_at?: string;
		updated_at?: string;
	};
	workflow?: { id: number; name: string; path: string };
};

export type GitHubWorkflowJobEvent = GitHubWebhookPayload & {
	action: string;
	workflow_job: {
		id: number;
		run_id: number;
		name: string;
		status: string;
		conclusion: string | null;
		html_url: string;
		labels?: string[];
	};
};

export type GitHubCheckRunEvent = GitHubWebhookPayload & {
	action: string;
	check_run: {
		id: number;
		name: string;
		status: string;
		conclusion: string | null;
		html_url: string;
		head_sha: string;
	};
};

export type GitHubCheckSuiteEvent = GitHubWebhookPayload & {
	action: string;
	check_suite: {
		id: number;
		status: string | null;
		conclusion: string | null;
		head_branch: string | null;
		head_sha: string;
	};
};

export type GitHubMilestoneEvent = GitHubWebhookPayload & {
	action: string;
	milestone: GitHubMilestone;
};

export type GitHubReleaseEvent = GitHubWebhookPayload & {
	action: string;
	release: {
		id: number;
		tag_name: string;
		name: string | null;
		body?: string | null;
		html_url: string;
		draft: boolean;
		prerelease: boolean;
	};
};

export type GitHubWebhookEventMap = {
	push: GitHubPushEvent;
	pull_request: GitHubPullRequestEvent;
	issues: GitHubIssuesEvent;
	issue_comment: GitHubIssueCommentEvent;
	milestone: GitHubMilestoneEvent;
	workflow_run: GitHubWorkflowRunEvent;
	workflow_job: GitHubWorkflowJobEvent;
	check_run: GitHubCheckRunEvent;
	check_suite: GitHubCheckSuiteEvent;
	release: GitHubReleaseEvent;
};

export type GitHubWebhookEventName = keyof GitHubWebhookEventMap;

export type GitHubWebhookRequest<TPayload = GitHubWebhookPayload> = {
	/** The `X-GitHub-Event` header value, such as `push` or `pull_request`. */
	event: string;
	/** The globally unique `X-GitHub-Delivery` id; use it to make handlers idempotent. */
	delivery: string;
	payload: TPayload;
};
