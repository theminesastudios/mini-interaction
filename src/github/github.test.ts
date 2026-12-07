import assert from "node:assert/strict";
import { test } from "node:test";

import {
	GitHubClient,
	GitHubApiError,
	GitHubGraphQLRequestError,
} from "./GitHubClient.js";
import {
	GITHUB_AUTHORIZE_URL,
	GitHubOAuthBuilder,
	GitHubOAuthScope,
} from "./GitHubOAuth.js";

type Captured = {
	url: string;
	method: string;
	body: unknown;
	authorization?: string;
};

function clientWithFetch(responseBody: unknown = {}, status = 200) {
	const calls: Captured[] = [];
	const fetchImpl = (async (url: string | URL | Request, init?: RequestInit) => {
		const headers = new Headers(init?.headers);
		calls.push({
			url: String(url),
			method: init?.method ?? "GET",
			body: typeof init?.body === "string" ? JSON.parse(init.body) : undefined,
			authorization: headers.get("authorization") ?? undefined,
		});
		const body = status === 204 ? null : JSON.stringify(responseBody);
		return new Response(body, { status });
	}) as typeof fetch;

	return {
		calls,
		client: new GitHubClient({ token: "token", fetch: fetchImpl }),
	};
}

test("GitHubOAuthBuilder builds authorization URLs and exchanges codes", async () => {
	const tokenCalls: Captured[] = [];
	const fetchImpl = (async (url: string | URL | Request, init?: RequestInit) => {
		tokenCalls.push({
			url: String(url),
			method: init?.method ?? "GET",
			body:
				init?.body instanceof URLSearchParams
					? Object.fromEntries(init.body.entries())
					: undefined,
		});
		return new Response(JSON.stringify({ access_token: "access", token_type: "bearer", scope: "repo workflow" }), { status: 200 });
	}) as typeof fetch;

	const oauth = new GitHubOAuthBuilder({
		clientId: "client-id",
		clientSecret: "client-secret",
		redirectUri: "https://example.com/callback",
		scopes: [GitHubOAuthScope.Repo],
		fetch: fetchImpl,
	}).addScopes(GitHubOAuthScope.Workflow);

	const authorization = oauth.build();
	const url = new URL(authorization.url);
	assert.equal(url.origin + url.pathname, GITHUB_AUTHORIZE_URL);
	assert.equal(url.searchParams.get("client_id"), "client-id");
	assert.equal(url.searchParams.get("redirect_uri"), "https://example.com/callback");
	assert.equal(url.searchParams.get("scope"), "repo workflow");
	assert.equal(url.searchParams.get("state"), authorization.state);

	const tokens = await oauth.exchangeCode("code-1");
	assert.equal(tokens.access_token, "access");
	assert.equal(tokenCalls[0].url, "https://github.com/login/oauth/access_token");
	assert.deepEqual(tokenCalls[0].body, {
		client_id: "client-id",
		client_secret: "client-secret",
		grant_type: "authorization_code",
		code: "code-1",
		redirect_uri: "https://example.com/callback",
	});
});

test("GitHubClient creates and updates issues with authentication", async () => {
	const { client, calls } = clientWithFetch({ number: 12, pull_request: undefined });

	const issue = await client.createIssue("theminesastudios/mini-interactions", {
		title: "Bug report",
		body: "Something broke",
		labels: ["bug"],
		assignees: ["Neodevils"],
	});
	await client.updateIssue({ owner: "theminesastudios", repo: "mini-interactions" }, issue.number, {
		state: "closed",
		state_reason: "completed",
	});

	assert.equal(calls[0].url, "https://api.github.com/repos/theminesastudios/mini-interactions/issues");
	assert.equal(calls[0].method, "POST");
	assert.equal(calls[0].authorization, "Bearer token");
	assert.deepEqual(calls[0].body, {
		title: "Bug report",
		body: "Something broke",
		labels: ["bug"],
		assignees: ["Neodevils"],
	});
	assert.equal(calls[1].url, "https://api.github.com/repos/theminesastudios/mini-interactions/issues/12");
	assert.equal(calls[1].method, "PATCH");
	assert.deepEqual(calls[1].body, { state: "closed", state_reason: "completed" });
});

test("listIssues filters embedded pull requests and serializes filters", async () => {
	const { client, calls } = clientWithFetch([
		{ number: 1 },
		{ number: 2, pull_request: {} },
	]);

	const issues = await client.listIssues("o/r", {
		state: "all",
		labels: ["bug", "help wanted"],
		perPage: 50,
	});

	assert.deepEqual(issues.map((issue) => issue.number), [1]);
	const query = new URL(calls[0].url).searchParams;
	assert.equal(query.get("state"), "all");
	assert.equal(query.get("labels"), "bug,help wanted");
	assert.equal(query.get("per_page"), "50");
});

