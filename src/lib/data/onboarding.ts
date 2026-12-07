import type { OnboardingStep } from '@/lib/types/codedna';

export const ONBOARDING_STEPS: OnboardingStep[] = [
  {
    id: 'step-1-overview',
    stepNumber: 1,
    title: 'System overview & module boundaries',
    estimatedMinutes: 8,
    summary:
      'Orient yourself inside acme/commerce-api: 31 modules split cleanly across HTTP gateways (apps/api), domain services (modules/*), shared infrastructure (infrastructure/*), and Python risk/analytics pipelines.',
    objectives: [
      'Understand the 72% TypeScript / 21% Python / 7% SQL split and why Python handles fraud & reconciliation.',
      'Spot the 84/100 architecture health breakdown and current Watchlist items.',
      'Locate module owners before opening your first pull request.',
    ],
    keyTakeaway:
      'Transactional state lives in TypeScript + PostgreSQL/Redis, while risk scoring and batch reconciliation run in Python.',
    artifacts: [
      {
        label: 'Overview Command Center',
        detail: 'Inspect language mix, health factors, and Watchlist risks',
        href: '/',
        kind: 'architecture',
      },
      {
        label: 'Architecture Explorer',
        detail: 'Browse all modules grouped by API, Domain, and Infrastructure layers',
        href: '/architecture',
        kind: 'architecture',
      },
    ],
  },
  {
    id: 'step-2-request-flow',
    stepNumber: 2,
    title: 'Follow a checkout request through the stack',
    estimatedMinutes: 12,
    summary:
      'Trace POST /api/v1/checkout from Fastify routing through CheckoutOrchestrator, Redis 15m TTL session hydration, Python fraud scoring, PostgreSQL order persistence, and Stripe capture.',
    objectives: [
      'Read why ephemeral checkout drafts moved to Redis (ADR-001).',
      'See how modules/orders and modules/payments currently form a circular dependency via Stripe webhooks.',
      'Confirm which database tables (orders, order_items, payment_ledger) are written.',
    ],
    keyTakeaway:
      'CheckoutOrchestrator coordinates 7 downstream modules—avoid adding synchronous external calls inside PostgresPool.transaction().',
    artifacts: [
      {
        label: 'Trace Checkout Flow in Graph',
        detail: 'Highlight the live 9-module checkout path on the Architecture canvas',
        href: '/architecture?flow=checkout',
        kind: 'architecture',
      },
      {
        label: 'ADR-001: Redis Checkout Caching',
        detail: 'Read why Postgres UNLOGGED tables were rejected',
        href: '/decisions?decision=adr-001',
        kind: 'decisions',
      },
      {
        label: 'Ask: Explain checkout flow',
        detail: 'Review grounded evidence cards for each stage',
        href: '/ask?q=Explain+the+checkout+request+flow.',
        kind: 'ask',
      },
    ],
  },
  {
    id: 'step-3-auth',
    stepNumber: 3,
    title: 'Understand authentication & its evolution',
    estimatedMinutes: 10,
    summary:
      'Learn why acme/commerce-api evolved across three distinct phases: stateful PostgreSQL password sessions (v1.6) → stateless RS256 JWTs (v2.0) → 15m JWTs + rotating refresh tokens & Redis JTI revocation (v2.4).',
    objectives: [
      'Use Temporal Timeline comparison mode to diff v1.6.0-sessions vs v2.4.0.',
      'Understand why validateUser() in modules/auth/validation.ts remained shared across auth and users.',
      'See how infrastructure/secrets rotates RS256 signing keys.',
    ],
    keyTakeaway:
      'Never re-introduce per-request PostgreSQL session reads in apps/api; revocation uses the Redis JTI blocklist and 15m token TTLs.',
    artifacts: [
      {
        label: 'Auth Evolution Timeline',
        detail: 'Inspect all 3 auth milestones and before/after diffs',
        href: '/timeline?category=auth',
        kind: 'timeline',
      },
      {
        label: 'ADR-002: Server Sessions → JWT',
        detail: 'Context, p99 latency drop (18ms → 1.4ms), and trade-offs',
        href: '/decisions?decision=adr-002',
        kind: 'decisions',
      },
    ],
  },
  {
    id: 'step-4-orders-payments',
    stepNumber: 4,
    title: 'Explore orders, payments & known architectural risks',
    estimatedMinutes: 10,
    summary:
      'Inspect the two active Watchlist hotspots before touching commerce logic: the bidirectional cycle between modules/orders and modules/payments, and the unowned Python modules/fraud scorer.',
    objectives: [
      'Highlight the orders ↔ payments cycle in Architecture Explorer.',
      'Review ADR-004 (Needs Review) to understand Stripe webhook idempotency.',
      'Inspect the undocumented AppError convention in packages/shared-errors.',
    ],
    keyTakeaway:
      'Prefer domain events (packages/events) over new direct imports between modules/orders and modules/payments.',
    artifacts: [
      {
        label: 'Inspect Circular Dependency',
        detail: 'Filter Architecture Explorer to the orders ↔ payments cycle',
        href: '/architecture?circular=true',
        kind: 'architecture',
      },
      {
        label: 'Undocumented Decisions',
        detail: 'Review inferred AppError and 450ms fraud timeout conventions',
        href: '/decisions#undocumented',
        kind: 'decisions',
      },
    ],
  },
  {
    id: 'step-5-first-change',
    stepNumber: 5,
    title: 'Simulate a safe first change',
    estimatedMinutes: 10,
    summary:
      'Before editing shared code, run a blast-radius check in Impact Analysis to discover direct callers, transitive routes, database tables, and exact test suites to run.',
    objectives: [
      'Run Impact Analysis on validateUser() with "Change signature" vs "Delete".',
      'Inspect the trace path into modules/checkout/guest-upgrade.ts.',
      'Confirm the 4 required unit & integration test suites before pushing.',
    ],
    keyTakeaway:
      'Every shared symbol change should verify transitive API boundaries and its mapped test suites.',
    artifacts: [
      {
        label: 'Simulate validateUser() Impact',
        detail: 'Run the deterministic graph impact simulator',
        href: '/impact?target=validateUser&change=change_signature',
        kind: 'impact',
      },
      {
        label: 'Ask: Deleting validateUser()',
        detail: 'Review full evidence & retrieval trace',
        href: '/ask?q=What+happens+if+I+delete+validateUser()%3F',
        kind: 'ask',
      },
    ],
  },
];
