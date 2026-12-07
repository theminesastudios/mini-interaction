import assert from "node:assert/strict";
import { test } from "node:test";

import {
	GITHUB_AUTHORIZE_URL,
	GitHubClient,
	GitHubOAuthBuilder,
	GitHubOAuthScope,
	type CreateIssueOptions,
	type CreatePullRequestOptions,
} from "./index.js";

test("the package barrel re-exports the GitHub surface", () => {
	assert.equal(typeof GitHubClient, "function");
	assert.equal(typeof GitHubOAuthBuilder, "function");
	assert.equal(GitHubOAuthScope.Repo, "repo");
	assert.equal(GitHubOAuthScope.Workflow, "workflow");
	assert.equal(GITHUB_AUTHORIZE_URL, "https://github.com/login/oauth/authorize");

	const issue: CreateIssueOptions = { title: "Bug", labels: ["bug"] };
	const pullRequest: CreatePullRequestOptions = {
		title: "Fix",
		head: "fix",
		base: "main",
	};

	assert.equal(issue.title, "Bug");
	assert.equal(pullRequest.base, "main");
});
