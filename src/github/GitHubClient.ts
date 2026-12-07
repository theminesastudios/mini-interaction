const DEFAULT_API_BASE_URL = "https://api.github.com";
const DEFAULT_GRAPHQL_URL = "https://api.github.com/graphql";
const API_VERSION = "2022-11-28";

export type RepositoryRef = string | { owner: string; repo: string };

export type GitHubClientOptions = {
	token?: string;
	apiBaseUrl?: string;
	graphqlUrl?: string;
	userAgent?: string;
	fetch?: typeof fetch;
};

export type GitHubRequestOptions = {
	method?: string;
	body?: unknown;
	headers?: HeadersInit;
	authenticated?: boolean;
};

export type GitHubUser = {
	id: number;
	login: string;
	name?: string | null;
	email?: string | null;
	avatar_url: string;
	html_url: string;
	type: string;
};

export type GitHubIssue = {
	id: number;
	number: number;
	title: string;
	body?: string | null;
	state: "open" | "closed";
	html_url: string;
	user?: GitHubUser;
	labels: Array<{ name: string; color: string; description?: string | null }>;
	assignees: GitHubUser[];
	pull_request?: unknown;
};

export type GitHubPullRequest = GitHubIssue & {
	head: { ref: string; sha: string };
	base: { ref: string; sha: string };
	merged: boolean;
	mergeable?: boolean | null;
	draft?: boolean;
};

export type GitHubComment = {
	id: number;
	body: string;
	user?: GitHubUser;
	html_url: string;
	created_at: string;
	updated_at: string;
};

export type GitHubWorkflow = {
	id: number;
	name: string;
	path: string;
	state: string;
	html_url: string;
};

export type GitHubWorkflowRun = {
	id: number;
	name?: string;
	head_branch: string;
	head_sha: string;
	status: string | null;
	conclusion: string | null;
	html_url: string;
	workflow_id: number;
	run_number: number;
};

export type GitHubWorkflowJob = {
	id: number;
	name: string;
	status: string;
	conclusion: string | null;
	html_url: string;
};

export type GitHubProjectV2 = {
	id: string;
	number: number;
	title: string;
	url: string;
	closed: boolean;
};

export type GitHubGraphQLError = {
	message: string;
	type?: string;
	path?: Array<string | number>;
};

export type CreateIssueOptions = {
	title: string;
	body?: string;
	labels?: string[];
	assignees?: string[];
	milestone?: number;
};

export type UpdateIssueOptions = Partial<CreateIssueOptions> & {
	state?: "open" | "closed";
	state_reason?: "completed" | "not_planned" | "reopened";
};

export type ListIssuesOptions = {
	state?: "open" | "closed" | "all";
	labels?: string[];
	assignee?: string;
	perPage?: number;
	page?: number;
};

export type CreatePullRequestOptions = {
	title: string;
	head: string;
	base: string;
	body?: string;
	draft?: boolean;
	maintainerCanModify?: boolean;
	issue?: number;
};

export type UpdatePullRequestOptions = Partial<Pick<CreatePullRequestOptions, "title" | "body" | "base">> & {
	state?: "open" | "closed";
};

export type MergePullRequestOptions = {
	commitTitle?: string;
	commitMessage?: string;
	sha?: string;
	mergeMethod?: "merge" | "squash" | "rebase";
};

export type ListPullRequestsOptions = {
	state?: "open" | "closed" | "all";
	head?: string;
	base?: string;
	perPage?: number;
	page?: number;
};

export type ListWorkflowRunsOptions = {
	workflowId?: number | string;
	branch?: string;
	event?: string;
	status?: string;
	perPage?: number;
	page?: number;
};

export type ListResponse<T> = {
	total_count: number;
	items?: T[];
	workflows?: T[];
	workflow_runs?: T[];
	jobs?: T[];
};

/** Fetch-only GitHub REST and GraphQL client for edge runtimes. */
export class GitHubClient {
	private readonly fetchImpl: typeof fetch;
	private readonly baseUrl: string;
	private readonly graphqlEndpoint: string;
	private readonly userAgent: string;

	constructor(private readonly options: GitHubClientOptions) {
		this.fetchImpl = options.fetch ?? fetch;
		this.baseUrl = trimTrailingSlash(options.apiBaseUrl ?? DEFAULT_API_BASE_URL);
		this.graphqlEndpoint = options.graphqlUrl ?? DEFAULT_GRAPHQL_URL;
		this.userAgent = options.userAgent ?? "mini-interactions";
	}

