# mini-interactions

**Edge-first, type-safe Discord interactions for modern TypeScript bots.**

`mini-interactions` is one install with focused subpath modules: bot creation, signature verification, command routing, components, modals, autocomplete, builders, and Discord REST helpers stay in the edge-safe core, while optional features load only when imported.

| Import path | Use it for |
|---|---|
| `mini-interactions` | Discord interactions, bot runtime, builders, REST, lobbies, identity profiles |
| `mini-interactions/database` | Optional MongoDB-backed document storage |
| `mini-interactions/oauth2` | Discord OAuth2 URLs, token exchange, refresh, revocation, typed scopes |
| `mini-interactions/github` | GitHub OAuth, repository automation, webhook events, Projects v2, and Actions/CI-CD helpers |
| `mini-interactions/devin` | Devin cloud session bridging, Discord progress messages, replies, buttons, and decision menus |
| `mini-interactions/links` | Shared-storage, consent-gated read access between cooperating apps |
| `mini-interactions/webhooks` | Signature-verified Discord webhook event endpoints |
| `mini-interactions/node` | Legacy Node/Vercel filesystem adapter (`MiniInteraction`) |

## Documentation and visual builder

The interactive documentation and visual interaction builder live in [`website/`](website/) and are deployed at [mini-interactions.theminesa.studio](https://mini-interactions.theminesa.studio). Pull requests that change the website receive Cloudflare Workers preview deployments through GitHub Actions.

## Install

```bash
bun add mini-interactions
# npm install mini-interactions also works; the runtime only needs Node 20+ or Bun 1.2+
```

Optional integration dependencies are installed only when their module is used:

```bash
bun add mongodb            # only for mini-interactions/database
bun add @vercel/functions  # only for the legacy mini-interactions/node adapter
```

## A production-shaped bot in one file

```ts
import { CommandBuilder, createBot } from "mini-interactions";

const bot = createBot({
  publicKey: process.env.DISCORD_PUBLIC_KEY!,
  applicationId: process.env.DISCORD_APPLICATION_ID!,
  token: process.env.DISCORD_BOT_TOKEN!,
  // Use a guild in development for instant command propagation.
  guildId: process.env.DISCORD_GUILD_ID,
});

bot.command(
  new CommandBuilder()
    .setName("ping")
    .setDescription("Check whether the bot is alive"),
  (interaction) => interaction.reply({ content: "Pong!" }),
);

bot.component("ping:again", (interaction) =>
  interaction.reply({ content: "Still pong!", ephemeral: true }),
);

// Next.js / Vercel route handlers:
export const POST = bot.fetch;
```

Register builder-defined commands once during deployment — not on every request:

```ts
// scripts/sync-commands.ts
import { bot } from "../src/bot.js";

await bot.syncCommands();
```

`syncCommands()` uses Discord's bulk overwrite endpoint for the configured global or guild scope. Guild registration is recommended while developing because global commands can take time to propagate.

## Modular file-based bots

For larger bots, keep one command/component/modal per file and generate static imports instead of using filesystem discovery at runtime:

```text
src/
  commands/ping.ts
  components/ping_again.ts
  modals/feedback.ts
  mini-interactions.generated.ts
```

```bash
bunx mini-interactions generate
```

```ts
// src/commands/ping.ts
import { CommandBuilder, command } from "mini-interactions";

export const ping = command(
  new CommandBuilder().setName("ping").setDescription("Ping"),
  (interaction) => interaction.reply({ content: "Pong!" }),
);
```

```ts
// src/components/ping_again.ts
import { component } from "mini-interactions";

export const pingAgain = component("ping_again", (interaction) =>
  interaction.reply({ content: "Pong again!" }),
);
```

```ts
// src/modals/feedback.ts
import { modal } from "mini-interactions";

export const feedback = modal("feedback", (interaction) =>
  interaction.reply({ content: "Thanks!" }),
);
```

Register the generated manifest once where the bot is created:

```ts
import { createBot } from "mini-interactions";
import { registerMiniInteractions } from "./mini-interactions.generated.js";

const bot = createBot();
registerMiniInteractions(bot);

export const POST = bot.fetch;
```

Use the same manifest in a deployment script before calling `bot.syncCommands()`. The generator scans `src/commands`, `src/components`, and `src/modals` by default; pass `--commands`, `--components`, `--modals`, or `--out` to customize paths. Generated imports are static, so edge/serverless bundlers can trace every handler without filesystem access. `command`, `component`, and `modal` are the shortest typed module factories; context-menu commands use `userCommand`, `messageCommand`, or `entryPointCommand`. The object-shaped `define*` helpers remain available for existing code.

## Cloudflare Workers

The core runtime is edge-safe. Credentials can come from the Worker environment at request time:

```ts
import { CommandBuilder, createBot } from "mini-interactions";

const bot = createBot();

bot.command(
  new CommandBuilder().setName("ping").setDescription("Ping"),
  (interaction) => interaction.reply({ content: "Pong!" }),
);

export default {
  fetch(request: Request, env: Record<string, string>) {
    return bot.fetch(request, env);
  },
};
```

Set `DISCORD_PUBLIC_KEY`, `DISCORD_APPLICATION_ID`, and `DISCORD_BOT_TOKEN` as Worker secrets/variables.

## Commands, components, modals, autocomplete

The simple methods delegate to the typed router:

```ts
bot.command("echo", (interaction) => {
  const text = interaction.options.getString("text", true);
  return interaction.reply({ content: text });
});

bot.userCommand("Inspect User", (interaction) =>
  interaction.reply({ content: `User: ${interaction.targetUser?.username ?? interaction.data.target_id}` }),
);

bot.modal("feedback", (interaction) => {
  const feedback = interaction.getTextFieldValue("feedback_text");
  return interaction.reply({ content: `Thanks: ${feedback}`, ephemeral: true });
});

bot.autocomplete("search", async (autocomplete) => {
  const focused = autocomplete.getFocusedOption();
  return autocomplete.respond([
    { name: `Result for ${focused?.value ?? ""}`, value: "result" },
  ]);
});
```

Handlers receive typed interaction wrappers with `reply`, `deferReply`, `editReply`, `followUp`, and `showModal` helpers. Slow operations should call `deferReply()` explicitly; Discord requires the initial interaction response within three seconds.

## Components and message builders

```ts
import { ActionRowBuilder, ButtonBuilder, ButtonStyle } from "mini-interactions";

const row = new ActionRowBuilder().addComponents(
  new ButtonBuilder()
    .setCustomId("ping:again")
    .setLabel("Again")
    .setStyle(ButtonStyle.Primary),
);

bot.command("ping", (interaction) =>
  interaction.reply({ content: "Pong!", components: [row] }),
);
```

Builders validate Discord constraints while typing payloads precisely. Components V2 payloads cannot be mixed with legacy `content`, `embeds`, or sticker IDs; the package rejects those combinations before Discord does.

## Database module

```bash
bun add mongodb
```

```ts
import { MiniDatabase, MiniDataBuilder } from "mini-interactions/database";

const userSchema = new MiniDataBuilder()
  .addField("userId", "string", { required: true })
  .addField("coins", "number", { default: 0 });

const db = MiniDatabase.fromEnv(userSchema);

await db.set("user-1", { userId: "user-1", coins: 10 });
const user = await db.get("user-1");
```

The database module has an optional `mongodb` peer dependency. The core interaction runtime never imports MongoDB.

## Links module

`mini-interactions/links` provides the shared-storage core for linking cooperating apps. The owner app publishes user-scoped records, the consumer app requests access, and the owner records the user's decision. Approved consumers get read-only access to the requested namespace:

```ts
import { MiniDatabase } from "mini-interactions/database";
import { MiniLinkPool } from "mini-interactions/links";

// Both apps must use the same persistent storage in their own deployments.
const storage = MiniDatabase.fromEnv();
const economy = new MiniLinkPool({ appId: "economy", storage });
const kaeru = new MiniLinkPool({ appId: "kaeru", storage });

await economy.publish({
  userId: "discord-user-id",
  namespace: "wallet",
  data: { coins: 120 },
});

await kaeru.requestAccess({
  ownerAppId: "economy",
  userId: "discord-user-id",
  namespace: "wallet",
});

// The economy app owns the approval UI. Call this only after the user approves:
await economy.approveAccess({
  consumerAppId: "kaeru",
  userId: "discord-user-id",
  namespace: "wallet",
});

const wallet = await kaeru.read<{ coins: number }>({
  ownerAppId: "economy",
  userId: "discord-user-id",
  namespace: "wallet",
});
```

Use separate namespaces such as `wallet:balance` and `wallet:inventory` when a user should share only part of an app's data. Grants can be declined or revoked with `declineAccess` and `revokeAccess`. `MiniLinkMemoryStorage` is available for tests and local development; production links need shared persistent storage.

The core stores exact owner/consumer/user/namespace grants; it does not yet provide request discovery, notifications, or cross-backend HTTP transport. The owner app must be told which tuple to inspect (for example through its own `/link` command) until the transport layer is added.

This module is a cooperative authorization layer, not a cryptographic boundary: every app with direct write access to the shared storage can bypass it. For independent backends or mutually distrustful app operators, put the owner app's data behind a service-to-service API and use this same grant model as the state machine.

## OAuth2 module

OAuth2 is included in the same package and loaded through its subpath:

```ts
import {
  OAuth2Builder,
  OAuth2ScopePresets,
} from "mini-interactions/oauth2";

const oauth = new OAuth2Builder({
  clientId: process.env.DISCORD_CLIENT_ID!,
  clientSecret: process.env.DISCORD_CLIENT_SECRET!,
  redirectUri: "https://example.com/discord/callback",
}).addScopes(...OAuth2ScopePresets.SignIn);

const { url, state } = oauth.build();
// Redirect the user to `url` and persist `state` for CSRF validation.

const tokens = await oauth.exchangeCode(code);
const authorization = await oauth.getAuthorizationInfo(tokens.access_token);
```

The scope registry is typed and documented. Invalid combinations are rejected locally with machine-readable errors instead of failing after a user-facing redirect.

## GitHub module

GitHub OAuth and repository automation are included through the `github` subpath. The client is Fetch-only, so it works in Node, Bun, Vercel functions, and Cloudflare Workers:

```ts
import {
  GitHubClient,
  GitHubOAuthBuilder,
  GitHubOAuthScope,
} from "mini-interactions/github";

const oauth = new GitHubOAuthBuilder({
  clientId: process.env.GITHUB_CLIENT_ID!,
  clientSecret: process.env.GITHUB_CLIENT_SECRET!,
  redirectUri: "https://example.com/github/callback",
  scopes: [
    GitHubOAuthScope.Repo,
    GitHubOAuthScope.Workflow,
    GitHubOAuthScope.Project,
    GitHubOAuthScope.AdminRepoHook,
  ],
});

const { url, state } = oauth.build();
// Redirect the user to `url`; verify `state` in the callback before exchanging.
const tokens = await oauth.exchangeCode(code);

const github = new GitHubClient({ token: tokens.access_token });
const issue = await github.createIssue("owner/repo", {
  title: "Bug report",
  body: "Reported from the app",
  labels: ["bug"],
});

await github.createPullRequest("owner/repo", {
  title: "Fix bug",
  head: "fix/bug",
  base: "main",
  body: `Closes #${issue.number}`,
});

