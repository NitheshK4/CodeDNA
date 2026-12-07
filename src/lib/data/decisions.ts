import type { DecisionRecord, UndocumentedDecision } from '@/lib/types/codedna';

export const SEED_DECISIONS: DecisionRecord[] = [
  {
    id: 'adr-001',
    code: 'ADR-001',
    title: 'Adopt Redis for checkout-session caching',
    status: 'Accepted',
    date: '2025-09-18',
    owner: 'Devon Brooks',
    evidenceQuality: 'High',
    relatedModules: ['infrastructure/cache', 'modules/checkout', 'modules/cart', 'infrastructure/database'],
    relatedFiles: [
      'infrastructure/cache/redis-client.ts',
      'modules/checkout/orchestrator.ts',
      'modules/cart/cart-service.ts',
      'tests/unit/cache/redis-session.test.ts',
    ],
    context:
      'During promotional traffic spikes, ephemeral checkout drafts and cart mutations generated 38% of primary PostgreSQL write IOPS, causing lock contention against committed order transactions.',
    documentedRationale:
      'Storing short-lived checkout sessions in Redis with a 15-minute sliding TTL eliminates transient Postgres row churn, keeps p95 checkout hydration under 4ms, and isolates abandoned carts from relational ACID storage.',
    alternativesConsidered: [
      {
        option: 'PostgreSQL UNLOGGED tables',
        pros: 'No additional infrastructure component to operate.',
        cons: 'Still consumes Postgres connection pool slots and requires periodic vacuum/cleanup sweeps.',
        rejectedReason: 'Failed load test isolation goals at 2,000 req/s in tests/load/checkout_burst.py.',
      },
      {
        option: 'Signed client-side checkout cookies',
        pros: 'Zero server state for drafts.',
        cons: 'Cannot enforce server-side promo lock or inventory reservation hashes reliably.',
        rejectedReason: 'Security and payload-size limits made client-only state untenable.',
      },
    ],
    consequences: [
      'Added infrastructure/cache as a Tier-1 runtime dependency for checkout and later JWT revocation.',
      'Checkout drafts expire automatically after 15 minutes; committed orders still write durably to PostgreSQL.',
      'Requires Redis Sentinel/Cluster failover monitoring in production.',
    ],
    laterRelatedCommits: ['8f3d21b', 'a74c903', 'f31c88d'],
    timelineHighlightId: '8f3d21b',
  },
  {
    id: 'adr-002',
    code: 'ADR-002',
    title: 'Migrate auth from server sessions to JWT',
    status: 'Accepted',
    date: '2026-02-04',
    owner: 'Elena Vance',
    evidenceQuality: 'High',
    relatedModules: ['modules/auth', 'apps/api', 'modules/users', 'infrastructure/secrets', 'infrastructure/database'],
    relatedFiles: [
      'modules/auth/jwt-verifier.ts',
      'modules/auth/auth-service.ts',
      'modules/auth/validation.ts',
      'apps/api/routes/auth.routes.ts',
      'infrastructure/secrets/jwt-keys.ts',
    ],
    context:
      'Every authenticated API call previously queried the PostgreSQL user_sessions table in apps/api middleware, adding ~18ms p99 overhead and coupling service scaling to database read capacity.',
    documentedRationale:
      'Adopting RS256-signed JWT access tokens allows apps/api and downstream services to verify caller identity and scopes locally via KMS-rotated public keys without a database round-trip per request.',
    alternativesConsidered: [
      {
        option: 'Keep opaque session IDs cached in Redis',
        pros: 'Instant single-session logout without token expiry delay.',
        cons: 'Still requires a network hop to Redis on 100% of API requests and ties regional read replicas to session store.',
        rejectedReason: 'Wanted local signature verification for API gateway and future Python microservices.',
      },
      {
        option: 'HS256 symmetric JWT secret',
        pros: 'Simpler key configuration.',
        cons: 'Any verifying service holds the signing secret and could mint tokens.',
        rejectedReason: 'Rejected on least-privilege security grounds in favor of asymmetric RS256.',
      },
    ],
    consequences: [
      'Auth middleware p99 latency dropped from 18ms to 1.4ms.',
      'Created an immediate revocation trade-off that necessitated ADR-003 (short-lived access tokens + refresh token rotation).',
      'Preserved validateUser() in modules/auth/validation.ts for registration and profile validation.',
    ],
    laterRelatedCommits: ['e92b47c', 'a74c903'],
    timelineHighlightId: 'e92b47c',
  },
  {
    id: 'adr-003',
    code: 'ADR-003',
    title: 'Adopt rotating refresh tokens with Redis JTI revocation',
    status: 'Accepted',
    date: '2026-06-15',
    owner: 'Elena Vance',
    evidenceQuality: 'High',
    relatedModules: ['modules/auth', 'apps/api', 'infrastructure/cache', 'infrastructure/secrets', 'infrastructure/database', 'scripts/migrations'],
    relatedFiles: [
      'modules/auth/refresh-token.ts',
      'modules/auth/jwt-verifier.ts',
      'scripts/migrations/008_refresh_tokens.sql',
      'tests/integration/auth-refresh.spec.ts',
    ],
    context:
      'Following ADR-002, 24-hour stateless JWTs could not be revoked promptly after password resets or suspected token theft.',
    documentedRationale:
      'Reduce access JWT TTL to 15 minutes and issue 14-day single-use rotating refresh tokens persisted in PostgreSQL refresh_tokens, paired with a Redis JTI revocation set for compromised access tokens.',
    alternativesConsidered: [
      {
        option: 'Shorten JWT TTL to 15m without refresh tokens',
        pros: 'Zero state required.',
        cons: 'Forces customers to re-authenticate every 15 minutes, breaking mobile and checkout flows.',
        rejectedReason: 'Unacceptable customer UX impact.',
      },
    ],
    consequences: [
      'Reuse of a rotated refresh token automatically revokes the entire token family.',
      'verifyAccessToken() performs a fast Redis JTI lookup (fail-open configurable) alongside signature verification.',
    ],
    laterRelatedCommits: ['a74c903'],
    timelineHighlightId: 'a74c903',
  },
  {
    id: 'adr-004',
    code: 'ADR-004',
    title: 'Idempotent Stripe payment ledger & pre-capture fraud gate',
    status: 'Needs Review',
    date: '2026-08-22',
    owner: 'Priya Nair',
    evidenceQuality: 'Medium',
    relatedModules: ['modules/payments', 'modules/orders', 'modules/checkout', 'modules/fraud'],
    relatedFiles: [
      'modules/payments/stripe-adapter.ts',
      'modules/payments/webhook-handler.ts',
      'modules/orders/order-service.ts',
      'modules/checkout/orchestrator.ts',
    ],
    context:
      'Stripe webhook retries and concurrent checkout clicks previously risked double captures or out-of-order order status updates.',
    documentedRationale:
      'Enforce deterministic idempotency keys in payment_ledger and gate payment capture on synchronous fraud scoring.',
    alternativesConsidered: [
      {
        option: 'Outbox-driven async event bus between payments and orders',
        pros: 'Avoids circular module imports.',
        cons: 'Higher initial latency before order confirmation UI receives paid status.',
        rejectedReason: 'Deferred in favor of direct OrderService.markOrderPaid() call; now flagged for cycle cleanup.',
      },
    ],
    consequences: [
      'Eliminated duplicate Stripe charges in production.',
      'Left a circular dependency between modules/orders and modules/payments that is marked Needs Review.',
    ],
    laterRelatedCommits: ['91f2e08', 'f31c88d'],
    timelineHighlightId: '91f2e08',
  },
  {
    id: 'adr-005',
    code: 'ADR-005',
    title: 'Use PostgreSQL transactional locks for inventory allocation',
    status: 'Accepted',
    date: '2025-06-02',
    owner: 'Hannah Cho',
    evidenceQuality: 'High',
    relatedModules: ['modules/inventory', 'modules/orders', 'infrastructure/database'],
    relatedFiles: [
      'modules/inventory/inventory-service.ts',
      'modules/orders/order-service.ts',
      'tests/integration/inventory-locks.spec.ts',
    ],
    context:
      'Concurrent checkouts for limited-stock SKUs caused overselling when inventory checks ran outside the order transaction.',
    documentedRationale:
      'Acquire SELECT ... FOR UPDATE row locks on inventory_levels within the same PostgresPool.transaction() boundary as OrderService.createOrder().',
    alternativesConsidered: [
      {
        option: 'Optimistic version column retries',
        pros: 'Lower lock hold time under low contention.',
        cons: 'High retry storm rate during flash-sale SKU drops.',
        rejectedReason: 'Pessimistic row locking proved simpler and predictable under burst tests.',
      },
    ],
    consequences: [
      'Zero oversell incidents since deployment.',
      'Requires keeping external network calls (like Stripe capture) outside the inventory lock transaction.',
    ],
    laterRelatedCommits: ['b58e12a'],
  },
];

