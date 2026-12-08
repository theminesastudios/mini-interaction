export type DocsSection = { id: string; title: string; html: string };

export const docsSections: DocsSection[] = [
  {
    id: "overview",
    title: "Overview",
    html: `<div class="eyebrow">Edge-first · TypeScript · Discord interactions</div>
      <h1>Build Discord HTTP apps with one edge-safe package.</h1>
      <p class="lead"><code>mini-interactions</code> verifies signed interaction requests, routes commands, components, modals, context-menu commands, and autocomplete, and includes typed builders, Discord REST helpers, OAuth2, webhook events, and optional MongoDB persistence.</p>
      <div class="hero-actions">
        <a class="button primary" href="#/docs/quickstart">Start building</a>
        <a class="button secondary" href="#/docs/deployment">Deploy it</a>
      </div>
      <div class="install-card">
        <div>
          <span class="prompt">$</span>
          <code id="install-command">npm install mini-interactions</code>
        </div>
        <button class="copy-button" data-copy="npm install mini-interactions">Copy</button>
      </div>
      <p class="install-note">The same package also works with Bun: <code>bun add mini-interactions</code>. Optional subpath modules keep MongoDB, OAuth2, webhook events, and the legacy Node adapter out of the edge-safe core until imported.</p>
      <div class="feature-grid">
        <article><strong>Edge-safe core</strong><span>No Node filesystem, MongoDB, or Vercel dependency is required for interactions.</span></article>
        <article><strong>Typed routing</strong><span>Commands, context menus, components, modals, and autocomplete receive typed interaction wrappers.</span></article>
        <article><strong>Builder validation</strong><span>Command, component, modal, embed, and layout constraints are checked before payloads reach Discord.</span></article>
        <article><strong>Platform modules</strong><span>REST, OAuth2, database, linked app data, lobby, identity, and webhook-event helpers ship as focused exports.</span></article>
      </div>`,
  },
  {
    id: "discord-setup",
    title: "Discord application setup",
    html: `<div class="section-heading">
      <span class="section-kicker">Start</span>
      <h2>Set up the Discord application</h2>
      <p>Create the Discord application once, collect its credentials, then point Discord at any HTTPS endpoint that calls <code>bot.fetch</code>.</p>
    </div>
    <div class="steps">
      <article>
        <b>1</b>
        <div><h3>Create the application</h3><p>Open the <a href="https://discord.com/developers/applications" target="_blank" rel="noreferrer">Discord Developer Portal</a>, choose <strong>New Application</strong>, and copy the <strong>Application ID</strong> and <strong>Public Key</strong> from General Information.</p></div>
      </article>
      <article>
        <b>2</b>
        <div><h3>Create the bot token</h3><p>Open <strong>Bot</strong>, create or reset the bot token, and store it as a platform secret. Never commit it to source control.</p></div>
      </article>
      <article>
        <b>3</b>
        <div><h3>Configure credentials</h3><pre><code>DISCORD_APPLICATION_ID=123456789012345678
DISCORD_PUBLIC_KEY=your_public_key
DISCORD_BOT_TOKEN=your_bot_token

# Optional during development: instant guild command updates
DISCORD_GUILD_ID=your_test_guild_id</code></pre><p>Use your platform's secret storage in production. <code>createBot</code> can also receive <code>applicationId</code>, <code>publicKey</code>, <code>token</code>, and <code>guildId</code> explicitly.</p></div>
      </article>
      <article>
        <b>4</b>
        <div><h3>Set the interaction endpoint</h3><p>Deploy an HTTPS endpoint such as <code>/api/interactions</code>, then set it as <strong>General Information → Interactions Endpoint URL</strong>. Discord verifies it with a signed ping before saving.</p></div>
      </article>
      <article>
        <b>5</b>
        <div><h3>Register and test commands</h3><pre><code>await bot.syncCommands();</code></pre><p>Register builder-defined commands once during deployment. Configure <code>DISCORD_GUILD_ID</code> while developing because guild commands propagate much faster than global commands.</p></div>
      </article>
    </div>`,
  },
  {
    id: "quickstart",
    title: "Quickstart",
    html: `<div class="section-heading">
      <span class="section-kicker">Start</span>
      <h2>Quickstart</h2>
      <p><code>createBot</code> is the primary API. It creates a <code>MiniBot</code> that works as a Fetch API handler in Cloudflare Workers, Vercel functions, Next.js route handlers, Bun, Deno, and modern Node.</p>
    </div>
    <pre><code>import { CommandBuilder, createBot } from "mini-interactions";

const bot = createBot({
  publicKey: process.env.DISCORD_PUBLIC_KEY!,
  applicationId: process.env.DISCORD_APPLICATION_ID!,
  token: process.env.DISCORD_BOT_TOKEN!,
  guildId: process.env.DISCORD_GUILD_ID,
});

bot.command(
  new CommandBuilder()
    .setName("ping")
    .setDescription("Check whether the bot is alive"),
  (interaction) => interaction.reply({ content: "Pong!" }),
);

export const POST = bot.fetch;</code></pre>
    <h3>Simple registration methods</h3>
    <pre><code>bot.command("echo", (interaction) => {
  const text = interaction.options.getString("text", true);
  return interaction.reply({ content: text });
});

bot.userCommand("Inspect User", (interaction) =>
  interaction.reply({ content: "User: " + interaction.targetUser?.username }),
);

bot.modal("feedback", (interaction) => {
  const feedback = interaction.getTextFieldValue("feedback_text");
  return interaction.reply({ content: "Thanks: " + feedback, ephemeral: true });
});

bot.autocomplete("search", async (autocomplete) => {
  const focused = autocomplete.getFocusedOption();
  return autocomplete.respond([
    { name: "Result for " + (focused?.value ?? ""), value: "result" },
  ]);
});</code></pre>
    <div class="callout note"><p>Slow operations should call <code>deferReply()</code> explicitly. Discord requires the initial interaction response within approximately three seconds.</p></div>`,
  },
  {
    id: "mini-app",
    title: "mini-app template",
    html: `<div class="section-heading">
      <span class="section-kicker">Start</span>
      <h2>Start from mini-app</h2>
      <p><a href="https://github.com/theminesastudios/mini-app" target="_blank" rel="noreferrer"><code>mini-app</code></a> is the reference starter for a minimal HTTP-interaction Discord app. It demonstrates the current <code>mini-interactions</code> module factories, generated static manifests, command registration, edge endpoint shape, and optional linked-roles/OAuth pieces.</p>
    </div>
    <div class="install-card">
      <div>
        <span class="prompt">$</span>
        <code>git clone https://github.com/theminesastudios/mini-app.git</code>
      </div>
      <button class="copy-button" data-copy="git clone https://github.com/theminesastudios/mini-app.git">Copy</button>
    </div>
    <h3>Minimal HTTP-interaction app</h3>
    <p>The smallest production-shaped setup is one command module, one generated manifest, and one endpoint:</p>
    <pre><code>api/interactions.ts        # export default bot.fetch
src/commands/ping.ts       # command(...) module
src/mini-interactions.generated.ts</code></pre>
    <pre><code>import { command, CommandBuilder } from "mini-interactions";

export const ping = command(
  new CommandBuilder().setName("ping").setDescription("Ping"),
  (interaction) => interaction.reply({ content: "Pong!" }),
);</code></pre>
    <pre><code>import { createBot } from "mini-interactions";
import { registerMiniInteractions } from "../src/mini-interactions.generated.js";

const bot = createBot();
registerMiniInteractions(bot);

export default bot.fetch;</code></pre>
    <h3>Template workflow</h3>
    <div class="steps">
      <article><b>1</b><div><h3>Install and configure</h3><pre><code>bun install
cp env.example .env</code></pre><p>Fill in <code>DISCORD_PUBLIC_KEY</code>, <code>DISCORD_APPLICATION_ID</code>, and <code>DISCORD_BOT_TOKEN</code>. OAuth and MongoDB values are only needed for the included linked-roles flow.</p></div></article>
      <article><b>2</b><div><h3>Generate and register</h3><pre><code>bun run generate
bun run register</code></pre><p>The generator statically imports modules from <code>src/commands</code>, <code>src/components</code>, and <code>src/modals</code>; registration publishes command metadata to Discord.</p></div></article>
      <article><b>3</b><div><h3>Deploy and connect Discord</h3><p>Deploy the template, then set the Developer Portal interactions endpoint to <code>https://your-app.example/api/interactions</code>. The endpoint is just <code>bot.fetch</code>.</p></div></article>
    </div>
    <h3>Add a feature</h3>
    <pre><code>import { component } from "mini-interactions";

export const confirm = component("confirm", (interaction) =>
  interaction.update({ content: "Confirmed", components: [] }),
);</code></pre>
    <p>Create the file in the matching convention directory and run <code>bun run generate</code>. Component and modal modules use <code>component(customId, handler)</code> and <code>modal(customId, handler)</code>.</p>`,
  },
  {
    id: "deployment",
    title: "Deployment",
    html: `<div class="section-heading">
      <span class="section-kicker">Start</span>
      <h2>Deployment</h2>
      <p>The core runtime is edge-safe and accepts the standard Fetch API <code>Request</code> object.</p>
    </div>
    <h3>Cloudflare Workers</h3>
    <pre><code>import { CommandBuilder, createBot } from "mini-interactions";

const bot = createBot();

bot.command(
  new CommandBuilder().setName("ping").setDescription("Ping"),
  (interaction) => interaction.reply({ content: "Pong!" }),
);

export default {
  fetch(request: Request, env: Record&lt;string, string&gt;) {
    return bot.fetch(request, env);
  },
};</code></pre>
    <p>Set <code>DISCORD_PUBLIC_KEY</code>, <code>DISCORD_APPLICATION_ID</code>, and <code>DISCORD_BOT_TOKEN</code> as Worker secrets or variables.</p>
    <h3>File-based modules</h3>
    <p>For larger bots, keep one command, component, or modal per file and generate static imports:</p>
    <pre><code>src/
  commands/ping.ts
  components/ping_again.ts
  modals/feedback.ts
  mini-interactions.generated.ts

bunx mini-interactions generate</code></pre>
    <pre><code>import { command, CommandBuilder } from "mini-interactions";

export const ping = command(
  new CommandBuilder().setName("ping").setDescription("Ping"),
  (interaction) => interaction.reply({ content: "Pong!" }),
);</code></pre>
    <pre><code>import { createBot } from "mini-interactions";
import { registerMiniInteractions } from "./mini-interactions.generated.js";

const bot = createBot();
registerMiniInteractions(bot);

export const POST = bot.fetch;</code></pre>
    <p>The generator scans <code>src/commands</code>, <code>src/components</code>, and <code>src/modals</code> by default. Generated imports are static, so edge/serverless bundlers can trace every handler.</p>
    <h3>Command synchronization</h3>
    <pre><code>// scripts/sync-commands.ts
import { bot } from "../src/bot.js";

await bot.syncCommands();</code></pre>
    <p>Run synchronization once during deployment, not on every request. Use a guild while developing because global command updates can take time to propagate.</p>`,
  },
  {
    id: "verification",
    title: "Verification",
    html: `<div class="section-heading"><span class="section-kicker">Core</span><h2>Request verification</h2><p>Every interaction request is Ed25519-verified before dispatch. Invalid signatures are rejected before your application handlers run.</p></div>
    <div class="feature-grid">
      <article><strong>Signature first</strong><span><code>MiniBot.fetch</code> verifies Discord signature headers before parsing or routing application interactions.</span></article>
      <article><strong>Ping handled</strong><span>Discord endpoint ping interactions are answered by the runtime before application code.</span></article>
      <article><strong>Runtime credentials</strong><span>Credentials can be fixed in <code>createBot</code> or read from the environment passed to <code>bot.fetch(request, env)</code>.</span></article>
      <article><strong>No gateway</strong><span>HTTP interactions do not require a websocket gateway connection or persistent bot process.</span></article>
    </div>
    <h3>Low-level verification</h3>
    <p><code>verifyAndParseInteraction</code> is exported for custom transports that need direct control over request parsing:</p>
    <pre><code>import { verifyAndParseInteraction } from "mini-interactions";

const interaction = await verifyAndParseInteraction(request, publicKey);</code></pre>
    <div class="callout important"><p>Prefer <code>bot.fetch</code> unless you own the transport boundary. Verification order is security-sensitive.</p></div>`,
  },
  {
    id: "router",
    title: "Interaction router",
    html: `<div class="section-heading"><span class="section-kicker">Core</span><h2>InteractionRouter</h2><p><code>MiniBot</code> delegates dispatch to a typed <code>InteractionRouter</code>. Use the router directly when composing custom runtimes or tests.</p></div>
    <pre><code>import { InteractionRouter } from "mini-interactions";

const router = new InteractionRouter()
  .onCommand("ping", (interaction) => interaction.reply({ content: "Pong!" }))
  .onComponent(/^approve:/, (interaction) => interaction.update({ content: "Approved" }))
  .onModal("feedback", (interaction) => interaction.reply({ content: "Thanks" }))
  .onAutocomplete("search", async (autocomplete) => autocomplete.respond([]))
  .onError(console.error);</code></pre>
    <table><thead><tr><th>Method</th><th>Usage</th></tr></thead><tbody>
      <tr><td><code>onCommand(name, handler)</code></td><td>Handle a slash command.</td></tr>
      <tr><td><code>onUserCommand(name, handler)</code></td><td>Handle a user context-menu command.</td></tr>
      <tr><td><code>onMessageCommand(name, handler)</code></td><td>Handle a message context-menu command.</td></tr>
      <tr><td><code>onEntryPointCommand(name, handler)</code></td><td>Handle a primary entry-point command.</td></tr>
      <tr><td><code>onComponent(idOrPattern, handler)</code></td><td>Handle a button, select menu, radio, or checkbox interaction by exact id or regular expression.</td></tr>
      <tr><td><code>onModal(customId, handler)</code></td><td>Handle a modal submit interaction.</td></tr>
      <tr><td><code>onAutocomplete(commandName, handler)</code></td><td>Handle autocomplete for a command.</td></tr>
      <tr><td><code>use(middleware)</code></td><td>Run middleware before dispatch; call <code>next()</code> to continue.</td></tr>
      <tr><td><code>onError(handler)</code></td><td>Observe handler and middleware failures.</td></tr>
      <tr><td><code>onFallback(handler)</code></td><td>Respond when no handler matches.</td></tr>
    </tbody></table>`,
  },
  {
    id: "context",
    title: "Interaction context",
    html: `<div class="section-heading"><span class="section-kicker">Core</span><h2>InteractionContext</h2><p>The context tracks initial-response state and provides REST-backed follow-up operations when application credentials are available.</p></div>
    <table><thead><tr><th>Method</th><th>Usage</th></tr></thead><tbody>
      <tr><td><code>reply(data)</code></td><td>Create an initial channel message response.</td></tr>
      <tr><td><code>deferReply(ephemeral?)</code></td><td>Acknowledge slowly processed commands.</td></tr>
      <tr><td><code>showModal(data)</code></td><td>Open a modal interaction response.</td></tr>
      <tr><td><code>editReply(body)</code></td><td>Edit the original interaction response through Discord REST.</td></tr>
      <tr><td><code>followUp(body)</code></td><td>Send a follow-up message through Discord REST.</td></tr>
      <tr><td><code>deleteOriginal()</code></td><td>Delete the original interaction response.</td></tr>
      <tr><td><code>deleteFollowup(messageId)</code></td><td>Delete a follow-up message.</td></tr>
      <tr><td><code>send(body)</code></td><td>Send a channel message through the REST client.</td></tr>
      <tr><td><code>hasResponded</code></td><td>Inspect whether an initial response was created.</td></tr>
    </tbody></table>
    <p>Most application handlers receive typed interaction wrappers rather than using <code>InteractionContext</code> directly. The wrappers expose the correct response methods for commands, components, modals, and autocomplete.</p>`,
  },
  {
    id: "miniinteraction",
    title: "Legacy MiniInteraction adapter",
    html: `<div class="section-heading"><span class="section-kicker">Core</span><h2>Legacy Node/Vercel adapter</h2><p><code>mini-interactions/node</code> preserves the older filesystem-discovery API without forcing Node or Vercel dependencies into the edge-safe core.</p></div>
    <pre><code>npm install @vercel/functions</code></pre>
    <pre><code>import { MiniInteraction } from "mini-interactions/node";

const mini = new MiniInteraction({
  commandsDirectory: "commands",
  componentsDirectory: "components",
});

export default mini.createNodeHandler();</code></pre>
    <p>The adapter also exports <code>LegacyMiniInteractionAdapter</code> for compatibility code that needs the older wrapper shape.</p>
    <div class="callout note"><p>New projects should prefer <code>createBot</code> from <code>mini-interactions</code>. The adapter exists for migration and legacy Vercel/Node layouts.</p></div>`,
  },
  {
    id: "interaction-objects",
    title: "Interaction objects",
    html: `<div class="section-heading"><span class="section-kicker">Core</span><h2>Typed interaction objects</h2><p>Handlers receive interaction wrappers shaped for the interaction type, so options, values, targets, and valid response methods are visible in TypeScript.</p></div>
    <div class="api-grid">
      <article><h3>Commands</h3><p><code>CommandInteraction</code> includes <code>options</code>, a <code>CommandInteractionOptionResolver</code> with typed getters, target data, and command response helpers.</p></article>
      <article><h3>Components</h3><p><code>MessageComponentInteraction</code> narrows into button, string-select, role-select, user-select, channel-select, mentionable-select, radio, and checkbox interactions.</p></article>
      <article><h3>Modals</h3><p><code>ModalSubmitInteraction</code> exposes typed field access such as text-field values and submitted component data.</p></article>
      <article><h3>Context menus</h3><p><code>UserContextMenuInteraction</code>, <code>MessageContextMenuInteraction</code>, and <code>AppCommandInteraction</code> expose target users, messages, and command payloads.</p></article>
      <article><h3>Autocomplete</h3><p><code>AutocompleteContext</code> exposes the focused option and <code>respond()</code> for at most 25 choices.</p></article>
      <article><h3>Factories</h3><p><code>createCommandInteraction</code>, <code>createMessageComponentInteraction</code>, <code>createModalSubmitInteraction</code>, and context-menu factories are exported for tests and custom adapters.</p></article>
    </div>
    <h3>Component responses</h3>
    <p>Component interactions support <code>reply()</code>, <code>deferReply()</code>, <code>update()</code>, <code>deferUpdate()</code>, and <code>showModal()</code>. Select interactions expose typed <code>values</code> and entity getters such as <code>getUsers()</code>, <code>getRoles()</code>, or <code>getChannels()</code>.</p>`,
  },
  {
    id: "commands",
    title: "Commands",
    html: `<div class="section-heading"><span class="section-kicker">Build</span><h2>Commands</h2><p>Use <code>CommandBuilder</code> for slash commands and the context-menu builders for user, message, and entry-point commands.</p></div>
    <pre><code>import { CommandBuilder, command } from "mini-interactions";

export const echo = command(
  new CommandBuilder()
    .setName("echo")
    .setDescription("Echo text")
    .addStringOption((option) =>
      option.setName("text").setDescription("Text to echo").setRequired(true),
    ),
  (interaction) => {
    const text = interaction.options.getString("text", true);
    return interaction.reply({ content: text });
  },
);</code></pre>
    <h3>Module factories</h3>
    <table><thead><tr><th>Factory</th><th>Usage</th></tr></thead><tbody>
      <tr><td><code>command(data, handler)</code></td><td>Create a file-based slash-command module.</td></tr>
      <tr><td><code>userCommand(data, handler)</code></td><td>Create a user context-menu module.</td></tr>
      <tr><td><code>messageCommand(data, handler)</code></td><td>Create a message context-menu module.</td></tr>
      <tr><td><code>entryPointCommand(data, handler)</code></td><td>Create a primary entry-point command module.</td></tr>
      <tr><td><code>defineCommand</code>, <code>defineUserCommand</code>, <code>defineMessageCommand</code>, <code>defineEntryPointCommand</code></td><td>Object-shaped compatibility helpers.</td></tr>
    </tbody></table>
    <h3>Option resolver</h3>
    <p><code>interaction.options</code> resolves subcommands and nested options before typed access. Common getters include <code>getString()</code>, <code>getInteger()</code>, <code>getNumber()</code>, <code>getBoolean()</code>, <code>getUser()</code>, <code>getMember()</code>, <code>getRole()</code>, <code>getChannel()</code>, <code>getMentionable()</code>, <code>getAttachment()</code>, <code>getSubcommand()</code>, and <code>getSubcommandGroup()</code>.</p>
    <h3>Autocomplete</h3>
    <pre><code>bot.autocomplete("search", async (autocomplete) => {
  const focused = autocomplete.getFocusedOption();
  const choices = await search(focused?.value ?? "");
  return autocomplete.respond(choices.slice(0, 25));
});</code></pre>`,
  },
  {
    id: "components",
    title: "Components",
    html: `<div class="section-heading"><span class="section-kicker">Build</span><h2>Message components</h2><p>Builders serialize to precise Discord component payloads and validate constraints locally.</p></div>
    <pre><code>import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  component,
} from "mini-interactions";

const row = new ActionRowBuilder().addComponents(
  new ButtonBuilder()
    .setCustomId("approve:123")
    .setLabel("Approve")
    .setStyle(ButtonStyle.Success),
);

export const approve = component("approve:123", (interaction) =>
  interaction.update({ content: "Approved", components: [] }),
);</code></pre>
    <h3>Builder catalog</h3>
    <div class="api-grid">
      <article><h4>Layout</h4><p><code>ActionRowBuilder</code>, <code>MiniContainerBuilder</code>, sections, separators, text display, gallery, media, thumbnail, and label primitives.</p></article>
      <article><h4>Actions</h4><p><code>ButtonBuilder</code>, string/role/user/channel/mentionable select-menu builders, and modal select-menu variants.</p></article>
      <article><h4>Inputs</h4><p><code>TextInputBuilder</code>, <code>FileUploadBuilder</code>, <code>LabelBuilder</code>, and modal input composition.</p></article>
      <article><h4>Choices</h4><p><code>RadioBuilder</code>, <code>CheckboxBuilder</code>, and <code>CheckboxGroupBuilder</code>.</p></article>
      <article><h4>Embeds</h4><p><code>EmbedBuilder</code> for legacy embed payloads.</p></article>
      <article><h4>Automod</h4><p><code>AutomodRuleBuilder</code> for automod rule payloads.</p></article>
    </div>
    <div class="callout important"><p>Components V2 payloads cannot be mixed with legacy <code>content</code>, <code>embeds</code>, or sticker IDs. The package rejects invalid combinations before Discord does.</p></div>
    <h3>Handling component interactions</h3>
    <p><code>bot.component("approve:123", handler)</code> registers an exact id. The underlying router also accepts regular expressions, useful for dynamic ids such as <code>approve:&lt;id&gt;</code>.</p>`,
  },
  {
    id: "embeds",
    title: "Embeds and formatting",
    html: `<div class="section-heading"><span class="section-kicker">Build</span><h2>Embeds and formatting</h2><p>Use <code>EmbedBuilder</code> for rich embeds and formatting helpers for Discord markdown.</p></div>
    <pre><code>import { EmbedBuilder } from "mini-interactions";

const embed = new EmbedBuilder()
  .setTitle("Deployment complete")
  .setDescription("Version 0.17.0 is live.")
  .setURL("https://example.com/changelog")
  .setColor(0x7d6153)
  .setTimestamp(new Date())
  .setAuthor({ name: "mini-interactions" })
  .setFooter({ text: "Deployment bot" })
  .addFields(
    { name: "Environment", value: "production", inline: true },
    { name: "Duration", value: "42s", inline: true },
  )
  .toJSON();</code></pre>
    <h3>Embed methods</h3>
    <p><code>setTitle()</code>, <code>setDescription()</code>, <code>setURL()</code>, <code>setColor()</code>, <code>setTimestamp()</code>, <code>setFooter()</code>, <code>setImage()</code>, <code>setThumbnail()</code>, <code>setAuthor()</code>, <code>setFields()</code>, <code>addFields()</code>, and <code>toJSON()</code>.</p>
    <h3>Markdown helpers</h3>
    <div class="token-cloud">
      <code>bold</code><code>italic</code><code>underline</code><code>strikethrough</code><code>inlineCode</code><code>codeBlock</code><code>blockQuote</code><code>multilineBlockQuote</code><code>spoiler</code><code>subtext</code><code>heading</code><code>bulletList</code><code>numberedList</code><code>maskLink</code><code>timestamp</code><code>userMention</code><code>roleMention</code><code>channelMention</code><code>slashCommandMention</code><code>escapeMarkdown</code>
    </div>
    <pre><code>import { bulletList, heading, maskLink, userMention } from "mini-interactions";

const content = [
  heading("Welcome " + userMention(user.id), 2),
  bulletList(["Read the rules", maskLink("Open the dashboard", "https://example.com")]),
].join("\n");</code></pre>`,
  },
  {
    id: "modals",
    title: "Modals",
    html: `<div class="section-heading"><span class="section-kicker">Build</span><h2>Modals</h2><p>Show modals from commands or components, then handle submissions through typed modal interaction wrappers.</p></div>
    <pre><code>import {
  ActionRowBuilder,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  modal,
} from "mini-interactions";

const feedbackModal = new ModalBuilder()
  .setCustomId("feedback")
  .setTitle("Feedback")
  .addComponents(
    new ActionRowBuilder().addComponents(
      new TextInputBuilder()
        .setCustomId("feedback_text")
        .setLabel("Feedback")
        .setStyle(TextInputStyle.Paragraph)
        .setRequired(true),
    ),
  );

bot.command("feedback", (interaction) => interaction.showModal(feedbackModal));

export const feedback = modal("feedback", (interaction) => {
  const value = interaction.getTextFieldValue("feedback_text");
  return interaction.reply({ content: "Thanks: " + value, ephemeral: true });
});</code></pre>
    <h3>Modal inputs</h3>
    <p>Modal builders include text inputs, file uploads, labels, string selects, user selects, role selects, channel selects, and mentionable selects. Field types and validation rules are reflected in the submitted interaction type.</p>
    <h3>Registration</h3>
    <p>Use <code>bot.modal(customId, handler)</code> for direct registration or <code>modal(customId, handler)</code> for file-based modules included in the generated manifest.</p>`,
  },
  {
    id: "rest",
    title: "REST, lobbies, and identity",
    html: `<div class="section-heading"><span class="section-kicker">Platform</span><h2>REST, lobbies, and identity</h2><p>The core export includes a typed Discord REST client plus message, lobby, webhook, and application-identity helpers.</p></div>
    <pre><code>import { DiscordRestClient } from "mini-interactions";

const rest = new DiscordRestClient({ token: process.env.DISCORD_BOT_TOKEN! });
const message = await rest.sendMessage({
  channelId: "123456789012345678",
  content: "Hello from mini-interactions",
});</code></pre>
    <h3>Message handles</h3>
    <p><code>DiscordSentMessage</code> wraps a sent message with operations such as editing, deleting, reactions, threads, and follow-up channel actions. <code>DiscordWebhook</code> handles webhook send/edit/delete operations.</p>
    <h3>Lobbies</h3>
    <p>Lobby helpers include <code>LobbyMemberFlags</code>, <code>canLinkLobby()</code>, <code>linkedChannelId()</code>, <code>metadataLength()</code>, <code>LOBBY_LIMITS</code>, and <code>LOBBY_DEVELOPMENT_RATE_LIMITS</code>. REST options cover creating, modifying, joining, messaging, and linking lobby channels.</p>
    <h3>Application identity profiles</h3>
    <p>Identity helpers prepare and validate Application Identity Profile data: <code>isPublicMediaUrl()</code>, <code>serializeProfileData()</code>, <code>assertProfileDataWithinLimits()</code>, <code>assertUsernameLength()</code>, <code>buildProfileData()</code>, and <code>mergeProfileData()</code>. Use <code>DynamicFieldType</code> for dynamic fields and catch <code>ApplicationIdentityProfileError</code> for validation failures.</p>`,
  },
  {
    id: "oauth",
    title: "OAuth2",
    html: `<div class="section-heading"><span class="section-kicker">Platform</span><h2>OAuth2</h2><p>The <code>mini-interactions/oauth2</code> subpath provides a typed authorization-url builder, token exchange, refresh, revocation, user lookup, consent metadata, and token storage helpers.</p></div>
    <pre><code>import {
  OAuth2Builder,
  OAuth2ScopePresets,
} from "mini-interactions/oauth2";

const oauth = new OAuth2Builder({
  clientId: process.env.DISCORD_CLIENT_ID!,
  clientSecret: process.env.DISCORD_CLIENT_SECRET!,
  redirectUri: "https://example.com/discord/callback",
}).addScopes(...OAuth2ScopePresets.SignIn);

const { url, state } = oauth.build();
// Redirect the user to url and persist state for CSRF validation.

const tokens = await oauth.exchangeCode(code);
const authorization = await oauth.getAuthorizationInfo(tokens.access_token);</code></pre>
    <h3>Scope registry</h3>
    <p><code>OAuth2Scope</code>, <code>OAuth2ScopeCategories</code>, <code>OAuth2ScopeDescriptions</code>, <code>OAuth2ScopeMetadata</code>, <code>OAuth2ScopePresets</code>, and <code>RestrictedOAuth2Scopes</code> make scope selection inspectable. Invalid combinations fail locally with machine-readable errors before a user-facing redirect.</p>
    <h3>Lower-level helpers</h3>
    <p><code>generateOAuthUrl()</code>, <code>getOAuthTokens()</code>, <code>refreshAccessToken()</code>, <code>getDiscordUser()</code>, and <code>ensureValidToken()</code> remain available for custom flows. <code>OAuthTokenStorage</code> works with structural database interfaces, including <code>mini-interactions/database</code> or your own persistence layer.</p>
    <div class="callout important"><p>Always validate OAuth state in the callback. Never exchange a code when the state cookie or stored value is absent or mismatched.</p></div>`,
  },
  {
    id: "database",
    title: "MiniDatabase",
    html: `<div class="section-heading"><span class="section-kicker">Platform</span><h2>MiniDatabase</h2><p>The optional <code>mini-interactions/database</code> subpath provides lightweight MongoDB-backed document storage with schema defaults and validation.</p></div>
    <pre><code>npm install mongodb</code></pre>
    <pre><code>import { MiniDatabase, MiniDataBuilder } from "mini-interactions/database";

const userSchema = new MiniDataBuilder()
  .addField("userId", "string", { required: true })
  .addField("coins", "number", { default: 0 });

const db = MiniDatabase.fromEnv(userSchema);

await db.set("user-1", { userId: "user-1", coins: 10 });
const user = await db.get("user-1");
await db.update("user-1", { coins: 20 });
await db.delete("user-1");
await db.close();</code></pre>
    <h3>Configuration</h3>
    <pre><code>import { MiniDatabaseBuilder } from "mini-interactions/database";

const config = new MiniDatabaseBuilder()
  .useMongoUriFromEnv()
  .setDbName("miniapp")
  .setCollectionName("guild_settings")
  .build();</code></pre>
    <p>The database module has an optional <code>mongodb</code> peer dependency. The core interaction runtime never imports MongoDB.</p>
    <table><thead><tr><th>API</th><th>Usage</th></tr></thead><tbody>
      <tr><td><code>MiniDataBuilder.addField()</code>, <code>removeField()</code>, <code>getField()</code>, <code>getFields()</code></td><td>Describe document fields.</td></tr>
      <tr><td><code>validate()</code>, <code>applyDefaults()</code>, <code>toJSON()</code></td><td>Validate and normalize stored data.</td></tr>
      <tr><td><code>MiniDatabase.get()</code>, <code>set()</code>, <code>update()</code>, <code>delete()</code>, <code>close()</code></td><td>Document persistence operations.</td></tr>
    </tbody></table>`,
  },
  {
    id: "links",
    title: "Linked app data",
    html: `<div class="section-heading"><span class="section-kicker">Platform</span><h2>Linked app data</h2><p><code>mini-interactions/links</code> is the shared-storage core for consent-gated, read-only data sharing between cooperating Discord apps.</p></div>
    <div class="link-visual" role="img" aria-label="Kaeru and connected apps linked through user approval">
      <div class="link-app owner">
        <img class="link-portrait" src="/assets/kaeru.webp" alt="" width="42" height="42" />
        <strong>Kaeru</strong>
        <span>owner app</span>
      </div>
      <div class="link-connector"><span>request</span></div>
      <div class="link-approval">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.2 4.2L19 7" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>
        <span>user approval</span>
      </div>
      <div class="link-connector"><span>read-only</span></div>
      <div class="link-app consumer">
        <div class="link-connections" aria-hidden="true">
          <span class="link-connection github"><svg viewBox="0 0 24 24"><path fill="currentColor" d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12"/></svg></span>
          <span class="link-connection x"><svg viewBox="0 0 24 24"><path fill="currentColor" d="M18.9 2H22l-7.03 8.03L23 22h-6.59l-5.16-6.74L5.34 22H2.24l7.52-8.59L1 2h6.76l4.66 6.16L18.9 2zm-1.16 18h1.83L6.38 3.9H4.42L17.74 20z"/></svg></span>
          <span class="link-connection spotify"><svg viewBox="0 0 24 24"><path fill="currentColor" d="M12 0C5.4 0 0 5.4 0 12s5.4 12 12 12 12-5.4 12-12S18.66 0 12 0zm5.521 17.34c-.24.359-.66.48-1.021.24-2.82-1.74-6.36-2.101-10.561-1.141-.418.122-.779-.179-.899-.539-.12-.421.18-.78.54-.9 4.56-1.021 8.52-.6 11.64 1.32.42.18.479.659.301 1.02zm1.44-3.3c-.301.42-.841.6-1.262.3-3.239-1.98-8.159-2.58-11.939-1.38-.479.12-1.02-.12-1.14-.6-.12-.48.12-1.021.6-1.141C9.6 9.9 15 10.561 18.72 12.84c.361.181.54.78.241 1.2zm.12-3.36C15.24 8.4 8.82 8.16 5.16 9.301c-.6.179-1.2-.181-1.38-.721-.18-.601.18-1.2.72-1.381 4.26-1.26 11.28-1.02 15.721 1.621.539.3.719 1.02.42 1.56-.301.421-1.02.599-1.56.3z"/></svg></span>
        </div>
        <strong>Connections</strong>
        <span>approved read-only data</span>
      </div>
    </div>
    <pre><code>import { MiniDatabase } from "mini-interactions/database";
import { MiniLinkPool } from "mini-interactions/links";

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

// The economy app owns the approval UI. Call this only after user consent:
await economy.approveAccess({
  consumerAppId: "kaeru",
  userId: "discord-user-id",
  namespace: "wallet",
});

const wallet = await kaeru.read({
  ownerAppId: "economy",
  userId: "discord-user-id",
  namespace: "wallet",
});</code></pre>
    <div class="feature-grid">
      <article><strong>Owner publishes</strong><span>The app that owns data writes user-scoped records into namespaces.</span></article>
      <article><strong>Consumer requests</strong><span>Another app creates a pending grant for one owner, user, and namespace.</span></article>
      <article><strong>User consent</strong><span>The owner app records approval, decline, or revocation.</span></article>
      <article><strong>Read-only access</strong><span>Approved consumers can read the namespace but cannot write owner data through the pool.</span></article>
    </div>
    <table><thead><tr><th>API</th><th>Usage</th></tr></thead><tbody>
      <tr><td><code>publish()</code>, <code>unpublish()</code></td><td>Manage records owned by the current app.</td></tr>
      <tr><td><code>requestAccess()</code>, <code>getAccess()</code></td><td>Create and inspect access grants.</td></tr>
      <tr><td><code>approveAccess()</code>, <code>declineAccess()</code>, <code>revokeAccess()</code></td><td>Record owner-side consent decisions.</td></tr>
      <tr><td><code>read()</code></td><td>Read own records or approved foreign namespaces.</td></tr>
      <tr><td><code>MiniLinkMemoryStorage</code></td><td>Use ephemeral storage for tests and local development.</td></tr>
    </tbody></table>
    <div class="callout important"><p>The core stores exact owner/consumer/user/namespace grants; request discovery, notifications, and cross-backend HTTP transport are intentionally separate. This is cooperative authorization, not a cryptographic boundary: apps with direct write access to the same storage can bypass it. Independent backends should put owner data behind a service-to-service API while keeping the same grant state machine.</p></div>`,
  },
  {
    id: "webhooks",
    title: "Webhook events",
    html: `<div class="section-heading"><span class="section-kicker">Platform</span><h2>Webhook events</h2><p>Discord application webhook events are separate from interactions. The <code>mini-interactions/webhooks</code> subpath includes typed payloads, signature verification, and an ack-correct router.</p></div>
    <pre><code>import {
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

export const POST = (request: Request) => endpoint.handleFetch(request);</code></pre>
    <table><thead><tr><th>API</th><th>Usage</th></tr></thead><tbody>
      <tr><td><code>verifyWebhookEventRequest()</code></td><td>Verify a signed webhook event request.</td></tr>
      <tr><td><code>WebhookEventRouter.on(type, handler)</code></td><td>Handle one typed event.</td></tr>
      <tr><td><code>onAny(handler)</code></td><td>Observe all events.</td></tr>
      <tr><td><code>onPing(handler)</code></td><td>Answer endpoint pings.</td></tr>
      <tr><td><code>use(middleware)</code></td><td>Add event middleware.</td></tr>
      <tr><td><code>onError(handler)</code></td><td>Handle processing errors.</td></tr>
      <tr><td><code>WebhookEventEndpoint.handleFetch(request)</code></td><td>Verify and acknowledge HTTP webhook event requests.</td></tr>
    </tbody></table>
    <div class="callout note"><p>Webhook events are signed, retried, unordered, and not realtime. Keep handlers idempotent and put heavy work behind <code>waitUntil</code> where your platform supports it.</p></div>`,
  },
  {
    id: "utilities",
    title: "Utilities",
    html: `<div class="section-heading"><span class="section-kicker">Reference</span><h2>Utilities</h2><p>Small pure helpers cover common Discord application work.</p></div>
    <div class="api-grid">
      <article><h3>CDN URLs</h3><p><code>avatarURL()</code>, <code>defaultAvatarURL()</code>, <code>userBannerURL()</code>, <code>guildIconURL()</code>, <code>guildBannerURL()</code>, <code>guildSplashURL()</code>, <code>emojiURL()</code>, <code>stickerURL()</code>, and <code>attachmentURL()</code>.</p></article>
      <article><h3>Snowflakes</h3><p><code>isValidSnowflake()</code>, <code>snowflakeToTimestamp()</code>, <code>snowflakeToDate()</code>, and <code>DISCORD_EPOCH</code>.</p></article>
      <article><h3>Localization</h3><p><code>createLocalizationMap()</code>, <code>mergeLocalizationMaps()</code>, and <code>resolveLocalization()</code>.</p></article>
      <article><h3>Markdown</h3><p>Formatting, mentions, timestamps, lists, spoilers, links, headings, and markdown escaping helpers.</p></article>
      <article><h3>Permissions</h3><p><code>MiniPermFlags</code> and Discord enum re-exports for channels, buttons, interaction flags, text inputs, and message flags.</p></article>
      <article><h3>Role metadata</h3><p><code>RoleConnectionMetadataTypes</code> and typed role-connection metadata inputs/results.</p></article>
    </div>`,
  },
  {
    id: "recipes",
    title: "Recipes",
    html: `<div class="section-heading"><span class="section-kicker">Reference</span><h2>Recipes</h2><p>Common end-to-end usage patterns with the current API.</p></div>
    <article class="recipe"><h3>Register a file-based bot</h3><pre><code>import { createBot } from "mini-interactions";
import { registerMiniInteractions } from "./mini-interactions.generated.js";

const bot = createBot();
registerMiniInteractions(bot);

export const POST = bot.fetch;</code></pre></article>
    <article class="recipe"><h3>Defer slow work</h3><pre><code>bot.command("report", async (interaction) => {
  const initial = interaction.deferReply();
  // Return initial immediately in serverless runtimes, then finish through
  // platform-specific background work or a queue.
  return initial;
});</code></pre></article>
    <article class="recipe"><h3>Dynamic component ids</h3><pre><code>router.onComponent(/^approve:.+/, (interaction) => {
  const id = interaction.data.custom_id.split(":")[1];
  return interaction.update({ content: "Approved " + id, components: [] });
});</code></pre></article>
    <article class="recipe"><h3>Autocomplete</h3><pre><code>bot.autocomplete("search", async (autocomplete) => {
  const focused = autocomplete.getFocusedOption();
  const choices = await search(focused?.value ?? "");
  return autocomplete.respond(choices.slice(0, 25));
});</code></pre></article>
    <article class="recipe"><h3>OAuth token storage</h3><pre><code>import { OAuthTokenStorage } from "mini-interactions/oauth2";
import { MiniDatabase } from "mini-interactions/database";

const storage = new OAuthTokenStorage({
  database: MiniDatabase.fromEnv(),
});</code></pre></article>`,
  },
  {
    id: "errors",
    title: "Errors and limits",
    html: `<div class="section-heading"><span class="section-kicker">Reference</span><h2>Errors, validation, and operational limits</h2></div>
    <div class="two-column">
      <article><h3>Builder validation</h3><p>Builders validate Discord constraints such as required fields, lengths, component types, and counts before payloads are serialized.</p></article>
      <article><h3><code>DiscordRestApiError</code></h3><p>Thrown for failed REST calls. Inspect status and Discord response body before deciding whether to retry.</p></article>
      <article><h3><code>OAuth2BuilderError</code> / <code>OAuth2RequestError</code></h3><p>Configuration failures and HTTP failures in OAuth flows are separated so setup bugs are not confused with Discord API errors.</p></article>
      <article><h3>Webhook signatures</h3><p>Invalid webhook event signatures raise <code>InvalidWebhookEventSignatureError</code>; do not process those requests.</p></article>
    </div>
    <ul class="check-list">
      <li>Initial interaction response window: approximately 3 seconds.</li>
      <li>Autocomplete must be fast and returns at most 25 choices.</li>
      <li>Discord command, component, modal, embed, and attachment limits still apply after serialization.</li>
      <li>Webhook events can be retried and unordered; handlers must be idempotent.</li>
      <li>Bot tokens and client secrets belong in platform secrets, not source control.</li>
    </ul>`,
  },
  {
    id: "api-index",
    title: "API index",
    html: `<div class="section-heading"><span class="section-kicker">Reference</span><h2>API index</h2><p>Primary exports by domain.</p></div>
    <div class="index-columns">
      <div><h3>Core</h3><code>createBot</code><code>MiniBot</code><code>InteractionRouter</code><code>InteractionContext</code><code>AutocompleteContext</code><code>verifyAndParseInteraction</code></div>
      <div><h3>Modules</h3><code>command</code><code>userCommand</code><code>messageCommand</code><code>entryPointCommand</code><code>component</code><code>modal</code></div>
      <div><h3>Interactions</h3><code>CommandInteraction</code><code>MessageComponentInteraction</code><code>ModalSubmitInteraction</code><code>UserContextMenuInteraction</code><code>MessageContextMenuInteraction</code><code>AppCommandInteraction</code></div>
      <div><h3>Commands</h3><code>CommandBuilder</code><code>UserCommandBuilder</code><code>MessageCommandBuilder</code><code>AppCommandBuilder</code><code>CommandInteractionOptionResolver</code></div>
      <div><h3>Builders</h3><code>EmbedBuilder</code><code>ModalBuilder</code><code>ActionRowBuilder</code><code>ButtonBuilder</code><code>TextInputBuilder</code><code>Select menu builders</code><code>Radio/Checkbox builders</code></div>
      <div><h3>Platform</h3><code>DiscordRestClient</code><code>DiscordSentMessage</code><code>DiscordWebhook</code><code>LobbyMemberFlags</code><code>Application identity helpers</code></div>
      <div><h3>OAuth subpath</h3><code>OAuth2Builder</code><code>OAuthTokenStorage</code><code>OAuth2Scope</code><code>OAuth2ScopePresets</code><code>generateOAuthUrl</code><code>ensureValidToken</code></div>
      <div><h3>Database subpath</h3><code>MiniDatabase</code><code>MiniDatabaseBuilder</code><code>MiniDataBuilder</code></div>
      <div><h3>Webhook subpath</h3><code>WebhookEventRouter</code><code>WebhookEventEndpoint</code><code>verifyWebhookEventRequest</code><code>WebhookEventType</code></div>
      <div><h3>Legacy node subpath</h3><code>MiniInteraction</code><code>LegacyMiniInteractionAdapter</code></div>
      <div><h3>Utilities</h3><code>CDN helpers</code><code>Snowflake helpers</code><code>Localization helpers</code><code>Markdown formatting</code><code>Role metadata types</code></div>
    </div>
    <div class="next-steps">
      <h3>Keep building</h3>
      <a href="#/builder"><strong>Open the visual builder</strong><span>Prototype node-based interaction flows visually.</span></a>
      <a href="https://github.com/theminesastudios/mini-interactions" target="_blank" rel="noreferrer"><strong>Read the source</strong><span>Inspect implementation details and tests.</span></a>
    </div>`,
  },
];