test("pull request helpers use the pulls endpoints and API field names", async () => {
	const { client, calls } = clientWithFetch({}, 201);

	await client.createPullRequest("o/r", {
		title: "Feature",
		head: "feature",
		base: "main",
		body: "Description",
		draft: true,
		maintainerCanModify: false,
	});
	await client.mergePullRequest("o/r", 5, { mergeMethod: "squash", sha: "abc" });

	assert.equal(calls[0].url, "https://api.github.com/repos/o/r/pulls");
	assert.deepEqual(calls[0].body, {
		title: "Feature",
		head: "feature",
		base: "main",
		body: "Description",
		draft: true,
		maintainer_can_modify: false,
	});
	assert.equal(calls[1].url, "https://api.github.com/repos/o/r/pulls/5/merge");
	assert.equal(calls[1].method, "PUT");
	assert.deepEqual(calls[1].body, {
		sha: "abc",
		merge_method: "squash",
	});
});

test("workflow helpers cover dispatch, listing, reruns, cancellation and jobs", async () => {
	const calls: Captured[] = [];
	const fetchImpl = (async (url: string | URL | Request, init?: RequestInit) => {
		calls.push({
			url: String(url),
			method: init?.method ?? "GET",
			body: typeof init?.body === "string" ? JSON.parse(init.body) : undefined,
		});
		const path = String(url);
		if (path.endsWith("/runs") || path.includes("/runs?")) {
			return new Response(JSON.stringify({ total_count: 0, workflow_runs: [] }), { status: 200 });
		}
		if (path.endsWith("/jobs")) {
			return new Response(JSON.stringify({ total_count: 0, jobs: [] }), { status: 200 });
		}
		return new Response(null, { status: 204 });
	}) as typeof fetch;
	const client = new GitHubClient({ token: "token", fetch: fetchImpl });

	await client.dispatchWorkflow("o/r", "ci.yml", "main", { environment: "staging" });
	await client.listWorkflowRuns("o/r", { workflowId: "ci.yml", branch: "main", status: "failure" });
	await client.rerunWorkflowRun("o/r", 42);
	await client.cancelWorkflowRun("o/r", 42);
	await client.listWorkflowJobs("o/r", 42);

	assert.equal(calls[0].url, "https://api.github.com/repos/o/r/actions/workflows/ci.yml/dispatches");
	assert.deepEqual(calls[0].body, { ref: "main", inputs: { environment: "staging" } });
	assert.equal(calls[1].url, "https://api.github.com/repos/o/r/actions/workflows/ci.yml/runs?branch=main&status=failure");
	assert.equal(calls[2].url, "https://api.github.com/repos/o/r/actions/runs/42/rerun");
	assert.equal(calls[3].url, "https://api.github.com/repos/o/r/actions/runs/42/cancel");
	assert.equal(calls[4].url, "https://api.github.com/repos/o/r/actions/runs/42/jobs");
});

test("Projects v2 helpers use GraphQL mutations", async () => {
	const { client, calls } = clientWithFetch({
		data: {
			createProjectV2: {
				projectV2: { id: "project-id", number: 3, title: "Roadmap", url: "https://github.com/projects/3", closed: false },
			},
		},
	});

	const project = await client.createProjectV2("owner-id", "Roadmap");
	assert.equal(project.id, "project-id");
	assert.equal(calls[0].url, "https://api.github.com/graphql");

	const body = calls[0].body as { query: string; variables: Record<string, unknown> };
	assert.match(body.query, /createProjectV2/);
	assert.deepEqual(body.variables, { ownerId: "owner-id", title: "Roadmap" });
});

test("REST and GraphQL failures expose typed errors", async () => {
	const { client } = clientWithFetch({ message: "bad credentials" }, 401);
	await assert.rejects(
		() => client.getAuthenticatedUser(),
		(error: unknown) => error instanceof GitHubApiError && error.status === 401,
	);

	const graphql = clientWithFetch({ errors: [{ message: "Field missing" }] });
	await assert.rejects(
		() => graphql.client.graphql("query { viewer { login } }"),
		(error: unknown) => error instanceof GitHubGraphQLRequestError && error.errors[0]?.message === "Field missing",
	);
});

test("invalid repository names are rejected before a request", () => {
	const { client } = clientWithFetch();
	assert.throws(() => client.getIssue("missing-owner", 1), TypeError);
});