await github.dispatchWorkflow("owner/repo", "ci.yml", "main", {
  environment: "staging",
});
```

Issues and pull requests cover create/read/update/list/comment/merge operations. Milestones have full create/read/update/delete/list helpers, and issue listing can filter by milestone. Projects use GitHub Projects v2 GraphQL mutations, including project creation, updates, item insertion, and field-value updates. CI/CD helpers list workflows and runs, dispatch workflows, rerun or cancel runs, and inspect jobs. Repository helpers can inspect/update repository settings and create, update, delete, ping, or test webhook subscriptions.

A Discord command can configure repository automation in one idempotent call:

```ts
import { createBot } from "mini-interactions";
import { GitHubClient } from "mini-interactions/github";

const bot = createBot();
const github = new GitHubClient({ token: process.env.GITHUB_TOKEN! });

bot.command("github-setup", async (interaction) => {
  await github.ensureRepositoryWebhook("owner/repo", {
    url: "https://example.com/api/github-webhooks",
    events: ["push", "pull_request", "workflow_run", "milestone"],
    secret: process.env.GITHUB_WEBHOOK_SECRET!,
  });

  return interaction.reply({ content: "GitHub automation is configured.", ephemeral: true });
});
```

`ensureRepositoryWebhook` updates an existing webhook for the same URL instead of failing on repeated setup runs. For unrelated or not-yet-wrapped API operations, `github.request()` and `github.graphql()` remain typed escape hatches.

### Inbound GitHub webhooks

The smallest integration is a chainable endpoint. Handlers can use your existing Discord REST client, so a GitHub event can become a Discord message with only the business logic in the middle:

```ts
import { DiscordRestClient } from "mini-interactions";
import { createGitHubWebhooks } from "mini-interactions/github";