	async request<T>(path: string, options: GitHubRequestOptions = {}): Promise<T> {
		const method = options.method ?? (options.body === undefined ? "GET" : "POST");
		const headers = new Headers(options.headers);
		if (!headers.has("Accept")) headers.set("Accept", "application/vnd.github+json");
		if (!headers.has("X-GitHub-Api-Version")) headers.set("X-GitHub-Api-Version", API_VERSION);
		if (!headers.has("User-Agent")) headers.set("User-Agent", this.userAgent);
		if (options.authenticated !== false && this.options.token && !headers.has("Authorization")) {
			headers.set("Authorization", `Bearer ${this.options.token}`);
		}
		if (options.body !== undefined && !headers.has("Content-Type")) {
			headers.set("Content-Type", "application/json");
		}

		const response = await this.fetchImpl(`${this.baseUrl}${path}`, {
			method,
			headers,
			body: options.body === undefined ? undefined : JSON.stringify(options.body),
		});

		if (!response.ok) {
			throw new GitHubApiError(
				response.status,
				method,
				path,
				await response.text(),
			);
		}
		if (response.status === 204) return undefined as T;
		const text = await response.text();
		return (text ? JSON.parse(text) : undefined) as T;
	}

	async graphql<T>(query: string, variables: Record<string, unknown> = {}): Promise<T> {
		const response = await this.fetchImpl(this.graphqlEndpoint, {
			method: "POST",
			headers: {
				Accept: "application/vnd.github+json",
				"X-GitHub-Api-Version": API_VERSION,
				"User-Agent": this.userAgent,
				"Content-Type": "application/json",
				...(this.options.token ? { Authorization: `Bearer ${this.options.token}` } : {}),
			},
			body: JSON.stringify({ query, variables }),
		});
		const body = (await response.json()) as {
			data?: T;
			errors?: GitHubGraphQLError[];
		};
		if (!response.ok || body.errors?.length) {
			throw new GitHubGraphQLRequestError(response.status, body.errors ?? []);
		}
		return body.data as T;
	}

	getAuthenticatedUser(): Promise<GitHubUser> {
		return this.request<GitHubUser>("/user");
	}

	// Issues

	createIssue(repo: RepositoryRef, options: CreateIssueOptions): Promise<GitHubIssue> {
		return this.request<GitHubIssue>(`${repositoryPath(repo)}/issues`, { body: options });
	}

	getIssue(repo: RepositoryRef, issueNumber: number): Promise<GitHubIssue> {
		return this.request<GitHubIssue>(`${repositoryPath(repo)}/issues/${issueNumber}`);
	}

	updateIssue(repo: RepositoryRef, issueNumber: number, options: UpdateIssueOptions): Promise<GitHubIssue> {
		return this.request<GitHubIssue>(`${repositoryPath(repo)}/issues/${issueNumber}`, {
			method: "PATCH",
			body: options,
		});
	}

	async listIssues(repo: RepositoryRef, options: ListIssuesOptions = {}): Promise<GitHubIssue[]> {
		const issues = await this.request<GitHubIssue[]>(
			`${repositoryPath(repo)}/issues${queryString({
				state: options.state,
				labels: options.labels?.join(","),
				assignee: options.assignee,
				per_page: options.perPage,
				page: options.page,
			})}`,
		);
		// Repository issues include pull requests; keep the list type honest.
		return issues.filter((issue) => !issue.pull_request);
	}

	createIssueComment(repo: RepositoryRef, issueNumber: number, body: string): Promise<GitHubComment> {
		return this.request<GitHubComment>(`${repositoryPath(repo)}/issues/${issueNumber}/comments`, {
			body: { body },
		});
	}

	listIssueComments(repo: RepositoryRef, issueNumber: number): Promise<GitHubComment[]> {
		return this.request<GitHubComment[]>(`${repositoryPath(repo)}/issues/${issueNumber}/comments`);
	}

	// Pull requests

	createPullRequest(repo: RepositoryRef, options: CreatePullRequestOptions): Promise<GitHubPullRequest> {
		return this.request<GitHubPullRequest>(`${repositoryPath(repo)}/pulls`, {
			body: {
				title: options.title,
				head: options.head,
				base: options.base,
				body: options.body,
				draft: options.draft,
				maintainer_can_modify: options.maintainerCanModify,
				issue: options.issue,
			},
		});
	}

