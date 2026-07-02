# System Design — Rent & Flatmate Finder

## Compatibility scoring design

Each tenant carries one profile (`preferred_location`, `budget_min`,
`budget_max`, `move_in_date`). Each listing carries `location`, `rent`, and
availability. Rather than scoring every listing against every tenant
up front (which scales as tenants × listings and mostly produces scores
nobody will ever read), scoring is **lazy and cached**: a score is computed
the first time a tenant browses and encounters a given listing, then stored
in `compatibility_scores` keyed on `(tenant_id, listing_id)` with a unique
constraint. Every subsequent browse for that pair reads the cached row
instead of recomputing — satisfying the "not recomputed on every request"
requirement while keeping the LLM cost bounded to actual pairs a tenant has
actually seen. If a tenant edits their profile, cached scores against their
old preferences go stale; a natural extension (not built here, to keep scope
tight) would be to invalidate scores for a tenant whenever their profile is
updated, or add a "recompute" affordance.

The score row stores a `source` column (`llm` or `rule_based`) so it's always
visible, including to the admin dashboard, which path actually produced any
given score — useful both for debugging and for tracking how often the
fallback kicks in.

## LLM integration and fallback

`llmService.computeCompatibility(tenantProfile, listing)` is the single entry
point. It builds the exact prompt specified in the brief, calls Anthropic's
Messages API with an 8-second timeout via `AbortController`, and expects a
JSON object shaped `{ score, explanation }`. Three things can go wrong here,
and all three are treated the same way: no API key configured, the HTTP call
itself failing (timeout, rate limit, network error), or the model returning
something that isn't valid JSON in the expected shape (checked explicitly —
score must be a number in [0, 100], explanation must be a string). Any of
these throws inside `callAnthropic`, which is caught by the wrapping
try/catch in `computeCompatibility`, and execution falls through to
`ruleBasedScore()`.

The fallback is deterministic rather than a second, cheaper model call,
because a rule-based function has no external dependency to fail — it's the
actual safety net, not just a cheaper LLM. It awards up to 60 points for
budget fit (full points if rent falls inside `[budget_min, budget_max]`,
linearly decreasing the further outside that range the rent sits) and up to
40 points for location fit (exact string match, partial/substring match, or
no match). This keeps the two scoring paths returning comparable, similarly
distributed numbers, so the frontend's "match score" stamp behaves
consistently regardless of which path produced it — the caller and the UI
never need to branch on `source`.

Because the LLM call happens synchronously inside the `GET /listings` request
(the first time a pair is seen), a slow or hanging LLM would block that
request without the timeout; the 8-second `AbortController` cap bounds worst-
case latency, and because scores are cached, the cost of a slow call is paid
at most once per tenant-listing pair, not on every page load.

## Chat implementation

Chat is deliberately gated behind `interests.status = 'accepted'` rather than
being open to any tenant-owner pair, matching the brief's flow. Socket.IO
handles the real-time transport: a connection-level middleware verifies the
JWT passed in the handshake `auth` payload before any events are processed,
so an unauthenticated socket can't join or send. On `chat:join`, the server
re-checks that the interest exists, is accepted, and that the connecting user
is either the tenant or the listing's owner, before adding the socket to a
room named `thread:<interestId>`. On `chat:message`, the same authorization
check runs again (sockets can reconnect or be reused across sessions, so this
isn't assumed from `join`), the message is persisted to the `messages` table
first, and only the persisted row — with its real `id` and `created_at` — is
broadcast to the room. This means a client refresh never loses messages: the
REST endpoint `GET /chat/threads/:id/messages` returns full history on load,
and the socket only carries the live delta after that.

## Notification flow

Two email triggers exist. When a tenant sends an interest, the owner is
emailed; if the compatibility score for that pair exceeds
`HIGH_MATCH_THRESHOLD` (default 80, configurable via `.env`), a distinctly
worded "high-match" email is sent instead of the generic one, so owners can
prioritize their inbox by match quality without opening the app. When an
owner accepts or declines, the tenant is emailed the decision. All three
paths go through a single `emailService.sendEmail()` function that attempts
SMTP delivery via Nodemailer if `SMTP_HOST`/`SMTP_USER` are configured, and
otherwise logs the would-be email to the console — so notification logic is
fully exercised and testable in local development without requiring a real
mail provider, and a misconfigured or down SMTP server degrades to a log
line instead of a failed request.