const discord = new DiscordRestClient({
  token: process.env.DISCORD_BOT_TOKEN!,
  applicationId: process.env.DISCORD_APPLICATION_ID!,
});

const githubEvents = createGitHubWebhooks({
  secret: process.env.GITHUB_WEBHOOK_SECRET!,
})
  .onPush(async (push) => {
    await discord.sendMessage({
      channelId: process.env.DISCORD_GITHUB_CHANNEL_ID!,
      content: `${push.repository?.full_name}: ${push.after.slice(0, 7)} pushed to ${push.ref}`,
    });
  })
  .onPullRequest("opened", async (pr) => {
    await discord.sendMessage({
      channelId: process.env.DISCORD_GITHUB_CHANNEL_ID!,
      content: `PR #${pr.number} opened: ${pr.pull_request.title}`,
    });
  })
  .onWorkflowRun("completed", async (run) => {
    await discord.sendMessage({
      channelId: process.env.DISCORD_GITHUB_CHANNEL_ID!,
      content: `CI ${run.workflow_run.conclusion}: ${run.workflow_run.name}`,
    });
  });

export const POST = githubEvents.fetch;
```

Deliveries are HMAC-SHA256 verified before dispatch. First-class helpers cover push, issues, issue comments, milestones, pull requests, releases, check runs/suites, workflow jobs, and workflow runs; `.on(event, action?, handler)` covers every other GitHub event. Use `ctx.delivery` for idempotency because GitHub retries failed deliveries, and pass `waitUntil` when your platform supports background completion.

## Devin module

`mini-interactions/devin` bridges Devin cloud sessions into Discord. It creates a session, renders a compact status message, edits that message when polling sees a change, and routes Discord buttons, select menus, and modal replies back into the Devin session:

```ts
import { DiscordRestClient } from "mini-interactions";
import {
  DevinClient,
  DevinDiscordBridge,
  parseDevinComponentCustomId,
} from "mini-interactions/devin";