	getPullRequest(repo: RepositoryRef, pullNumber: number): Promise<GitHubPullRequest> {
		return this.request<GitHubPullRequest>(`${repositoryPath(repo)}/pulls/${pullNumber}`);
	}

	updatePullRequest(
		repo: RepositoryRef,
		pullNumber: number,
		options: UpdatePullRequestOptions,
	): Promise<GitHubPullRequest> {
		return this.request<GitHubPullRequest>(`${repositoryPath(repo)}/pulls/${pullNumber}`, {
			method: "PATCH",
			body: options,
		});
	}

	listPullRequests(repo: RepositoryRef, options: ListPullRequestsOptions = {}): Promise<GitHubPullRequest[]> {
		return this.request<GitHubPullRequest[]>(
			`${repositoryPath(repo)}/pulls${queryString({
				state: options.state,
				head: options.head,
				base: options.base,
				per_page: options.perPage,
				page: options.page,
			})}`,
		);
	}

	mergePullRequest(
		repo: RepositoryRef,
		pullNumber: number,
		options: MergePullRequestOptions = {},
	): Promise<{ merged: boolean; sha: string; message: string }> {
		return this.request(`${repositoryPath(repo)}/pulls/${pullNumber}/merge`, {
			method: "PUT",
			body: {
				commit_title: options.commitTitle,
				commit_message: options.commitMessage,
				sha: options.sha,
				merge_method: options.mergeMethod,
			},
		});
	}

	// Projects v2 (GraphQL)

	listUserProjects(login: string, first = 20): Promise<GitHubProjectV2[]> {
		return this.projectNodes("user", login, first);
	}

	listOrganizationProjects(login: string, first = 20): Promise<GitHubProjectV2[]> {
		return this.projectNodes("organization", login, first);
	}

	async createProjectV2(ownerId: string, title: string): Promise<GitHubProjectV2> {
		const result = await this.graphql<{
			createProjectV2: { projectV2: GitHubProjectV2 };
		}>(
			`mutation($ownerId: ID!, $title: String!) {
				createProjectV2(input: { ownerId: $ownerId, title: $title }) {
					projectV2 { id number title url closed }
				}
			}`,
			{ ownerId, title },
		);
		return result.createProjectV2.projectV2;
	}

	async updateProjectV2(
		projectId: string,
		options: { title?: string; shortDescription?: string; readme?: string; closed?: boolean },
	): Promise<GitHubProjectV2> {
		const result = await this.graphql<{
			updateProjectV2: { projectV2: GitHubProjectV2 };
		}>(
			`mutation($input: UpdateProjectV2Input!) {
				updateProjectV2(input: $input) {
					projectV2 { id number title url closed }
				}
			}`,
			{ input: { projectId, ...options } },
		);
		return result.updateProjectV2.projectV2;
	}

	/** Adds an issue or pull request GraphQL node id to a project. */
	async addProjectV2Item(projectId: string, contentId: string): Promise<string> {
		const result = await this.graphql<{
			addProjectV2ItemById: { item: { id: string } };
		}>(
			`mutation($projectId: ID!, $contentId: ID!) {
				addProjectV2ItemById(input: { projectId: $projectId, contentId: $contentId }) {
					item { id }
				}
			}`,
			{ projectId, contentId },
		);
		return result.addProjectV2ItemById.item.id;
	}

	/** Updates any single-select, text, number, date or iteration field value. */
	async updateProjectV2ItemFieldValue(
		projectId: string,
		itemId: string,
		fieldId: string,
		value: Record<string, unknown>,
	): Promise<string> {
		const result = await this.graphql<{
			updateProjectV2ItemFieldValue: { projectV2Item: { id: string } };
		}>(
			`mutation($input: UpdateProjectV2ItemFieldValueInput!) {
				updateProjectV2ItemFieldValue(input: $input) {
					projectV2Item { id }
				}
			}`,
			{ input: { projectId, itemId, fieldId, value } },
		);
		return result.updateProjectV2ItemFieldValue.projectV2Item.id;
	}

	private async projectNodes(kind: "user" | "organization", login: string, first: number): Promise<GitHubProjectV2[]> {
		const result = await this.graphql<Record<string, { projectsV2: { nodes: GitHubProjectV2[] } } | null>>(
			`query($login: String!, $first: Int!) {
				${kind}(login: $login) {
					projectsV2(first: $first) {
						nodes { id number title url closed }
					}
				}
			}`,
			{ login, first },
		);
		return result[kind]?.projectsV2.nodes ?? [];
	}

