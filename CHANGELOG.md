# Changelog

## Unreleased

## 0.20.0

### Changed
- `mini-interactions/devin`: new session messages are mirrored as individual Discord messages in the channel/thread instead of a transcript digest inside the status container. Messages already in the session when bridging starts are treated as context and never flood the thread; mirroring is capped at 10 messages per sync. The status container drops its transcript block and is reposted after freshly mirrored messages so the action buttons stay at the bottom of the thread. `DevinBridgeState` gains `mirroredCount` — stores with typed columns need a nullable integer column.

## 0.19.1

### Fixed
- The npm publish workflow publishes directly instead of using npm staged publishing, removing the manual acceptance step for every release.

## 0.19.0

### Added
- `mini-interactions/devin`: the session status message renders as a Components V2 container — accent-colored (yellow when Devin waits for input) with the transcript capped to the last two exchanges instead of a growing markdown blob.
- Decision answering moved into the reply modal: pending yes/no or multiple-choice questions appear as a select menu next to the paragraph input, and the modal gains a file upload — attachments are re-uploaded through the Devin attachments API (`DevinClient.uploadAttachment`) and linked into the session message. `handleReplyModal` takes structured `{text, decision, files}` input.

### Fixed
- `DiscordRestClient` and `DevinClient` no longer invoke the global `fetch` as a method reference: Cloudflare Workers rejects the wrong-`this` call with "Illegal invocation", which broke every API call in workerd.
- Command option choice names are validated as user-facing labels (up to 100 characters) instead of the command-name regex, which rejected any label with spaces or punctuation.

## 0.18.0

### Added
- `mini-interactions/devin`: Devin cloud session bridging into Discord. `DevinClient` is a Fetch-only v3 API client (create/get/terminate sessions, cursor-paged messages, replies); `DevinDiscordBridge` renders a compact status message with Open/Reply/Refresh/Stop buttons, edits it on hash change during polling (`syncSession`/`syncAll`), appends Yes/No buttons or a select menu when Devin's latest message asks for a decision, and routes component/modal interactions back into the session with per-owner enforcement. `createFreeCloudSession` uses the experimental internal Teams Free mode id and best-effort terminates + throws `DevinPaidSessionRefusalError` when creation resolves to a documented billed mode. `createAsUserId` passes through the v3 `create_as_user_id` impersonation field so sessions run under a specific Devin user and their per-member free quota.
- `mini-interactions/links`: shared-storage `MiniLinkPool` records with consent-gated, read-only access grants between cooperating apps, including approval, decline, revocation, and a memory storage adapter for tests/local development.
- `mini-interactions/github`: Fetch-only GitHub OAuth helpers plus typed REST/GraphQL clients for repositories, webhook configuration, milestones, issues, pull requests, Projects v2, and Actions/CI-CD operations. `ensureRepositoryWebhook` makes Discord-driven automation setup idempotent.
- `createGitHubWebhooks`: signature-verified inbound GitHub webhook endpoints with chainable typed handlers for pushes, issues, milestones, pull requests, releases, checks, and workflow runs/jobs, plus action filtering, `waitUntil`, and delivery-id context for idempotent Discord reactions.

## 0.17.0

### Added
- Positional file-module factories: `command(data, handler)`, `userCommand`, `messageCommand`, `entryPointCommand`, `component(customId, handler)`, and `modal(customId, handler)`. The object-shaped `define*` helpers remain supported.

### Fixed
- Deferred initial responses are returned before slow handlers finish; immediate deferred edits collapse into one initial response, and later edits use the interaction webhook after the initial response can flush.
- Interaction follow-ups preserve the `ephemeral: true` convenience flag while regular channel/webhook messages still reject ephemeral flags.
- The manifest generator fails for explicitly configured unreadable module directories instead of producing an empty manifest that could overwrite deployed commands.
- Invalid legacy command modules no longer prevent unrelated component or modal dispatch.
- Duplicate exact component registrations keep the first handler, matching the legacy adapter.
- Empty `flags: []` arrays are omitted from serialized message payloads.

## 0.16.0