const devin = new DevinClient({
  token: process.env.DEVIN_API_KEY!,
  orgId: process.env.DEVIN_ORG_ID!,
});
const discord = new DiscordRestClient({
  token: process.env.DISCORD_BOT_TOKEN!,
  applicationId: process.env.DISCORD_APPLICATION_ID!,
});

// Production bots should pass a persistent implementation of DevinBridgeStore.
// MemoryDevinBridgeStore is only for tests or a single long-lived process.
const bridge = new DevinDiscordBridge({ devin, discord });

const result = await bridge.createFreeSession({
  channelId: process.env.DISCORD_DEVIN_CHANNEL_ID!,
  ownerUserId: interaction.user.id,
  title: "Fix CI",
  prompt: "Investigate and fix the failing CI workflow.",
  repos: ["owner/repo"],
  // Optional: create the session as a specific Devin user (service-key
  // impersonation). The session appears in their web UI and uses their
  // per-member free quota. Mapping Discord users to Devin user ids is
  // the bot's own responsibility.
  createAsUserId: "user-...",
});

// Run this from cron, a queue consumer, or a small worker loop.
await bridge.syncAll();
```

The rendered message has an **Open in Devin** link plus **Reply**, **Refresh**, and **Stop** buttons. When Devin's latest message asks a yes/no question or lists two to twenty-five answer choices, the bridge adds Yes/No buttons or a select menu. In your interaction handler, route component custom IDs starting with `dv:` through `bridge.handleComponent`; if the result is `{ action: "modal" }`, respond to Discord with that modal. Route modal custom IDs through `bridge.handleReplyModal` after extracting the `reply` text input.

```ts
if (interaction.isMessageComponent() && parseDevinComponentCustomId(interaction.customId)) {
  if (interaction.customId.startsWith("dv:r:")) {
    const result = await bridge.handleComponent(interaction.customId, [], interaction.user.id);
    if (result.handled && result.action === "modal") return interaction.showModal(result.modal);
  }

  await interaction.deferUpdate();
  await bridge.handleComponent(interaction.customId, interaction.values ?? [], interaction.user.id);
}
```

Pass the interacting Discord user id to `handleComponent` and `handleReplyModal`. Sessions created by the bridge remember their owner; other users cannot use the buttons, select menu, or reply modal.

Free-cloud cost guardrail: `createFreeSession` sends the internal Teams Free mode id (`free-for-teams`) because Devin's public v3 API does not document an official Free mode value yet. If the API resolves creation to a documented billed mode, the client best-effort terminates that session and throws `DevinPaidSessionRefusalError` instead of continuing. Treat the module as experimental until Devin publishes the official Free-mode API field, and test it against your organization before relying on it.

The bridge is polling-based because Devin's documented webhooks are inbound, not outbound session-event streams. Keep the poller idempotent: `syncSession` only edits Discord when the rendered content hash changes. Production deployments need a persistent `DevinBridgeStore` keyed by Devin session id so Discord message mappings survive serverless invocations.

## Webhook events module

```ts
import {
  WebhookEventEndpoint,
  WebhookEventRouter,
  WebhookEventType,
} from "mini-interactions/webhooks";

