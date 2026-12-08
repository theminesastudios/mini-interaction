# Architecture

## Module layout

- `src` root → `mini-interactions`: edge-safe interaction runtime, `createBot`, router, interaction wrappers, command/message builders, REST client, lobbies, and identity profiles.
- `src/database` → `mini-interactions/database`: optional MongoDB-backed document storage.
- `src/oauth2` → `mini-interactions/oauth2`: OAuth2 URL builder, typed scopes, token flows, and structural token storage.
- `src/github` → `mini-interactions/github`: GitHub OAuth flow helpers, signature-verified inbound webhook routing, and Fetch-only REST/GraphQL clients for issues, pull requests, Projects v2, and Actions/CI-CD.
- `src/links` → `mini-interactions/links`: shared-storage records and consent-gated read grants for cooperating apps.
- `src/webhooks` → `mini-interactions/webhooks`: signed webhook event verification, typed routing, and Fetch endpoints.
- `src/node` → `mini-interactions/node`: legacy Node/Vercel filesystem-discovery adapter.

## Dependency rules

- The core package must stay edge-safe: no Node filesystem, `Buffer`, Node-only crypto, MongoDB, or Vercel-specific imports.
- Feature modules must not create dependency cycles. Shared behavior is either duplicated only when trivial or expressed through structural TypeScript contracts.
- `src/node` is the only compatibility/platform-integration module and may use core internals, Node, and the optional Vercel helper peer.

## Runtime lifecycle

1. `MiniBot.fetch` reads the raw body and verifies Discord's Ed25519 signature before parsing.
2. Ping interactions are answered immediately.
3. `InteractionRouter` dispatches typed command, component, modal, and autocomplete handlers.
4. Interaction wrappers capture the initial response; when a REST client is available, deferred edits and follow-ups use interaction token webhook routes.
5. Commands registered with builders can be synchronized with Discord through `syncCommands()`.

## Validation and safety

- Builders validate Discord constraints at `toJSON()` time.
- Components V2 responses reject invalid combinations with legacy content fields.
- Webhook event endpoints always verify signatures before invoking application handlers.
- Radio/checkbox modal components follow Discord's official component types and constraints.