### Added
- `MiniBot.modules()` and `commandModule()` register file-based command/component/modal modules while preserving builder payloads for `syncCommands()`.
- `mini-interactions generate` CLI scans `src/commands`, `src/components`, and `src/modals` and writes a static `src/mini-interactions.generated.ts` manifest that works in edge/serverless bundles.
- `defineCommand`, `defineUserCommand`, `defineMessageCommand`, `defineEntryPointCommand`, `defineComponent`, and `defineModal` identity helpers for fully typed file-based modules.

## 0.15.0

### Added
- `createBot`/`MiniBot`: one-line Fetch API bot runtime with signed interaction handling, typed command/component/modal/autocomplete registration, builder-backed `syncCommands()`, runtime environment credential resolution, and Node 20+/Bun edge-compatible helpers.
- Subpath modules: `mini-interactions/database`, `mini-interactions/oauth2`, `mini-interactions/webhooks`, and `mini-interactions/node` replace the previous all-in-one export surface while keeping optional integrations out of the edge-safe core.
- `ephemeral: true` convenience flag on interaction message helpers.
- **Lobbies & Linked Channels**: `DiscordRestClient.createLobby`, `createOrJoinLobby`, `getLobby`, `modifyLobby`, `deleteLobby`, `addLobbyMember`, `bulkUpdateLobbyMembers`, `removeLobbyMember`, `linkChannelToLobby`, `unlinkChannelFromLobby`, `sendLobbyMessage`, `getLobbyMessages`, `createLobbyChannelInviteForSelf` and `createLobbyChannelInviteForUser`. User-scoped calls (channel linking, lobby messages, self-invites, create-or-join) take a Bearer user token with the `sdk.social_layer` scope instead of the bot token.
- `src/lobby/Lobby.ts` with lobby/member/message types, `LobbyMemberFlags.CanLinkLobby`, `LOBBY_LIMITS`, the documented `LOBBY_DEVELOPMENT_RATE_LIMITS` (channel linking is capped at 20 calls per 2 hours in development), and `canLinkLobby` / `linkedChannelId` / `metadataLength` helpers.
- **Webhook Events** support: `WebhookEventRouter` (per-event handlers with a typed `event.data`, `onAny` fallback, middleware and an error hook), `WebhookEventEndpoint` implementing Discord's documented ack contract (`204` acked, `401` bad signature, `400` unparseable, `500` handler failure) with a Fetch-API `handleFetch` helper and an optional `waitUntil` hand-off, `verifyWebhookEventRequest` for Ed25519 verification, and typed payloads for all 12 event names — `APPLICATION_*`, `ENTITLEMENT_*`, `LOBBY_MESSAGE_*` and `GAME_DIRECT_MESSAGE_*`, including the Social SDK lobby message and provisional-DM message shapes.
- **Game Stats Widgets** support via the Application Identity Profile API: `DiscordRestClient.updateIdentityProfile`, `getIdentityProfile`, `listIdentitiesByUserId`, `listIdentitiesByExternalId`, `deleteIdentity`, plus a validating `sendGameStats` helper whose `mode: 'merge'` reads first so stats you omit survive Discord's replace-on-PATCH semantics.
- `src/identity/ApplicationIdentityProfile.ts`: typed primary and dynamic profile fields, Discord's documented limits (10 KB serialized `data`, 30 dynamic fields, 100-character string values), client-side validation that throws `ApplicationIdentityProfileError` with a machine-readable `code`, and `isPublicMediaUrl` for widget media the unfurler cannot reach.
- **OAuth2Builder** with a fully typed, JSDoc'd scope registry: all 32 Discord scopes as `OAuth2Scope`, per-scope `OAuth2ScopeMetadata`/`OAuth2ScopeDescriptions` copy for rendering a consent screen, `OAuth2ScopeCategories`, `OAuth2ScopePresets` (including the Social SDK's presence and communication sets), `RestrictedOAuth2Scopes`, and a fluent builder that validates the scope/grant combination before a user ever sees a broken consent screen. Token operations (`exchangeCode`, `refresh`, `clientCredentials`, `revokeToken`, `getAuthorizationInfo`) are typed (`OAuth2TokenResponse`, `OAuth2AuthorizationInfo`) and throw `OAuth2BuilderError` / `OAuth2RequestError` with machine-readable `code`/`error` fields.