const router = new WebhookEventRouter()
  .on(WebhookEventType.ApplicationAuthorized, (payload) => {
    console.log("authorized", payload.event.data?.user.id);
  })
  .on(WebhookEventType.ApplicationDeauthorized, async (payload) => {
    await unlinkAccount(payload.event.data!.user.id);
  });

const endpoint = new WebhookEventEndpoint({
  publicKey: process.env.DISCORD_PUBLIC_KEY!,
  router,
});

export const POST = (request: Request) => endpoint.handleFetch(request);
```

Webhook events are signed, retried, unordered, and not realtime. Keep handlers idempotent and heavy work behind `waitUntil` where your platform supports it.

## Legacy Node/Vercel adapter

Existing filesystem-discovery bots can use the compatibility adapter without forcing Node/Vercel dependencies into the edge-safe core:

```bash
bun add @vercel/functions
```

```ts
import { MiniInteraction } from "mini-interactions/node";

const mini = new MiniInteraction({
  commandsDirectory: "commands",
  componentsDirectory: "components",
});

export default mini.createNodeHandler();
```

New projects should prefer `createBot` from `mini-interactions`.

## Architecture

```text
mini-interactions            edge-safe interaction runtime + REST/builders
mini-interactions/database   optional MongoDB persistence
mini-interactions/oauth2     Discord OAuth2 client and typed scope registry
mini-interactions/github     GitHub OAuth, automation, webhooks, Projects, Actions
mini-interactions/webhooks   webhook event verification and routing
mini-interactions/node       legacy Node/Vercel compatibility layer
```

The core package has no MongoDB, Node filesystem, or Vercel-specific runtime dependency. Module boundaries use structural interfaces, so `OAuthTokenStorage` can use `mini-interactions/database` or your own database implementation.

## Security notes

- Every interaction request is Ed25519-verified before dispatch.
- Ping interactions are answered before application handlers run.
- OAuth state must be validated by your callback flow; never exchange a code when the state cookie/query parameter is absent or mismatched.
- GitHub tokens should use the narrowest scopes required; `repo`, `workflow`, and `project` are powerful scopes.
- GitHub webhook handlers must use the `X-GitHub-Delivery` id for idempotency because GitHub retries non-2xx responses.
- Bot tokens and client secrets belong in platform secrets, not in source control.

## License

MIT © Minesa
