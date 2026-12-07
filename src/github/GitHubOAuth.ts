export const GITHUB_AUTHORIZE_URL = "https://github.com/login/oauth/authorize";
export const GITHUB_TOKEN_URL = "https://github.com/login/oauth/access_token";

/** Common GitHub OAuth scopes. GitHub also accepts scopes not listed here. */
export const GitHubOAuthScope = {
	ReadUser: "read:user",
	UserEmail: "user:email",
	PublicRepo: "public_repo",
	Repo: "repo",
	Workflow: "workflow",
	WritePackages: "write:packages",
	ReadOrg: "read:org",
	ReadRepoHook: "read:repo_hook",
	WriteRepoHook: "write:repo_hook",
	AdminRepoHook: "admin:repo_hook",
	Project: "project",
} as const;

export type GitHubOAuthBuilderOptions = {
	clientId: string;
	clientSecret?: string;
	redirectUri?: string;
	scopes?: Iterable<string>;
	fetch?: typeof fetch;
};

export type GitHubOAuthAuthorizationUrl = {
	url: string;
	state: string;
	scopes: string[];
};

export type GitHubOAuthTokenResponse = {
	access_token: string;
	token_type: string;
	scope: string;
	refresh_token?: string;
	expires_in?: number;
	refresh_token_expires_in?: number;
};

/** Fluent builder for GitHub OAuth web application flow. */
export class GitHubOAuthBuilder {
	private scopes: string[];
	private state: string | undefined;
	private allowSignup: boolean | undefined;
	private login: string | undefined;
	private readonly fetchImpl: typeof fetch;

	constructor(private readonly options: GitHubOAuthBuilderOptions) {
		if (!options.clientId) throw new TypeError("[GitHubOAuthBuilder] clientId is required.");
		this.scopes = normalizeScopes(options.scopes ?? []);
		this.fetchImpl = options.fetch ?? fetch;
	}

	setScopes(scopes: Iterable<string>): this {
		this.scopes = normalizeScopes(scopes);
		return this;
	}

	addScopes(...scopes: string[]): this {
		return this.setScopes([...this.scopes, ...scopes]);
	}

	getScopes(): string[] {
		return [...this.scopes];
	}

	setState(state: string | null | undefined): this {
		this.state = state ?? undefined;
		return this;
	}

	setAllowSignup(allowSignup: boolean): this {
		this.allowSignup = allowSignup;
		return this;
	}

	/** Prefills the GitHub login field with a username or email address. */
	setLogin(login: string | null | undefined): this {
		this.login = login ?? undefined;
		return this;
	}

	build(): GitHubOAuthAuthorizationUrl {
		const state = this.state ?? crypto.randomUUID();
		this.state = state;

		const url = new URL(GITHUB_AUTHORIZE_URL);
		url.searchParams.set("client_id", this.options.clientId);
		if (this.options.redirectUri) url.searchParams.set("redirect_uri", this.options.redirectUri);
		if (this.scopes.length > 0) url.searchParams.set("scope", this.scopes.join(" "));
		if (this.allowSignup !== undefined) url.searchParams.set("allow_signup", String(this.allowSignup));
		if (this.login) url.searchParams.set("login", this.login);
		url.searchParams.set("state", state);

		return { url: url.toString(), state, scopes: [...this.scopes] };
	}

	toURL(): string {
		return this.build().url;
	}

	async exchangeCode(code: string): Promise<GitHubOAuthTokenResponse> {
		return this.tokenRequest({
			grant_type: "authorization_code",
			code,
			...(this.options.redirectUri ? { redirect_uri: this.options.redirectUri } : {}),
		});
	}

	/** Refreshes an expiring user token when the OAuth app has token expiration enabled. */
	async refresh(refreshToken: string): Promise<GitHubOAuthTokenResponse> {
		return this.tokenRequest({ grant_type: "refresh_token", refresh_token: refreshToken });
	}

	private async tokenRequest(fields: Record<string, string>): Promise<GitHubOAuthTokenResponse> {
		if (!this.options.clientSecret) {
			throw new GitHubOAuthBuilderError(
				"This flow needs clientSecret to exchange or refresh a token.",
				"missing_client_secret",
			);
		}

		const response = await this.fetchImpl(GITHUB_TOKEN_URL, {
			method: "POST",
			headers: {
				Accept: "application/json",
				"Content-Type": "application/x-www-form-urlencoded",
			},
			body: new URLSearchParams({
				client_id: this.options.clientId,
				client_secret: this.options.clientSecret,
				...fields,
			}),
		});
		const body = (await response.json()) as GitHubOAuthTokenResponse & {
			error?: string;
			error_description?: string;
		};
		if (!response.ok || body.error) {
			throw new GitHubOAuthRequestError(response.status, body.error, body.error_description);
		}
		return body;
	}
}

export type GitHubOAuthBuilderErrorCode = "missing_client_secret";

export class GitHubOAuthBuilderError extends Error {
	constructor(
		message: string,
		readonly code: GitHubOAuthBuilderErrorCode,
	) {
		super(`[GitHubOAuthBuilder] ${message}`);
		this.name = "GitHubOAuthBuilderError";
	}
}

export class GitHubOAuthRequestError extends Error {
	constructor(
		readonly status: number,
		readonly error: string | undefined,
		readonly errorDescription: string | undefined,
	) {
		super(`[GitHubOAuth] token request failed: ${status}${error ? ` ${error}` : ""}${errorDescription ? ` — ${errorDescription}` : ""}`);
		this.name = "GitHubOAuthRequestError";
	}
}

function normalizeScopes(scopes: Iterable<string>): string[] {
	return [...new Set([...scopes].map((scope) => scope.trim()).filter(Boolean))];
}