### Fixed
- Exact component routing now uses constant-time map lookup, glob matchers are pre-sorted, regex matchers cannot leak `lastIndex` state, and same-named commands can coexist across application command types.
- Legacy adapter response state is cleaned after dispatch; OAuth callbacks reject missing/mismatched state; autocomplete preserves numeric focused values.
- Core interaction verification no longer depends on Node's `Buffer`, and the REST client no longer imports Node-only timer primitives.
- `DiscordRestClient` throws `DiscordRestApiError` for non-2xx responses, exposing `status`, `method`, `path` and `body`. The message format is unchanged, so existing logging keeps working while callers can branch on the status.
- `sendGameStats` no longer issues any request when there is no `username`, `primary` or `dynamic` — an empty PATCH previously created the Application Identity record as a side effect, and merge mode spent an extra GET.
- `DiscordRestClient` no longer sends `Content-Type: application/json` on requests without a body, which some strict servers and proxies reject.
- `isPublicMediaUrl` rejects trailing-dot FQDNs (`localhost.`) and IPv6 link-local/unique-local literals (`[fe80::…]`, `[fd00::…]`) that Discord's unfurler cannot reach.

### Removed
- The `template/` starter app.

### Breaking changes
- Package renamed from `@minesa-org/mini-interaction` to `mini-interactions`; optional database, OAuth2, webhook-event, and legacy Node adapter APIs moved to subpath exports.
- The repository toolchain now uses Bun (`bun install`, `bun test`, `bun run build`); the published runtime remains compatible with Node 20+.
- `@vercel/functions` is optional and required only when importing `mini-interactions/node`; `mongodb` remains optional and required only when importing `mini-interactions/database`.

## 0.9.0 - 2026-08-24
### Added
- Bucket-aware rate limiting in `DiscordRestClient`: learns `X-RateLimit-*` budgets per route, waits for bucket resets before spending calls, and honours `retry_after` from 429 bodies.
- Snowflake utilities: `snowflakeToTimestamp`, `snowflakeToDate`, `isValidSnowflake`, `DISCORD_EPOCH`.
- Localisation helpers: `createLocalizationMap` (fully typed against Discord locales), `mergeLocalizationMaps`, and `resolveLocalization` with exact → base-language → default fallback.
- CI workflow (typecheck + tests + build on Node 20/22) and an npm publish workflow triggered by version tags.
### Added
- Guild basics: `fetchGuild` (with counts), `listGuildChannels`.
- Members & moderation: `fetchMember`, `listMembers`, `kickMember`, `banMember`/`unbanMember`, `listBans`, `editMember`, `timeoutMember`.
- Roles: `listRoles`, `createRole`, `editRole`, `deleteRole`, `reorderRoles`, `addRoleToMember`, `removeRoleFromMember`.
- Emoji & stickers: `listGuildEmojis`, `fetchGuildEmoji`, `createGuildEmoji`, `editGuildEmoji`, `deleteGuildEmoji`, `listGuildStickers`, `fetchSticker`, `deleteGuildSticker`.
- Webhooks management: `listChannelWebhooks`, `listGuildWebhooks`, `createWebhook`, `fetchWebhook`, `fetchWebhookWithToken`, `editWebhook`, `deleteWebhook`.
- Monetization: `listSKUs`, `listEntitlements`, `consumeEntitlement`.
- Command permissions: `getCommandPermissions`, `setCommandPermissions`.
### Added
- Message reads & bulk operations: `fetchMessage`, `fetchMessages` (before/after/around pagination), `bulkDeleteMessages` (2–100).
- Typing & reaction management: `triggerTyping`, `fetchReactors`, `removeOwnReaction`, `removeUserReaction`, `removeAllReactions`, `removeAllReactionsForEmoji`.
- Channel endpoints: `fetchChannel`, `editChannel` (incl. thread archive/lock), `deleteChannel`, `followAnnouncementChannel`.
- Polls: `poll` option on all message sends, `endPoll`, and `fetchPollAnswerVoters`.
- CDN URL builders: `avatarURL`, `defaultAvatarURL`, `userBannerURL`, `guildIconURL`, `guildBannerURL`, `guildSplashURL`, `emojiURL`, `stickerURL`, `attachmentURL`.
### Added
- **Router v2** (`InteractionRouter`): handlers now receive wrapped interactions with option resolvers and reply helpers; context menus and Primary Entry Point commands route via `onUserCommand`, `onMessageCommand` and `onEntryPointCommand`.
- Autocomplete support: `router.onAutocomplete()` with `AutocompleteContext` (`getFocusedOption()`, `respond(choices)` producing the `type: 8` response).
- Pattern-based component custom ids: glob prefixes (`config:*`, longest match wins) and regex matchers, with exact ids taking priority.
- Router middleware (`router.use`) and error hooks (`router.onError`), plus a fallback handler (`router.onFallback`).
- Modal submit getters for new form components: `getRadioGroupValue`, `getCheckboxGroupValues`, `getCheckboxValue`, `getFileUploadValues`.
- Follow-up deletion: `rest.deleteOriginal`/`deleteFollowup` and `ctx.deleteOriginal()`/`ctx.deleteFollowup()`.
- `MIGRATION.md` covering legacy-to-modern stack migration and v0.5+ breaking changes.

