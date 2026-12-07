import assert from "node:assert/strict";
import { test } from "node:test";

import {
	createGitHubWebhooks,
	GITHUB_AUTHORIZE_URL,
	GitHubClient,
	GitHubOAuthBuilder,
	GitHubOAuthScope,
	GitHubWebhookEndpoint,
	GitHubWebhookRouter,
	type CreateIssueOptions,
	type CreatePullRequestOptions,
	type GitHubPushEvent,
} from "./index.js";

test("the package barrel re-exports the GitHub surface", () => {
	assert.equal(typeof GitHubClient, "function");
	assert.equal(typeof GitHubOAuthBuilder, "function");
	assert.equal(typeof GitHubWebhookRouter, "function");
	assert.equal(typeof GitHubWebhookEndpoint, "function");
	assert.equal(typeof createGitHubWebhooks, "function");
	assert.equal(GitHubOAuthScope.Repo, "repo");
	assert.equal(GitHubOAuthScope.Workflow, "workflow");
	assert.equal(GitHubOAuthScope.AdminRepoHook, "admin:repo_hook");
	assert.equal(GITHUB_AUTHORIZE_URL, "https://github.com/login/oauth/authorize");

	const issue: CreateIssueOptions = { title: "Bug", labels: ["bug"] };
	const pullRequest: CreatePullRequestOptions = {
		title: "Fix",
		head: "fix",
		base: "main",
	};
	const push = { ref: "refs/heads/main", after: "sha" } as GitHubPushEvent;

	assert.equal(issue.title, "Bug");
	assert.equal(pullRequest.base, "main");
	assert.equal(push.after, "sha");
});