export const SEED_UNDOCUMENTED_DECISIONS: UndocumentedDecision[] = [
  {
    id: 'undoc-error-envelope',
    title: 'Shared AppError taxonomy across domain modules',
    detectedFrom: 'Inferred from commit d12a77c + 14 import edges to packages/shared-errors',
    confidence: 'Medium',
    affectedModules: ['packages/shared-errors', 'apps/api', 'modules/auth', 'modules/orders', 'modules/payments'],
    observedPattern:
      'All TypeScript domain services throw subclasses of AppError (ValidationError, UnauthorizedError) rather than raw Error or HTTP status codes, and Fastify error middleware serializes errorCode + statusCode.',
    inferredRationale:
      'Appears intended to decouple domain logic from HTTP status codes while ensuring uniform client error payloads.',
    gapWarning:
      'No ADR documents whether 5xx vs 4xx retryability flags or i18n error keys are required for new modules.',
    relatedFiles: ['packages/shared-errors/app-error.ts', 'apps/api/middleware/error-handler.ts'],
  },
  {
    id: 'undoc-fraud-fail-open',
    title: 'Synchronous Python fraud check timeout & score threshold (0.82)',
    detectedFrom: 'Inferred from modules/checkout/orchestrator.ts & modules/fraud/scorer.py',
    confidence: 'Low',
    affectedModules: ['modules/checkout', 'modules/fraud'],
    observedPattern:
      'CheckoutOrchestrator enforces a hardcoded 450ms timeout on score_checkout_risk() and blocks checkouts scoring >= 0.82, while silently logging timeouts.',
    inferredRationale:
      'Likely tuned to protect checkout conversion if the Python risk scorer degrades.',
    gapWarning:
      'Threshold rationale, false-positive SLA, and fail-open behavior are undocumented and modules/fraud currently has no owner.',
    relatedFiles: ['modules/checkout/orchestrator.ts', 'modules/fraud/scorer.py'],
  },
  {
    id: 'undoc-python-analytics-split',
    title: 'Python runtime boundary reserved for ML/analytics pipelines',
    detectedFrom: 'Inferred from repository language distribution (21% Python across analytics/* & modules/fraud)',
    confidence: 'Medium',
    affectedModules: ['modules/fraud', 'analytics/reconciliation', 'analytics/ltv-pipeline', 'analytics/feature-store'],
    observedPattern:
      'TypeScript owns all customer-facing APIs and transactional state; Python is strictly isolated to fraud scoring, reconciliation, and batch analytics.',
    inferredRationale:
      'Leverages Python numerical/ML tooling without splitting transactional TypeScript domain logic.',
    gapWarning:
      'No formal ADR defines IPC contract standards (HTTP vs queue) between TypeScript and Python modules.',
    relatedFiles: ['modules/fraud/scorer.py', 'analytics/reconciliation/reconcile.py'],
  },
];