## 0.5.0 - 2026-08-24

### Breaking changes

- Reworked interaction architecture around `core/http`, `core/interactions`, `router`, and `compat` modules.
- Builder validation now throws hard `ValidationError` for out-of-spec payloads.
- `ModalBuilder` no longer auto-wraps arbitrary components into action rows; top-level components must be ActionRow, TextDisplay or Label.
- Radio/checkbox contracts now match Discord's real components: RadioGroup (type 21), CheckboxGroup (type 22) and Checkbox (type 23). The previous `2001`/`2002` type values were invalid and rejected by the API.
- `CheckboxBuilder` now builds the single-checkbox component (`custom_id` + `default` only). The former options-array model moved to the new `CheckboxGroupBuilder` (options 2-10, `min_values`/`max_values`).

### Added

- Discord markdown helpers: `bold`, `italic`, `underline`, `strikethrough`, `inlineCode`, `codeBlock`, `blockQuote`, `multilineBlockQuote`, `spoiler`, `subtext`, `heading`, `bulletList`, `numberedList`, `maskLink`, `timestamp`, `userMention`, `roleMention`, `channelMention`, `slashCommandMention` and `escapeMarkdown`.
- `DiscordRestClient.createThread` for creating threads directly in a channel (forum/standalone threads) alongside the existing message-based `startThread`.
- `DiscordRestClient.editMessage`, `deleteMessage`, `pinMessage`, `unpinMessage`, `crosspostMessage` and `sendWebhookMessage` convenience methods.
- `DiscordSentMessage.edit`, `delete`, `reply` (with `message_reference` support), `pin`, `unpin` and `crosspost` helpers.
- `DiscordWebhook.edit` and `DiscordWebhook.delete` for webhook-sent messages.
- Reply support via `messageReference` on all message send options.
- `DiscordRestClient` with retry + rate-limit behavior.
- `InteractionContext` lifecycle helpers for reply/defer/showModal/edit/followUp.
- `InteractionRouter` command/component/modal dispatch.
- Architecture docs.

### Fixed

- `RadioBuilder` now enforces Discord's 2-10 option limit and no longer serialises `disabled`, which is not accepted on modal radio groups. Option emoji was dropped per the component spec.
- Modal select menus (`Modal*SelectMenuBuilder`) no longer serialise `disabled` (not valid in modals) and validate `placeholder` against the 150-character limit; message-side select builders gained the same placeholder check.
- `COMPONENTS_V2_TYPES` detection now only contains real message Components V2 types (Section, TextDisplay, Thumbnail, MediaGallery, File, Separator, Container); modal-only Label/FileUpload/RadioGroup/CheckboxGroup were removed from message V2 detection.
- Sending a Components V2 message with `content`, `embeds` or `sticker_ids` now throws instead of producing an API error.