	// Actions / CI-CD

	async listWorkflows(repo: RepositoryRef): Promise<GitHubWorkflow[]> {
		const result = await this.request<{ total_count: number; workflows: GitHubWorkflow[] }>(
			`${repositoryPath(repo)}/actions/workflows`,
		);
		return result.workflows;
	}

	getWorkflow(repo: RepositoryRef, workflowId: number | string): Promise<GitHubWorkflow> {
		return this.request<GitHubWorkflow>(`${repositoryPath(repo)}/actions/workflows/${workflowId}`);
	}

	async dispatchWorkflow(
		repo: RepositoryRef,
		workflowId: number | string,
		ref: string,
		inputs: Record<string, string | number | boolean> = {},
	): Promise<void> {
		await this.request(`${repositoryPath(repo)}/actions/workflows/${workflowId}/dispatches`, {
			body: { ref, inputs },
		});
	}

	async listWorkflowRuns(
		repo: RepositoryRef,
		options: ListWorkflowRunsOptions = {},
	): Promise<GitHubWorkflowRun[]> {
		const base = options.workflowId
			? `${repositoryPath(repo)}/actions/workflows/${options.workflowId}/runs`
			: `${repositoryPath(repo)}/actions/runs`;
		const result = await this.request<{ total_count: number; workflow_runs: GitHubWorkflowRun[] }>(
			`${base}${queryString({
				branch: options.branch,
				event: options.event,
				status: options.status,
				per_page: options.perPage,
				page: options.page,
			})}`,
		);
		return result.workflow_runs;
	}

	getWorkflowRun(repo: RepositoryRef, runId: number): Promise<GitHubWorkflowRun> {
		return this.request<GitHubWorkflowRun>(`${repositoryPath(repo)}/actions/runs/${runId}`);
	}

	async rerunWorkflowRun(repo: RepositoryRef, runId: number): Promise<void> {
		await this.request(`${repositoryPath(repo)}/actions/runs/${runId}/rerun`, { body: {} });
	}

	async cancelWorkflowRun(repo: RepositoryRef, runId: number): Promise<void> {
		await this.request(`${repositoryPath(repo)}/actions/runs/${runId}/cancel`, { body: {} });
	}

	async listWorkflowJobs(repo: RepositoryRef, runId: number): Promise<GitHubWorkflowJob[]> {
		const result = await this.request<{ total_count: number; jobs: GitHubWorkflowJob[] }>(
			`${repositoryPath(repo)}/actions/runs/${runId}/jobs`,
		);
		return result.jobs;
	}
}

export class GitHubApiError extends Error {
	constructor(
		readonly status: number,
		readonly method: string,
		readonly path: string,
		readonly body: string,
	) {
		super(`[GitHubClient] ${method} ${path} failed: ${status}${body ? ` ${body}` : ""}`);
		this.name = "GitHubApiError";
	}
}

export class GitHubGraphQLRequestError extends Error {
	constructor(
		readonly status: number,
		readonly errors: GitHubGraphQLError[],
	) {
		super(`[GitHubClient] GraphQL request failed: ${status}${errors[0] ? ` ${errors[0].message}` : ""}`);
		this.name = "GitHubGraphQLRequestError";
	}
}

function repositoryPath(repo: RepositoryRef): string {
	const { owner, name } =
		typeof repo === "string"
			? parseRepository(repo)
			: { owner: repo.owner, name: repo.repo };
	return `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(name)}`;
}

function parseRepository(repo: string): { owner: string; name: string } {
	const [owner, name, extra] = repo.split("/");
	if (!owner || !name || extra !== undefined) {
		throw new TypeError(`[GitHubClient] repository must use owner/repo form; got ${repo}`);
	}
	return { owner, name };
}

function queryString(values: Record<string, string | number | undefined>): string {
	const params = new URLSearchParams();
	for (const [key, value] of Object.entries(values)) {
		if (value !== undefined && value !== "") params.set(key, String(value));
	}
	const query = params.toString();
	return query ? `?${query}` : "";
}

function trimTrailingSlash(value: string): string {
	return value.endsWith("/") ? value.slice(0, -1) : value;
}
