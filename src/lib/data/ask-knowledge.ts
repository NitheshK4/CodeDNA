import type { AskResponse } from '@/lib/types/codedna';

export const SUGGESTED_QUESTIONS: string[] = [
  'What happens if I delete validateUser()?',
  'Why did we switch to JWT authentication?',
  'Explain the checkout request flow.',
  'Which modules changed most in the last six months?',
];

export const PRESET_ASK_RESPONSES: Record<string, AskResponse> = {
  validateuser: {
    id: 'ask-validate-user',
    query: 'What happens if I delete validateUser()?',
    createdAt: '2026-12-06T18:40:00Z',
    conclusion:
      'Deleting validateUser() in modules/auth/validation.ts will break 3 direct callers (AuthService registration, UserService account creation/profile updates, and POST /api/v1/auth/register) and transitively disrupt guest checkout conversion (POST /api/v1/checkout) and PATCH /api/v1/users/me.',
    confidence: 'High',
    confidenceNote:
      'All direct and transitive TypeScript import/call edges are statically resolved in the seeded AST graph, and 4 test suites explicitly import or exercise this symbol.',
    assertions: [
      {
        statement:
          'validateUser() (modules/auth/validation.ts:L18-L64) enforces email normalization, password entropy, and account eligibility checks.',
        evidenceType: 'documented',
      },
      {
        statement:
          'modules/users/user-service.ts (L77) and apps/api/routes/auth.routes.ts (L29) both import validateUser() directly.',
        evidenceType: 'inferred',
      },
      {
        statement:
          'Deleting the function causes guest-checkout account upgrades in modules/checkout/guest-upgrade.ts to fail transitively via UserService.createAccount().',
        evidenceType: 'inferred',
      },
      {
        statement:
          'No deprecation notice or replacement validator exists in repository history.',
        evidenceType: 'not_found',
      },
    ],
    reasoningSteps: [
      'Resolved symbol validateUser() to modules/auth/validation.ts (L18-L64), introduced in commit c41a09e (2025-04-12) and preserved during the JWT migration (e92b47c).',
      'Traversed incoming graph edges: modules/auth/auth-service.ts (registerWithPassword), modules/users/user-service.ts (createAccount, updateProfile), and apps/api/routes/auth.routes.ts (POST /api/v1/auth/register).',
      'Expanded 2-hop dependents: apps/api/routes/users.routes.ts (PATCH /api/v1/users/me) and modules/checkout/guest-upgrade.ts (convertGuestCheckout → POST /api/v1/checkout).',
      'Mapped affected database touchpoints (users, user_credentials) and 4 unit/integration test suites.',
    ],
    affectedComponents: [
      {
        name: 'modules/auth/auth-service.ts',
        moduleId: 'modules/auth',
        role: 'Direct caller in registerWithPassword()',
        href: '/architecture?module=modules%2Fauth',
      },
      {
        name: 'modules/users/user-service.ts',
        moduleId: 'modules/users',
        role: 'Direct caller in createAccount() & updateProfile()',
        href: '/architecture?module=modules%2Fusers',
      },
      {
        name: 'apps/api/routes/auth.routes.ts',
        moduleId: 'apps/api',
        role: 'POST /api/v1/auth/register route handler',
        href: '/architecture?module=apps%2Fapi',
      },
      {
        name: 'modules/checkout/guest-upgrade.ts',
        moduleId: 'modules/checkout',
        role: 'Transitive dependent via UserService.createAccount()',
        href: '/impact?target=validateUser&change=delete',
      },
    ],
    evidence: [
      {
        id: 'ev-val-file',
        title: 'modules/auth/validation.ts',
        kind: 'file',
        reference: 'modules/auth/validation.ts:L18-L64',
        snippet: 'export async function validateUser(input: UserValidationInput): Promise<ValidatedUserPayload>',
        evidenceType: 'documented',
        href: '/impact?target=validateUser&change=delete',
      },
      {
        id: 'ev-val-users',
        title: 'modules/users/user-service.ts',
        kind: 'file',
        reference: 'modules/users/user-service.ts:L77-L92',
        snippet: 'const validated = await validateUser({ email: dto.email, password: dto.password });',
        evidenceType: 'inferred',
        href: '/architecture?module=modules%2Fusers',
      },
      {
        id: 'ev-val-commit',
        title: 'Migrate auth verification from server sessions to stateless JWT',
        kind: 'commit',
        reference: 'e92b47c · 2026-02-04 · Elena Vance',
        snippet: 'Preserved validateUser() as the shared registration & credential gate while replacing session lookups.',
        evidenceType: 'documented',
        author: 'Elena Vance',
        date: '2026-02-04',
        href: '/timeline?commit=e92b47c',
      },
      {
        id: 'ev-val-test',
        title: 'tests/unit/auth/validation.test.ts',
        kind: 'file',
        reference: 'tests/unit/auth/validation.test.ts:L1-L88',
        snippet: '14 assertions covering email normalization, weak-password rejection, and duplicate checks.',
        evidenceType: 'inferred',
        href: '/impact?target=validateUser&change=delete',
      },
    ],
    retrievalTrace: [
      {
        method: 'Graph',
        used: true,
        hits: 7,
        latencyMs: 6,
        summary: 'Traversed 1-hop and 2-hop callers from validateUser() across modules/auth, modules/users, apps/api, and modules/checkout.',
      },
      {
        method: 'Keyword',
        used: true,
        hits: 5,
        latencyMs: 3,
        summary: 'Matched exact symbol references to validateUser in validation.ts, auth.routes.ts, and validation.test.ts.',
      },
      {
        method: 'Git history',
        used: true,
        hits: 2,
        latencyMs: 5,
        summary: 'Checked introduction in c41a09e and preservation during e92b47c.',
      },
      {
        method: 'Vector',
        used: false,
        hits: 0,
        latencyMs: 0,
        summary: 'Skipped in demo trace — exact AST symbol & graph traversal provided complete coverage.',
      },
    ],
  },
  jwt: {
    id: 'ask-jwt-migration',
    query: 'Why did we switch to JWT authentication?',
    createdAt: '2026-12-06T18:41:00Z',
    conclusion:
      'The team migrated from PostgreSQL-backed server sessions to asymmetric RS256 JWTs in February 2026 (ADR-002, commit e92b47c) to eliminate synchronous user_sessions database lookups on every API request, cutting auth middleware p99 latency from 18ms to 1.4ms.',
    confidence: 'High',
    confidenceNote:
      'Directly documented in ADR-002 and commit e92b47c, and corroborated by the subsequent ADR-003 refresh-token follow-up.',
    assertions: [
      {
        statement:
          'Every authenticated API call previously queried PostgreSQL user_sessions in apps/api middleware, adding ~18ms p99 overhead (ADR-002).',
        evidenceType: 'documented',
      },
      {
        statement:
          'RS256 asymmetric JWTs were chosen over HS256 and Redis-cached opaque sessions so downstream services can verify tokens locally via KMS-rotated public keys.',
        evidenceType: 'documented',
      },
      {
        statement:
          'Stateless 24h JWTs created a revocation gap, leading to ADR-003 / commit a74c903 (15m access JWT + rotating refresh tokens + Redis JTI blocklist).',
        evidenceType: 'documented',
      },
      {
        statement:
          'The JWT migration removed the direct database edge between apps/api auth middleware and infrastructure/database.',
        evidenceType: 'inferred',
      },
    ],
    reasoningSteps: [
      'Loaded ADR-002 ("Migrate auth from server sessions to JWT", 2026-02-04, Elena Vance) for context and rejected alternatives.',
      'Cross-referenced commit e92b47c (tag v2.0.0) showing introduction of modules/auth/jwt-verifier.ts and infrastructure/secrets.',
      'Linked follow-up commit a74c903 (2026-06-15, ADR-003) which resolved token revocation by adding 15m TTLs and Redis JTI checks.',
    ],
    affectedComponents: [
      {
        name: 'modules/auth/jwt-verifier.ts',
        moduleId: 'modules/auth',
        role: 'RS256 verification & Redis JTI check',
        href: '/architecture?module=modules%2Fauth',
      },
      {
        name: 'infrastructure/secrets',
        moduleId: 'infrastructure/secrets',
        role: 'Added in v2.0.0 for KMS JWKS rotation',
        href: '/architecture?module=infrastructure%2Fsecrets',
      },
      {
        name: 'apps/api',
        moduleId: 'apps/api',
        role: 'Dropped per-request user_sessions DB query',
        href: '/architecture?module=apps%2Fapi',
      },
    ],
    evidence: [
      {
        id: 'ev-jwt-adr',
        title: 'ADR-002: Migrate auth from server sessions to JWT',
        kind: 'adr',
        reference: 'ADR-002 · Accepted · 2026-02-04 · Elena Vance',
        snippet: 'Auth middleware p99 latency dropped from 18ms to 1.4ms by verifying RS256 signatures locally.',
        evidenceType: 'documented',
        author: 'Elena Vance',
        date: '2026-02-04',
        href: '/decisions?decision=adr-002',
      },
      {
        id: 'ev-jwt-commit',
        title: 'Migrate auth verification from server sessions to stateless JWT',
        kind: 'commit',
        reference: 'e92b47c · 2026-02-04 · Elena Vance',
        snippet: 'refactor(auth): replace PostgreSQL session-store lookups on API requests with RS256 JWT verification',
        evidenceType: 'documented',
        author: 'Elena Vance',
        date: '2026-02-04',
        href: '/timeline?commit=e92b47c',
      },
      {
        id: 'ev-jwt-adr3',
        title: 'ADR-003: Adopt rotating refresh tokens with Redis JTI revocation',
        kind: 'adr',
        reference: 'ADR-003 · Accepted · 2026-06-15 · Elena Vance',
        snippet: 'Shortened access JWT TTL to 15m and paired with 14d rotating refresh tokens.',
        evidenceType: 'documented',
        author: 'Elena Vance',
        date: '2026-06-15',
        href: '/decisions?decision=adr-003',
      },
    ],
    retrievalTrace: [
      {
        method: 'Vector',
        used: true,
        hits: 4,
        latencyMs: 9,
        summary: 'Matched semantic concepts "switch to JWT", "stateless sessions", and "auth latency" in ADR-002 & ADR-003.',
      },
      {
        method: 'Git history',
        used: true,
        hits: 3,
        latencyMs: 4,
        summary: 'Retrieved 3 auth milestones: c41a09e → e92b47c → a74c903.',
      },
      {
        method: 'Keyword',
        used: true,
        hits: 6,
        latencyMs: 2,
        summary: 'Matched JWT, RS256, and user_sessions across ADRs and commit messages.',
      },
      {
        method: 'Graph',
        used: true,
        hits: 3,
        latencyMs: 4,
        summary: 'Verified edge removal from apps/api → infrastructure/database for session reads.',
      },
    ],
  },
  checkout: {
    id: 'ask-checkout-flow',
    query: 'Explain the checkout request flow.',
    createdAt: '2026-12-06T18:42:00Z',
    conclusion:
      'POST /api/v1/checkout enters apps/api, delegates to CheckoutOrchestrator.submit() in modules/checkout, hydrates ephemeral state from Redis (infrastructure/cache), verifies identity via modules/auth, scores fraud risk in Python (modules/fraud), creates a pending order in PostgreSQL (modules/orders → infrastructure/database), and captures funds via Stripe (modules/payments).',
    confidence: 'High',
    confidenceNote:
      'Derived from statically traced API, call, and database edges across the 9 modules in the checkout path plus ADR-001 and commit f31c88d.',
    assertions: [
      {
        statement:
          'apps/api receives POST /api/v1/checkout and forwards the request with an idempotency key to CheckoutOrchestrator.submit() (modules/checkout/orchestrator.ts:L45-L162).',
        evidenceType: 'inferred',
      },
      {
        statement:
          'Ephemeral checkout drafts are hydrated and locked in Redis (infrastructure/cache) with a 15-minute TTL per ADR-001.',
        evidenceType: 'documented',
      },
      {
        statement:
          'CheckoutOrchestrator calls score_checkout_risk() in modules/fraud/scorer.py before submitting PaymentIntent capture to StripeGatewayAdapter.charge().',
        evidenceType: 'documented',
      },
      {
        statement:
          'Why the Python fraud timeout was fixed at 450ms (fail-open threshold 0.82) is not documented in any ADR.',
        evidenceType: 'not_found',
      },
    ],
    reasoningSteps: [
      'Stage 1 (API Entry): apps/api/routes/checkout.routes.ts validates JWT via modules/auth/jwt-verifier.ts and invokes CheckoutOrchestrator.submit().',
      'Stage 2 (Cache & Cart): modules/checkout hydrates session from RedisCacheClient.getSession() and snapshots cart items from modules/cart.',
      'Stage 3 (Risk & Order): Calls Python modules/fraud/scorer.py (score_checkout_risk) then persists order + inventory locks via OrderService.createOrder() → PostgresPool.transaction().',
      'Stage 4 (Payment & Webhook): StripeGatewayAdapter.charge() executes capture and writes payment_ledger; async Stripe webhooks call OrderService.markOrderPaid().',
    ],
    affectedComponents: [
      {
        name: 'apps/api',
        moduleId: 'apps/api',
        role: 'POST /api/v1/checkout gateway',
        href: '/architecture?flow=checkout',
      },
      {
        name: 'modules/checkout/orchestrator.ts',
        moduleId: 'modules/checkout',
        role: 'End-to-end checkout coordinator',
        href: '/architecture?flow=checkout&module=modules%2Fcheckout',
      },
      {
        name: 'infrastructure/cache/redis-client.ts',
        moduleId: 'infrastructure/cache',
        role: '15m TTL checkout session lock',
        href: '/architecture?module=infrastructure%2Fcache',
      },
      {
        name: 'modules/fraud/scorer.py',
        moduleId: 'modules/fraud',
        role: 'Pre-capture Python risk scoring',
        href: '/architecture?module=modules%2Ffraud',
      },
      {
        name: 'modules/orders + modules/payments',
        moduleId: 'modules/payments',
        role: 'Order persistence & Stripe capture',
        href: '/architecture?circular=true',
      },
    ],
    evidence: [
      {
        id: 'ev-co-orch',
        title: 'modules/checkout/orchestrator.ts',
        kind: 'file',
        reference: 'modules/checkout/orchestrator.ts:L45-L162',
        snippet: 'CheckoutOrchestrator.submit() hydrates Redis session, scores risk, creates order, and captures Stripe intent.',
        evidenceType: 'inferred',
        href: '/architecture?flow=checkout',
      },
      {
        id: 'ev-co-adr',
        title: 'ADR-001: Adopt Redis for checkout-session caching',
        kind: 'adr',
        reference: 'ADR-001 · Accepted · 2025-09-18 · Devon Brooks',
        snippet: 'Moved transient checkout session state from Postgres to Redis 15m TTL store.',
        evidenceType: 'documented',
        author: 'Devon Brooks',
        date: '2025-09-18',
        href: '/decisions?decision=adr-001',
      },
      {
        id: 'ev-co-commit',
        title: 'Integrate Python fraud scoring into CheckoutOrchestrator',
        kind: 'commit',
        reference: 'f31c88d · 2026-10-03 · Devon Brooks',
        snippet: 'feat(checkout): call modules/fraud score_checkout_risk() before Stripe capture',
        evidenceType: 'documented',
        author: 'Devon Brooks',
        date: '2026-10-03',
        href: '/timeline?commit=f31c88d',
      },
    ],
    retrievalTrace: [
      {
        method: 'Graph',
        used: true,
        hits: 9,
        latencyMs: 5,
        summary: 'Followed checkout flow edges from apps/api through Redis, fraud, orders, Postgres, and Stripe.',
      },
      {
        method: 'Keyword',
        used: true,
        hits: 4,
        latencyMs: 2,
        summary: 'Matched CheckoutOrchestrator.submit and POST /api/v1/checkout.',
      },
      {
        method: 'Git history',
        used: true,
        hits: 2,
        latencyMs: 4,
        summary: 'Pulled commit 8f3d21b (Redis caching) and f31c88d (fraud gate).',
      },
      {
        method: 'Vector',
        used: true,
        hits: 2,
        latencyMs: 8,
        summary: 'Retrieved ADR-001 checkout-session caching context.',
      },
    ],
  },
  churn: {
    id: 'ask-most-changed',
    query: 'Which modules changed most in the last six months?',
    createdAt: '2026-12-06T18:43:00Z',
    conclusion:
      'Over the recent 90-day/six-month window, modules/auth (51 commits), modules/checkout (47 commits), apps/api (42 commits), modules/orders (38 commits), and modules/payments (34 commits) accounted for the highest churn—driven by rotating refresh tokens (a74c903), Stripe webhook idempotency (91f2e08), and fraud scoring integration (f31c88d).',
    confidence: 'High',
    confidenceNote:
      'Computed deterministically from seeded module commit counts and the June–October 2026 commit log.',
    assertions: [
      {
        statement:
          'modules/auth leads the repository with 51 commits in the 90-day/recent window, anchored by refresh token rotation (a74c903).',
        evidenceType: 'inferred',
      },
      {
        statement:
          'modules/checkout (47 commits) and apps/api (42 commits) changed heavily due to checkout orchestration and fraud integration (f31c88d).',
        evidenceType: 'inferred',
      },
      {
        statement:
          'modules/orders (38 commits) and modules/payments (34 commits) co-changed on refund and webhook idempotency work (91f2e08), deepening their circular coupling.',
        evidenceType: 'documented',
      },
    ],
    reasoningSteps: [
      'Aggregated commitCount90d across all 31 seeded modules in acme/commerce-api.',
      'Ranked top 5 modules: modules/auth (51), modules/checkout (47), apps/api (42), modules/orders (38), modules/payments (34).',
      'Correlated churn spikes with commits a74c903 (2026-06-15), 91f2e08 (2026-08-22), and f31c88d (2026-10-03).',
    ],
    affectedComponents: [
      {
        name: 'modules/auth',
        moduleId: 'modules/auth',
        role: '51 commits · Identity & refresh tokens',
        href: '/timeline?category=auth',
      },
      {
        name: 'modules/checkout',
        moduleId: 'modules/checkout',
        role: '47 commits · Fraud gate & orchestration',
        href: '/architecture?module=modules%2Fcheckout',
      },
      {
        name: 'apps/api',
        moduleId: 'apps/api',
        role: '42 commits · Auth & checkout endpoints',
        href: '/architecture?module=apps%2Fapi',
      },
      {
        name: 'modules/orders',
        moduleId: 'modules/orders',
        role: '38 commits · Order state & webhook callbacks',
        href: '/architecture?circular=true',
      },
      {
        name: 'modules/payments',
        moduleId: 'modules/payments',
        role: '34 commits · Stripe idempotency hardening',
        href: '/timeline?commit=91f2e08',
      },
    ],
    evidence: [
      {
        id: 'ev-churn-a74',
        title: 'Add rotating refresh tokens & Redis JTI revocation list',
        kind: 'commit',
        reference: 'a74c903 · 2026-06-15 · Elena Vance',
        snippet: 'Touched 7 files across modules/auth, apps/api, infrastructure/cache, and SQL migrations.',
        evidenceType: 'documented',
        author: 'Elena Vance',
        date: '2026-06-15',
        href: '/timeline?commit=a74c903',
      },
      {
        id: 'ev-churn-91f',
        title: 'Harden Stripe webhook idempotency & add refund callback',
        kind: 'commit',
        reference: '91f2e08 · 2026-08-22 · Priya Nair',
        snippet: 'Co-modified modules/payments and modules/orders, introducing the webhook cycle.',
        evidenceType: 'documented',
        author: 'Priya Nair',
        date: '2026-08-22',
        href: '/timeline?commit=91f2e08',
      },
      {
        id: 'ev-churn-f31',
        title: 'Integrate Python fraud scoring into CheckoutOrchestrator',
        kind: 'commit',
        reference: 'f31c88d · 2026-10-03 · Devon Brooks',
        snippet: 'Modified modules/checkout/orchestrator.ts and modules/fraud/scorer.py.',
        evidenceType: 'documented',
        author: 'Devon Brooks',
        date: '2026-10-03',
        href: '/timeline?commit=f31c88d',
      },
    ],
    retrievalTrace: [
      {
        method: 'Git history',
        used: true,
        hits: 8,
        latencyMs: 5,
        summary: 'Ranked module commit frequencies across the seeded commit history.',
      },
      {
        method: 'Graph',
        used: true,
        hits: 4,
        latencyMs: 3,
        summary: 'Identified co-change coupling between modules/orders and modules/payments.',
      },
      {
        method: 'Keyword',
        used: false,
        hits: 0,
        latencyMs: 0,
        summary: 'Not required for quantitative commit aggregation.',
      },
      {
        method: 'Vector',
        used: false,
        hits: 0,
        latencyMs: 0,
        summary: 'Skipped in demo trace — deterministic commit metrics answered directly.',
      },
    ],
  },
};
