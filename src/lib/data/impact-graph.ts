import type {
  ChangeType,
  ImpactAnalysisResult,
  ImpactedComponent,
  ImpactTarget,
  RiskSeverity,
} from '@/lib/types/codedna';

export const IMPACT_TARGETS: ImpactTarget[] = [
  {
    id: 'validateUser',
    symbolName: 'validateUser()',
    displayLabel: 'validateUser() — modules/auth/validation.ts',
    filePath: 'modules/auth/validation.ts',
    lineRange: 'L18-L64',
    moduleId: 'modules/auth',
    kind: 'function',
    description:
      'Validates email normalization, password entropy, and account eligibility prior to registration and profile updates.',
  },
  {
    id: 'verifyAccessToken',
    symbolName: 'verifyAccessToken()',
    displayLabel: 'verifyAccessToken() — modules/auth/jwt-verifier.ts',
    filePath: 'modules/auth/jwt-verifier.ts',
    lineRange: 'L22-L79',
    moduleId: 'modules/auth',
    kind: 'function',
    description:
      'Verifies RS256 JWT signatures, expiration claims, and Redis JTI revocation set on authenticated API requests.',
  },
  {
    id: 'redisGetSession',
    symbolName: 'RedisCacheClient.getSession()',
    displayLabel: 'RedisCacheClient.getSession() — infrastructure/cache/redis-client.ts',
    filePath: 'infrastructure/cache/redis-client.ts',
    lineRange: 'L38-L66',
    moduleId: 'infrastructure/cache',
    kind: 'method',
    description:
      'Hydrates ephemeral 15-minute TTL checkout session payloads from Redis cluster.',
  },
  {
    id: 'createOrder',
    symbolName: 'OrderService.createOrder()',
    displayLabel: 'OrderService.createOrder() — modules/orders/order-service.ts',
    filePath: 'modules/orders/order-service.ts',
    lineRange: 'L29-L95',
    moduleId: 'modules/orders',
    kind: 'method',
    description:
      'Creates pending order headers, line items, and transactional inventory reservations inside PostgreSQL.',
  },
  {
    id: 'stripeCharge',
    symbolName: 'StripeGatewayAdapter.charge()',
    displayLabel: 'StripeGatewayAdapter.charge() — modules/payments/stripe-adapter.ts',
    filePath: 'modules/payments/stripe-adapter.ts',
    lineRange: 'L40-L118',
    moduleId: 'modules/payments',
    kind: 'method',
    description:
      'Executes idempotent Stripe PaymentIntent capture and records double-entry rows in payment_ledger.',
  },
  {
    id: 'appError',
    symbolName: 'AppError',
    displayLabel: 'AppError — packages/shared-errors/app-error.ts',
    filePath: 'packages/shared-errors/app-error.ts',
    lineRange: 'L10-L54',
    moduleId: 'packages/shared-errors',
    kind: 'class',
    description:
      'Base domain error class serialized by global Fastify error middleware across API routes.',
  },
  {
    id: 'checkoutSubmit',
    symbolName: 'CheckoutOrchestrator.submit()',
    displayLabel: 'CheckoutOrchestrator.submit() — modules/checkout/orchestrator.ts',
    filePath: 'modules/checkout/orchestrator.ts',
    lineRange: 'L45-L162',
    moduleId: 'modules/checkout',
    kind: 'method',
    description:
      'Coordinates Redis checkout session hydration, cart locking, Python fraud scoring, order persistence, and Stripe capture.',
  },
  {
    id: 'scoreCheckoutRisk',
    symbolName: 'score_checkout_risk()',
    displayLabel: 'score_checkout_risk() — modules/fraud/scorer.py',
    filePath: 'modules/fraud/scorer.py',
    lineRange: 'L28-L96',
    moduleId: 'modules/fraud',
    kind: 'function',
    description:
      'Unowned Python fraud scoring gate enforcing the 450ms checkout timeout and 0.82 risk threshold prior to Stripe capture.',
  },
];

interface TargetDependencySpec {
  direct: Omit<ImpactedComponent, 'hopDistance'>[];
  transitive: Omit<ImpactedComponent, 'hopDistance'>[];
  apis: Omit<ImpactedComponent, 'hopDistance'>[];
  databases: Omit<ImpactedComponent, 'hopDistance'>[];
  tests: Omit<ImpactedComponent, 'hopDistance'>[];
  baseScoreByChange: Record<ChangeType, number>;
  recommendationsByChange: Record<
    ChangeType,
    { title: string; detail: string; priority: 'P0' | 'P1' | 'P2' }[]
  >;
}

const TARGET_DEPENDENCY_SPECS: Record<string, TargetDependencySpec> = {
  validateUser: {
    baseScoreByChange: {
      delete: 92,
      change_signature: 84,
      rename: 74,
      modify_behavior: 68,
    },
    direct: [
      {
        id: 'imp-auth-service',
        name: 'modules/auth/auth-service.ts (registerWithPassword)',
        moduleId: 'modules/auth',
        filePath: 'modules/auth/auth-service.ts',
        lineRange: 'L42',
        severity: 'critical',
        category: 'module',
        whyAffected:
          'Directly awaits validateUser() before hashing passwords and inserting user_credentials.',
        tracePath: ['modules/auth/validation.ts::validateUser()', 'modules/auth/auth-service.ts::registerWithPassword()'],
        evidenceType: 'documented',
      },
      {
        id: 'imp-user-service',
        name: 'modules/users/user-service.ts (createAccount, updateProfile)',
        moduleId: 'modules/users',
        filePath: 'modules/users/user-service.ts',
        lineRange: 'L77',
        severity: 'critical',
        category: 'module',
        whyAffected:
          'Imports validateUser() across account creation and email/profile mutation paths.',
        tracePath: ['modules/auth/validation.ts::validateUser()', 'modules/users/user-service.ts::createAccount()'],
        evidenceType: 'inferred',
      },
      {
        id: 'imp-auth-routes',
        name: 'apps/api/routes/auth.routes.ts (register handler)',
        moduleId: 'apps/api',
        filePath: 'apps/api/routes/auth.routes.ts',
        lineRange: 'L29',
        severity: 'high',
        category: 'module',
        whyAffected:
          'Pre-validates registration request bodies before invoking AuthService.',
        tracePath: ['modules/auth/validation.ts::validateUser()', 'apps/api/routes/auth.routes.ts::register'],
        evidenceType: 'inferred',
      },
    ],
    transitive: [
      {
        id: 'imp-guest-upgrade',
        name: 'modules/checkout/guest-upgrade.ts (convertGuestCheckout)',
        moduleId: 'modules/checkout',
        filePath: 'modules/checkout/guest-upgrade.ts',
        lineRange: 'L31',
        severity: 'high',
        category: 'module',
        whyAffected:
          'Transitively depends on validateUser() through UserService.createAccount() when upgrading guest shoppers.',
        tracePath: [
          'modules/auth/validation.ts::validateUser()',
          'modules/users/user-service.ts::createAccount()',
          'modules/checkout/guest-upgrade.ts::convertGuestCheckout()',
        ],
        evidenceType: 'inferred',
      },
      {
        id: 'imp-users-routes',
        name: 'apps/api/routes/users.routes.ts (profile update)',
        moduleId: 'apps/api',
        filePath: 'apps/api/routes/users.routes.ts',
        lineRange: 'L54',
        severity: 'medium',
        category: 'module',
        whyAffected:
          'Calls UserService.updateProfile(), which relies on validateUser() email & password checks.',
        tracePath: [
          'modules/auth/validation.ts::validateUser()',
          'modules/users/user-service.ts::updateProfile()',
          'apps/api/routes/users.routes.ts',
        ],
        evidenceType: 'inferred',
      },
    ],
    apis: [
      {
        id: 'api-auth-register',
        name: 'POST /api/v1/auth/register',
        moduleId: 'apps/api',
        filePath: 'apps/api/routes/auth.routes.ts',
        lineRange: 'L25-L48',
        severity: 'critical',
        category: 'api',
        whyAffected: 'Primary registration endpoint directly invokes validateUser() and AuthService.',
        tracePath: ['validateUser()', 'apps/api/routes/auth.routes.ts', 'POST /api/v1/auth/register'],
        evidenceType: 'documented',
      },
      {
        id: 'api-users-me',
        name: 'PATCH /api/v1/users/me',
        moduleId: 'apps/api',
        filePath: 'apps/api/routes/users.routes.ts',
        lineRange: 'L50-L71',
        severity: 'medium',
        category: 'api',
        whyAffected: 'Delegates profile email/credential updates through UserService.updateProfile().',
        tracePath: ['validateUser()', 'modules/users/user-service.ts', 'PATCH /api/v1/users/me'],
        evidenceType: 'inferred',
      },
      {
        id: 'api-checkout-guest',
        name: 'POST /api/v1/checkout (guest account opt-in)',
        moduleId: 'apps/api',
        filePath: 'apps/api/routes/checkout.routes.ts',
        lineRange: 'L19-L44',
        severity: 'high',
        category: 'api',
        whyAffected: 'Triggers guest-to-registered conversion via modules/checkout/guest-upgrade.ts.',
        tracePath: ['validateUser()', 'modules/users/user-service.ts', 'modules/checkout/guest-upgrade.ts', 'POST /api/v1/checkout'],
        evidenceType: 'inferred',
      },
    ],
    databases: [
      {
        id: 'db-users',
        name: 'PostgreSQL table: users',
        moduleId: 'infrastructure/database',
        filePath: 'scripts/migrations/001_init_users.sql',
        severity: 'high',
        category: 'database',
        whyAffected: 'Receives validated normalized email/profile rows written by UserService.',
        tracePath: ['validateUser()', 'modules/users/user-service.ts', 'users'],
        evidenceType: 'documented',
      },
      {
        id: 'db-credentials',
        name: 'PostgreSQL table: user_credentials',
        moduleId: 'infrastructure/database',
        filePath: 'scripts/migrations/001_init_users.sql',
        severity: 'high',
        category: 'database',
        whyAffected: 'Stores password hashes only after validateUser() entropy checks pass.',
        tracePath: ['validateUser()', 'modules/auth/auth-service.ts', 'user_credentials'],
        evidenceType: 'documented',
      },
    ],
    tests: [
      {
        id: 'test-val-unit',
        name: 'tests/unit/auth/validation.test.ts',
        moduleId: 'tests',
        filePath: 'tests/unit/auth/validation.test.ts',
        severity: 'critical',
        category: 'test',
        whyAffected: 'Directly imports and unit-tests validateUser() across 14 edge cases.',
        tracePath: ['validateUser()', 'tests/unit/auth/validation.test.ts'],
        evidenceType: 'documented',
      },
      {
        id: 'test-auth-reg',
        name: 'tests/integration/auth-register.spec.ts',
        moduleId: 'tests',
        filePath: 'tests/integration/auth-register.spec.ts',
        severity: 'high',
        category: 'test',
        whyAffected: 'Exercises POST /api/v1/auth/register validation errors and duplicate email handling.',
        tracePath: ['validateUser()', 'POST /api/v1/auth/register', 'tests/integration/auth-register.spec.ts'],
        evidenceType: 'documented',
      },
      {
        id: 'test-user-prof',
        name: 'tests/integration/user-profile.spec.ts',
        moduleId: 'tests',
        filePath: 'tests/integration/user-profile.spec.ts',
        severity: 'medium',
        category: 'test',
        whyAffected: 'Covers UserService.updateProfile() email validation.',
        tracePath: ['validateUser()', 'modules/users/user-service.ts', 'tests/integration/user-profile.spec.ts'],
        evidenceType: 'inferred',
      },
      {
        id: 'test-guest-upg',
        name: 'tests/integration/checkout-guest-upgrade.spec.ts',
        moduleId: 'tests',
        filePath: 'tests/integration/checkout-guest-upgrade.spec.ts',
        severity: 'high',
        category: 'test',
        whyAffected: 'Tests guest checkout opt-in conversion path.',
        tracePath: ['validateUser()', 'modules/checkout/guest-upgrade.ts', 'tests/integration/checkout-guest-upgrade.spec.ts'],
        evidenceType: 'inferred',
      },
    ],
    recommendationsByChange: {
      delete: [
        {
          priority: 'P0',
          title: 'Migrate validation logic before deletion',
          detail:
            'Extract email normalization & password policy into packages/validation or UserService before removing validateUser() from modules/auth/validation.ts.',
        },
        {
          priority: 'P0',
          title: 'Verify POST /api/v1/auth/register & guest checkout upgrade',
          detail:
            'Both registration and guest checkout conversion rely on validateUser(); deleting without a replacement opens unvalidated writes to users and user_credentials.',
        },
        {
          priority: 'P1',
          title: 'Update or retire 4 mapped test suites',
          detail:
            'Update tests/unit/auth/validation.test.ts and tests/integration/auth-register.spec.ts to target the replacement validator.',
        },
      ],
      rename: [
        {
          priority: 'P0',
          title: 'Keep a deprecated re-export alias during rollout',
          detail:
            'Export validateUser as a deprecated alias pointing to the new symbol so modules/users and apps/api do not break mid-PR.',
        },
        {
          priority: 'P1',
          title: 'Update imports in 3 direct callers & validation.test.ts',
          detail:
            'Update auth-service.ts, user-service.ts, auth.routes.ts, and tests/unit/auth/validation.test.ts in one atomic commit.',
        },
      ],
      change_signature: [
        {
          priority: 'P0',
          title: 'Audit all 3 direct call sites for parameter compatibility',
          detail:
            'Check argument shapes in auth-service.ts (L42), user-service.ts (L77), and auth.routes.ts (L29); provide optional defaults for backward compatibility.',
        },
        {
          priority: 'P1',
          title: 'Run registration & guest-upgrade integration suites',
          detail:
            'Verify POST /api/v1/auth/register and checkout-guest-upgrade.spec.ts pass with the updated return/parameter contract.',
        },
      ],
      modify_behavior: [
        {
          priority: 'P0',
          title: 'Check password/email rule compatibility for guest checkout',
          detail:
            'Stricter rules inside validateUser() can silently reject guest checkout upgrades in modules/checkout/guest-upgrade.ts.',
        },
        {
          priority: 'P1',
          title: 'Add regression cases to validation.test.ts & auth-register.spec.ts',
          detail:
            'Ensure existing accounts updating profiles via PATCH /api/v1/users/me are not locked out by new validation rules.',
        },
      ],
    },
  },
  verifyAccessToken: {
    baseScoreByChange: { delete: 97, change_signature: 89, rename: 78, modify_behavior: 85 },
    direct: [
      {
        id: 'imp-api-mw',
        name: 'apps/api/middleware/auth.middleware.ts',
        moduleId: 'apps/api',
        filePath: 'apps/api/middleware/auth.middleware.ts',
        lineRange: 'L19',
        severity: 'critical',
        category: 'module',
        whyAffected: 'Guards all protected REST routes by calling verifyAccessToken() on Bearer headers.',
        tracePath: ['verifyAccessToken()', 'apps/api/middleware/auth.middleware.ts'],
        evidenceType: 'documented',
      },
      {
        id: 'imp-co-auth',
        name: 'modules/checkout/orchestrator.ts',
        moduleId: 'modules/checkout',
        filePath: 'modules/checkout/orchestrator.ts',
        lineRange: 'L62',
        severity: 'critical',
        category: 'module',
        whyAffected: 'Re-verifies customer token claims before charging Stripe.',
        tracePath: ['verifyAccessToken()', 'modules/checkout/orchestrator.ts'],
        evidenceType: 'inferred',
      },
    ],
    transitive: [
      {
        id: 'imp-orders-read',
        name: 'apps/api/routes/orders.routes.ts',
        moduleId: 'apps/api',
        filePath: 'apps/api/routes/orders.routes.ts',
        lineRange: 'L14',
        severity: 'high',
        category: 'module',
        whyAffected: 'Relies on AuthClaims injected by auth.middleware.ts.',
        tracePath: ['verifyAccessToken()', 'apps/api/middleware/auth.middleware.ts', 'apps/api/routes/orders.routes.ts'],
        evidenceType: 'inferred',
      },
    ],
    apis: [
      {
        id: 'api-protected-all',
        name: 'GET /api/v1/users/me, POST /api/v1/checkout, GET /api/v1/orders/:id',
        moduleId: 'apps/api',
        filePath: 'apps/api/routes/auth.routes.ts',
        severity: 'critical',
        category: 'api',
        whyAffected: 'All authenticated routes depend on JWT verification middleware.',
        tracePath: ['verifyAccessToken()', 'auth.middleware.ts', 'Authenticated APIs'],
        evidenceType: 'documented',
      },
    ],
    databases: [
      {
        id: 'db-redis-jti',
        name: 'Redis JTI revocation set (infrastructure/cache)',
        moduleId: 'infrastructure/cache',
        filePath: 'infrastructure/cache/redis-client.ts',
        severity: 'high',
        category: 'database',
        whyAffected: 'Queried inside verifyAccessToken() to reject revoked JWT IDs.',
        tracePath: ['verifyAccessToken()', 'RedisCacheClient.isJtiRevoked()'],
        evidenceType: 'documented',
      },
    ],
    tests: [
      {
        id: 'test-refresh-spec',
        name: 'tests/integration/auth-refresh.spec.ts',
        moduleId: 'tests',
        filePath: 'tests/integration/auth-refresh.spec.ts',
        severity: 'critical',
        category: 'test',
        whyAffected: 'Verifies 15m JWT verification, expired token rejection, and JTI revocation.',
        tracePath: ['verifyAccessToken()', 'tests/integration/auth-refresh.spec.ts'],
        evidenceType: 'documented',
      },
      {
        id: 'test-checkout-spec',
        name: 'tests/integration/checkout-flow.spec.ts',
        moduleId: 'tests',
        filePath: 'tests/integration/checkout-flow.spec.ts',
        severity: 'high',
        category: 'test',
        whyAffected: 'Submits authenticated checkout requests using Bearer JWT.',
        tracePath: ['verifyAccessToken()', 'modules/checkout/orchestrator.ts', 'checkout-flow.spec.ts'],
        evidenceType: 'inferred',
      },
    ],
    recommendationsByChange: {
      delete: [
        {
          priority: 'P0',
          title: 'Do not delete without replacing auth middleware verifier',
          detail: 'Removing verifyAccessToken() disables JWT authentication across apps/api and checkout.',
        },
        {
          priority: 'P1',
          title: 'Review ADR-002 and ADR-003 before altering verification flow',
          detail: 'RS256 key verification and Redis JTI checks are coupled here.',
        },
      ],
      rename: [
        {
          priority: 'P1',
          title: 'Update auth.middleware.ts and CheckoutOrchestrator imports',
          detail: 'Only 2 direct call sites exist, making a rename low-effort if applied atomically.',
        },
      ],
      change_signature: [
        {
          priority: 'P0',
          title: 'Preserve AuthClaims shape expected by downstream routes',
          detail: 'Downstream order and user routes expect userId, sessionFamilyId, and jti on req.auth.',
        },
      ],
      modify_behavior: [
        {
          priority: 'P0',
          title: 'Test Redis JTI fail-open/fail-closed behavior under load',
          detail: 'Run tests/integration/auth-refresh.spec.ts and tests/load/checkout_burst.py.',
        },
      ],
    },
  },
  redisGetSession: {
    baseScoreByChange: { delete: 88, change_signature: 79, rename: 66, modify_behavior: 72 },
    direct: [
      {
        id: 'imp-co-redis',
        name: 'modules/checkout/orchestrator.ts',
        moduleId: 'modules/checkout',
        filePath: 'modules/checkout/orchestrator.ts',
        lineRange: 'L52',
        severity: 'critical',
        category: 'module',
        whyAffected: 'Calls getSession() to hydrate checkout draft items and promo locks.',
        tracePath: ['RedisCacheClient.getSession()', 'modules/checkout/orchestrator.ts'],
        evidenceType: 'documented',
      },
      {
        id: 'imp-cart-redis',
        name: 'modules/cart/cart-service.ts',
        moduleId: 'modules/cart',
        filePath: 'modules/cart/cart-service.ts',
        lineRange: 'L34',
        severity: 'high',
        category: 'module',
        whyAffected: 'Reads cached checkout state during cart merge.',
        tracePath: ['RedisCacheClient.getSession()', 'modules/cart/cart-service.ts'],
        evidenceType: 'inferred',
      },
    ],
    transitive: [
      {
        id: 'imp-co-route',
        name: 'apps/api/routes/checkout.routes.ts',
        moduleId: 'apps/api',
        filePath: 'apps/api/routes/checkout.routes.ts',
        severity: 'high',
        category: 'module',
        whyAffected: 'Exposes POST /api/v1/checkout backed by CheckoutOrchestrator.',
        tracePath: ['RedisCacheClient.getSession()', 'modules/checkout/orchestrator.ts', 'checkout.routes.ts'],
        evidenceType: 'inferred',
      },
    ],
    apis: [
      {
        id: 'api-co-redis',
        name: 'POST /api/v1/checkout',
        moduleId: 'apps/api',
        filePath: 'apps/api/routes/checkout.routes.ts',
        severity: 'critical',
        category: 'api',
        whyAffected: 'Checkout fails if Redis session hydration breaks.',
        tracePath: ['RedisCacheClient.getSession()', 'POST /api/v1/checkout'],
        evidenceType: 'documented',
      },
    ],
    databases: [
      {
        id: 'db-co-audits',
        name: 'Redis checkout:* keyspace + checkout_audits',
        moduleId: 'infrastructure/cache',
        filePath: 'infrastructure/cache/redis-client.ts',
        severity: 'high',
        category: 'database',
        whyAffected: 'Serialized CheckoutSession schema is coupled to Redis TTL keys.',
        tracePath: ['RedisCacheClient.getSession()', 'Redis checkout:*'],
        evidenceType: 'documented',
      },
    ],
    tests: [
      {
        id: 'test-redis-unit',
        name: 'tests/unit/cache/redis-session.test.ts',
        moduleId: 'tests',
        filePath: 'tests/unit/cache/redis-session.test.ts',
        severity: 'high',
        category: 'test',
        whyAffected: 'Tests TTL expiration and serialization compatibility.',
        tracePath: ['RedisCacheClient.getSession()', 'tests/unit/cache/redis-session.test.ts'],
        evidenceType: 'documented',
      },
      {
        id: 'test-co-flow',
        name: 'tests/integration/checkout-flow.spec.ts',
        moduleId: 'tests',
        filePath: 'tests/integration/checkout-flow.spec.ts',
        severity: 'high',
        category: 'test',
        whyAffected: 'Verifies full checkout flow with Redis hydration.',
        tracePath: ['RedisCacheClient.getSession()', 'checkout-flow.spec.ts'],
        evidenceType: 'inferred',
      },
    ],
    recommendationsByChange: {
      delete: [
        {
          priority: 'P0',
          title: 'Review ADR-001 before removing Redis checkout hydration',
          detail: 'Falling back to PostgreSQL writes caused 38% IOPS saturation in load tests.',
        },
      ],
      rename: [
        {
          priority: 'P1',
          title: 'Update CheckoutOrchestrator and CartService callers',
          detail: 'Both callers reside in Checkout & Cart domain.',
        },
      ],
      change_signature: [
        {
          priority: 'P0',
          title: 'Maintain backward-compatible JSON deserialization for active 15m TTL keys',
          detail: 'In-flight user checkouts in Redis may still carry the previous payload shape.',
        },
      ],
      modify_behavior: [
        {
          priority: 'P1',
          title: 'Re-run tests/load/checkout_burst.py to verify Redis latency budget',
          detail: 'ADR-001 assumes <4ms p95 hydration.',
        },
      ],
    },
  },
  createOrder: {
    baseScoreByChange: { delete: 94, change_signature: 86, rename: 72, modify_behavior: 80 },
    direct: [
      {
        id: 'imp-co-order',
        name: 'modules/checkout/orchestrator.ts',
        moduleId: 'modules/checkout',
        filePath: 'modules/checkout/orchestrator.ts',
        lineRange: 'L104',
        severity: 'critical',
        category: 'module',
        whyAffected: 'Invokes OrderService.createOrder() inside checkout transaction.',
        tracePath: ['OrderService.createOrder()', 'modules/checkout/orchestrator.ts'],
        evidenceType: 'documented',
      },
      {
        id: 'imp-inv-lock',
        name: 'modules/inventory/inventory-service.ts',
        moduleId: 'modules/inventory',
        filePath: 'modules/inventory/inventory-service.ts',
        lineRange: 'L28',
        severity: 'high',
        category: 'module',
        whyAffected: 'Called inside createOrder() transaction to acquire FOR UPDATE stock locks.',
        tracePath: ['OrderService.createOrder()', 'InventoryService.reserveStock()'],
        evidenceType: 'documented',
      },
    ],
    transitive: [
      {
        id: 'imp-pay-webhook',
        name: 'modules/payments/webhook-handler.ts (circular peer)',
        moduleId: 'modules/payments',
        filePath: 'modules/payments/webhook-handler.ts',
        severity: 'high',
        category: 'module',
        whyAffected: 'Updates orders created by createOrder() via circular OrderService.markOrderPaid() call.',
        tracePath: ['OrderService.createOrder()', 'modules/payments/webhook-handler.ts'],
        evidenceType: 'inferred',
      },
    ],
    apis: [
      {
        id: 'api-co-order',
        name: 'POST /api/v1/checkout & GET /api/v1/orders/:id',
        moduleId: 'apps/api',
        filePath: 'apps/api/routes/checkout.routes.ts',
        severity: 'critical',
        category: 'api',
        whyAffected: 'Order creation and retrieval schemas depend on createOrder() output.',
        tracePath: ['OrderService.createOrder()', 'POST /api/v1/checkout'],
        evidenceType: 'documented',
      },
    ],
    databases: [
      {
        id: 'db-orders-tbls',
        name: 'PostgreSQL tables: orders, order_items, inventory_levels',
        moduleId: 'infrastructure/database',
        filePath: 'scripts/migrations/004_orders.sql',
        severity: 'critical',
        category: 'database',
        whyAffected: 'Transactional write boundary shared with inventory allocation (ADR-005).',
        tracePath: ['OrderService.createOrder()', 'PostgresPool.transaction()', 'orders'],
        evidenceType: 'documented',
      },
    ],
    tests: [
      {
        id: 'test-ord-sm',
        name: 'tests/unit/orders/state-machine.test.ts',
        moduleId: 'tests',
        filePath: 'tests/unit/orders/state-machine.test.ts',
        severity: 'critical',
        category: 'test',
        whyAffected: 'Validates initial pending order creation invariants.',
        tracePath: ['OrderService.createOrder()', 'state-machine.test.ts'],
        evidenceType: 'documented',
      },
      {
        id: 'test-inv-lock',
        name: 'tests/integration/inventory-locks.spec.ts',
        moduleId: 'tests',
        filePath: 'tests/integration/inventory-locks.spec.ts',
        severity: 'high',
        category: 'test',
        whyAffected: 'Tests concurrent row locking during createOrder().',
        tracePath: ['OrderService.createOrder()', 'inventory-locks.spec.ts'],
        evidenceType: 'documented',
      },
    ],
    recommendationsByChange: {
      delete: [
        {
          priority: 'P0',
          title: 'Cannot delete without replacing checkout order persistence',
          detail: 'POST /api/v1/checkout and ADR-005 inventory locking rely directly on createOrder().',
        },
      ],
      rename: [
        {
          priority: 'P1',
          title: 'Update CheckoutOrchestrator and order state-machine tests',
          detail: 'Coordinate rename across modules/checkout and tests/unit/orders.',
        },
      ],
      change_signature: [
        {
          priority: 'P0',
          title: 'Keep DbTransaction parameter mandatory (ADR-005)',
          detail: 'Dropping the shared transaction parameter breaks atomic inventory row locks.',
        },
      ],
      modify_behavior: [
        {
          priority: 'P0',
          title: 'Do not invoke Stripe network calls inside the DB transaction',
          detail: 'ADR-005 warns against holding inventory_levels FOR UPDATE locks across external HTTP calls.',
        },
      ],
    },
  },
  stripeCharge: {
    baseScoreByChange: { delete: 95, change_signature: 85, rename: 70, modify_behavior: 86 },
    direct: [
      {
        id: 'imp-co-stripe',
        name: 'modules/checkout/orchestrator.ts',
        moduleId: 'modules/checkout',
        filePath: 'modules/checkout/orchestrator.ts',
        lineRange: 'L128',
        severity: 'critical',
        category: 'module',
        whyAffected: 'Calls StripeGatewayAdapter.charge() after fraud scoring and order creation.',
        tracePath: ['StripeGatewayAdapter.charge()', 'modules/checkout/orchestrator.ts'],
        evidenceType: 'documented',
      },
    ],
    transitive: [
      {
        id: 'imp-recon-py',
        name: 'analytics/reconciliation/reconcile.py',
        moduleId: 'analytics/reconciliation',
        filePath: 'analytics/reconciliation/reconcile.py',
        severity: 'high',
        category: 'module',
        whyAffected: 'Reconciles nightly Stripe payouts against payment_ledger rows written by charge().',
        tracePath: ['StripeGatewayAdapter.charge()', 'payment_ledger', 'analytics/reconciliation'],
        evidenceType: 'inferred',
      },
      {
        id: 'imp-orders-paid',
        name: 'modules/orders/order-service.ts (markOrderPaid)',
        moduleId: 'modules/orders',
        filePath: 'modules/orders/order-service.ts',
        severity: 'high',
        category: 'module',
        whyAffected: 'Webhook confirmation from charge() invokes OrderService.markOrderPaid().',
        tracePath: ['StripeGatewayAdapter.charge()', 'webhook-handler.ts', 'OrderService.markOrderPaid()'],
        evidenceType: 'documented',
      },
    ],
    apis: [
      {
        id: 'api-pay-co',
        name: 'POST /api/v1/checkout & POST /api/v1/payments/webhook',
        moduleId: 'apps/api',
        filePath: 'apps/api/routes/checkout.routes.ts',
        severity: 'critical',
        category: 'api',
        whyAffected: 'Checkout capture and Stripe webhook reconciliation depend on charge() idempotency.',
        tracePath: ['StripeGatewayAdapter.charge()', 'POST /api/v1/checkout'],
        evidenceType: 'documented',
      },
    ],
    databases: [
      {
        id: 'db-pay-ledger',
        name: 'PostgreSQL tables: payment_intents, payment_ledger',
        moduleId: 'infrastructure/database',
        filePath: 'scripts/migrations/012_payment_ledger.sql',
        severity: 'critical',
        category: 'database',
        whyAffected: 'Double-entry ledger and idempotency keys enforced by ADR-004.',
        tracePath: ['StripeGatewayAdapter.charge()', 'payment_ledger'],
        evidenceType: 'documented',
      },
    ],
    tests: [
      {
        id: 'test-idem',
        name: 'tests/unit/payments/idempotency.test.ts',
        moduleId: 'tests',
        filePath: 'tests/unit/payments/idempotency.test.ts',
        severity: 'critical',
        category: 'test',
        whyAffected: 'Tests duplicate charge prevention and retry key stability.',
        tracePath: ['StripeGatewayAdapter.charge()', 'idempotency.test.ts'],
        evidenceType: 'documented',
      },
      {
        id: 'test-webhook',
        name: 'tests/integration/stripe-webhook.spec.ts',
        moduleId: 'tests',
        filePath: 'tests/integration/stripe-webhook.spec.ts',
        severity: 'high',
        category: 'test',
        whyAffected: 'Tests end-to-end payment capture + order transition.',
        tracePath: ['StripeGatewayAdapter.charge()', 'stripe-webhook.spec.ts'],
        evidenceType: 'documented',
      },
    ],
    recommendationsByChange: {
      delete: [
        {
          priority: 'P0',
          title: 'Preserve idempotency ledger contract (ADR-004)',
          detail: 'Removing charge() disrupts revenue capture and nightly Python reconciliation.',
        },
      ],
      rename: [
        {
          priority: 'P1',
          title: 'Update CheckoutOrchestrator and payment unit tests',
          detail: 'Single direct caller makes rename straightforward.',
        },
      ],
      change_signature: [
        {
          priority: 'P0',
          title: 'Require idempotencyKey in ChargeRequest',
          detail: 'Never make idempotencyKey optional (commit 91f2e08).',
        },
      ],
      modify_behavior: [
        {
          priority: 'P0',
          title: 'Verify nightly Python reconciliation compatibility',
          detail: 'Changes to payment_ledger status codes affect analytics/reconciliation.',
        },
      ],
    },
  },
  appError: {
    baseScoreByChange: { delete: 91, change_signature: 83, rename: 79, modify_behavior: 74 },
    direct: [
      {
        id: 'imp-err-mw',
        name: 'apps/api/middleware/error-handler.ts',
        moduleId: 'apps/api',
        filePath: 'apps/api/middleware/error-handler.ts',
        lineRange: 'L14',
        severity: 'critical',
        category: 'module',
        whyAffected: 'Checks `err instanceof AppError` to serialize HTTP status and machine errorCode.',
        tracePath: ['AppError', 'apps/api/middleware/error-handler.ts'],
        evidenceType: 'documented',
      },
      {
        id: 'imp-err-auth',
        name: 'modules/auth/validation.ts & jwt-verifier.ts',
        moduleId: 'modules/auth',
        filePath: 'modules/auth/validation.ts',
        lineRange: 'L12',
        severity: 'high',
        category: 'module',
        whyAffected: 'Subclasses AppError into ValidationError and UnauthorizedError.',
        tracePath: ['AppError', 'modules/auth'],
        evidenceType: 'inferred',
      },
    ],
    transitive: [
      {
        id: 'imp-err-all-routes',
        name: '8 gateway routes across apps/api (12 total REST endpoints)',
        moduleId: 'apps/api',
        filePath: 'apps/api/routes/auth.routes.ts',
        severity: 'high',
        category: 'module',
        whyAffected: 'Rely on AppError serialization for consistent 4xx/5xx client contracts.',
        tracePath: ['AppError', 'error-handler.ts', 'apps/api routes'],
        evidenceType: 'inferred',
      },
    ],
    apis: [
      {
        id: 'api-err-envelope',
        name: 'All 12 REST API endpoints (error JSON schema)',
        moduleId: 'apps/api',
        filePath: 'apps/api/middleware/error-handler.ts',
        severity: 'high',
        category: 'api',
        whyAffected: 'HTTP error payload structure derives from AppError properties.',
        tracePath: ['AppError', 'error-handler.ts', 'API error responses'],
        evidenceType: 'inferred',
      },
    ],
    databases: [],
    tests: [
      {
        id: 'test-err-ser',
        name: 'tests/unit/errors/serialization.test.ts',
        moduleId: 'tests',
        filePath: 'tests/unit/errors/serialization.test.ts',
        severity: 'high',
        category: 'test',
        whyAffected: 'Tests AppError HTTP mapping and redaction of internal details.',
        tracePath: ['AppError', 'tests/unit/errors/serialization.test.ts'],
        evidenceType: 'documented',
      },
    ],
    recommendationsByChange: {
      delete: [
        {
          priority: 'P0',
          title: 'Write an ADR before replacing AppError',
          detail: 'AppError is an undocumented convention across 14 callers; document the replacement envelope first.',
        },
      ],
      rename: [
        {
          priority: 'P1',
          title: 'Refactor all 14 domain imports together',
          detail: 'Partial renames break `instanceof AppError` checks in Fastify error middleware.',
        },
      ],
      change_signature: [
        {
          priority: 'P1',
          title: 'Maintain statusCode & errorCode public fields',
          detail: 'error-handler.ts reads both fields directly.',
        },
      ],
      modify_behavior: [
        {
          priority: 'P1',
          title: 'Check serialization.test.ts for PII/stack-trace redaction',
          detail: 'Ensure internal causes are never leaked to API clients.',
        },
      ],
    },
  },
  checkoutSubmit: {
    baseScoreByChange: { delete: 96, change_signature: 89, rename: 76, modify_behavior: 84 },
    direct: [
      {
        id: 'imp-co-api-route',
        name: 'apps/api/routes/checkout.routes.ts (POST /checkout)',
        moduleId: 'apps/api',
        filePath: 'apps/api/routes/checkout.routes.ts',
        lineRange: 'L19',
        severity: 'critical',
        category: 'module',
        whyAffected:
          'Directly awaits CheckoutOrchestrator.submit() after JWT authentication and request validation.',
        tracePath: ['CheckoutOrchestrator.submit()', 'apps/api/routes/checkout.routes.ts'],
        evidenceType: 'documented',
      },
      {
        id: 'imp-co-guest-conv',
        name: 'modules/checkout/guest-upgrade.ts',
        moduleId: 'modules/checkout',
        filePath: 'modules/checkout/guest-upgrade.ts',
        lineRange: 'L22',
        severity: 'high',
        category: 'module',
        whyAffected:
          'Invoked conditionally by submit() when guest shoppers opt into creating a registered account.',
        tracePath: ['CheckoutOrchestrator.submit()', 'modules/checkout/guest-upgrade.ts'],
        evidenceType: 'inferred',
      },
    ],
    transitive: [
      {
        id: 'imp-co-orders-create',
        name: 'modules/orders/order-service.ts (createOrder)',
        moduleId: 'modules/orders',
        filePath: 'modules/orders/order-service.ts',
        lineRange: 'L29',
        severity: 'critical',
        category: 'module',
        whyAffected:
          'Receives CheckoutCommand line items and reserves inventory within PostgresPool.transaction().',
        tracePath: [
          'CheckoutOrchestrator.submit()',
          'apps/api/routes/checkout.routes.ts',
          'modules/orders/order-service.ts',
        ],
        evidenceType: 'documented',
      },
      {
        id: 'imp-co-stripe-cap',
        name: 'modules/payments/stripe-adapter.ts (charge)',
        moduleId: 'modules/payments',
        filePath: 'modules/payments/stripe-adapter.ts',
        lineRange: 'L40',
        severity: 'critical',
        category: 'module',
        whyAffected:
          'Executes Stripe PaymentIntent capture once fraud scoring and order creation succeed.',
        tracePath: [
          'CheckoutOrchestrator.submit()',
          'modules/orders/order-service.ts',
          'modules/payments/stripe-adapter.ts',
        ],
        evidenceType: 'documented',
      },
    ],
    apis: [
      {
        id: 'api-checkout-submit',
        name: 'POST /api/v1/checkout',
        moduleId: 'apps/api',
        filePath: 'apps/api/routes/checkout.routes.ts',
        lineRange: 'L19-L44',
        severity: 'critical',
        category: 'api',
        whyAffected: 'Primary revenue-generating checkout endpoint backs directly onto submit().',
        tracePath: ['CheckoutOrchestrator.submit()', 'apps/api/routes/checkout.routes.ts', 'POST /api/v1/checkout'],
        evidenceType: 'documented',
      },
    ],
    databases: [
      {
        id: 'db-checkout-orders-ledger',
        name: 'PostgreSQL tables: checkout_audits, orders, payment_ledger',
        moduleId: 'infrastructure/database',
        filePath: 'scripts/migrations/004_orders.sql',
        severity: 'critical',
        category: 'database',
        whyAffected: 'Committed orders and payment ledger entries are orchestrated by submit().',
        tracePath: ['CheckoutOrchestrator.submit()', 'modules/orders/order-service.ts', 'orders / payment_ledger'],
        evidenceType: 'documented',
      },
    ],
    tests: [
      {
        id: 'test-co-flow-suite',
        name: 'tests/integration/checkout-flow.spec.ts',
        moduleId: 'tests',
        filePath: 'tests/integration/checkout-flow.spec.ts',
        severity: 'critical',
        category: 'test',
        whyAffected: 'Exercises full POST /api/v1/checkout path from Redis hydration through Stripe capture.',
        tracePath: ['CheckoutOrchestrator.submit()', 'apps/api/routes/checkout.routes.ts', 'tests/integration/checkout-flow.spec.ts'],
        evidenceType: 'documented',
      },
      {
        id: 'test-co-burst-load',
        name: 'tests/load/checkout_burst.py',
        moduleId: 'tests',
        filePath: 'tests/load/checkout_burst.py',
        severity: 'high',
        category: 'test',
        whyAffected: 'Benchmarks 2,000 req/s checkout burst latency and Redis/Postgres isolation (ADR-001).',
        tracePath: ['CheckoutOrchestrator.submit()', 'POST /api/v1/checkout', 'tests/load/checkout_burst.py'],
        evidenceType: 'inferred',
      },
    ],
    recommendationsByChange: {
      delete: [
        {
          priority: 'P0',
          title: 'Do not remove without replacing POST /api/v1/checkout handler',
          detail: 'Deleting submit() disables all customer checkout submissions and guest conversions.',
        },
        {
          priority: 'P1',
          title: 'Preserve ADR-001 Redis session lock semantics',
          detail: 'Replacement orchestrators must keep ephemeral drafts in Redis rather than PostgreSQL.',
        },
      ],
      rename: [
        {
          priority: 'P1',
          title: 'Update checkout.routes.ts and integration tests atomically',
          detail: 'Coordinate symbol rename across apps/api and tests/integration/checkout-flow.spec.ts.',
        },
      ],
      change_signature: [
        {
          priority: 'P0',
          title: 'Preserve idempotencyKey in CheckoutCommand',
          detail: 'StripeGatewayAdapter.charge() and payment_ledger deduplication require the caller idempotency key.',
        },
      ],
      modify_behavior: [
        {
          priority: 'P0',
          title: 'Keep external fraud/Stripe calls outside inventory DB transaction',
          detail: 'ADR-005 forbids holding inventory_levels FOR UPDATE locks across network calls.',
        },
      ],
    },
  },
  scoreCheckoutRisk: {
    baseScoreByChange: { delete: 87, change_signature: 81, rename: 68, modify_behavior: 83 },
    direct: [
      {
        id: 'imp-fraud-orch',
        name: 'modules/checkout/orchestrator.ts (pre-capture gate)',
        moduleId: 'modules/checkout',
        filePath: 'modules/checkout/orchestrator.ts',
        lineRange: 'L88',
        severity: 'critical',
        category: 'module',
        whyAffected:
          'Calls score_checkout_risk() with a hardcoded 450ms timeout and >= 0.82 decline threshold (commit f31c88d).',
        tracePath: ['score_checkout_risk()', 'modules/checkout/orchestrator.ts'],
        evidenceType: 'documented',
      },
      {
        id: 'imp-fraud-features',
        name: 'analytics/feature-store (build_tx_features)',
        moduleId: 'analytics/feature-store',
        filePath: 'analytics/feature-store/features.py',
        lineRange: 'L15',
        severity: 'high',
        category: 'module',
        whyAffected:
          'Supplies velocity and card-BIN features consumed synchronously by score_checkout_risk().',
        tracePath: ['score_checkout_risk()', 'analytics/feature-store'],
        evidenceType: 'inferred',
      },
    ],
    transitive: [
      {
        id: 'imp-fraud-stripe',
        name: 'modules/payments/stripe-adapter.ts (capture gate)',
        moduleId: 'modules/payments',
        filePath: 'modules/payments/stripe-adapter.ts',
        lineRange: 'L40',
        severity: 'high',
        category: 'module',
        whyAffected:
          'Payment capture is blocked whenever score_checkout_risk() returns >= 0.82.',
        tracePath: [
          'score_checkout_risk()',
          'modules/checkout/orchestrator.ts',
          'modules/payments/stripe-adapter.ts',
        ],
        evidenceType: 'documented',
      },
    ],
    apis: [
      {
        id: 'api-fraud-checkout',
        name: 'POST /api/v1/checkout',
        moduleId: 'apps/api',
        filePath: 'apps/api/routes/checkout.routes.ts',
        severity: 'high',
        category: 'api',
        whyAffected:
          'Checkout latency and decline rates depend directly on the 450ms timeout and 0.82 threshold.',
        tracePath: ['score_checkout_risk()', 'modules/checkout/orchestrator.ts', 'POST /api/v1/checkout'],
        evidenceType: 'documented',
      },
    ],
    databases: [
      {
        id: 'db-fraud-signals',
        name: 'PostgreSQL tables: fraud_signals, risk_decisions',
        moduleId: 'infrastructure/database',
        filePath: 'scripts/migrations/010_fraud_signals.sql',
        severity: 'high',
        category: 'database',
        whyAffected:
          'Records score_checkout_risk() feature snapshots and challenge/decline decisions (commit f31c88d).',
        tracePath: ['score_checkout_risk()', 'modules/checkout/orchestrator.ts', 'risk_decisions'],
        evidenceType: 'documented',
      },
    ],
    tests: [
      {
        id: 'test-fraud-unit',
        name: 'tests/unit/fraud/test_scoring.py',
        moduleId: 'tests',
        filePath: 'tests/unit/fraud/test_scoring.py',
        severity: 'critical',
        category: 'test',
        whyAffected: 'Unit-tests velocity rule weights and 0.82 threshold boundary cases.',
        tracePath: ['score_checkout_risk()', 'tests/unit/fraud/test_scoring.py'],
        evidenceType: 'documented',
      },
      {
        id: 'test-fraud-co',
        name: 'tests/integration/checkout-flow.spec.ts',
        moduleId: 'tests',
        filePath: 'tests/integration/checkout-flow.spec.ts',
        severity: 'high',
        category: 'test',
        whyAffected: 'Exercises high-risk checkout challenge/decline flow integrated in f31c88d.',
        tracePath: ['score_checkout_risk()', 'modules/checkout/orchestrator.ts', 'tests/integration/checkout-flow.spec.ts'],
        evidenceType: 'documented',
      },
    ],
    recommendationsByChange: {
      delete: [
        {
          priority: 'P0',
          title: 'Assign module owner before altering modules/fraud',
          detail: 'modules/fraud currently has 0 CODEOWNERS; establish ownership and ADR coverage for the 0.82 threshold first.',
        },
        {
          priority: 'P1',
          title: 'Remove pre-capture fraud check in CheckoutOrchestrator.ts',
          detail: 'Deleting score_checkout_risk() requires updating orchestrator.ts (L88) and risk_decisions logging.',
        },
      ],
      rename: [
        {
          priority: 'P1',
          title: 'Coordinate Python/TypeScript IPC contract rename',
          detail: 'Update orchestrator.ts caller and tests/unit/fraud/test_scoring.py together.',
        },
      ],
      change_signature: [
        {
          priority: 'P0',
          title: 'Document TypeScript ↔ Python IPC schema (undocumented gap)',
          detail: 'No formal ADR defines IPC contract standards between modules/checkout and modules/fraud.',
        },
      ],
      modify_behavior: [
        {
          priority: 'P0',
          title: 'Verify fail-open timeout (450ms) and false-positive SLA',
          detail: 'Threshold changes directly impact conversion and chargeback exposure; formalize an ADR with Payments & Risk.',
        },
      ],
    },
  },
};

function scoreToSeverity(score: number): RiskSeverity {
  if (score >= 88) return 'critical';
  if (score >= 76) return 'high';
  if (score >= 60) return 'medium';
  return 'low';
}

function adjustComponentSeverity(
  sev: RiskSeverity,
  changeType: ChangeType
): RiskSeverity {
  if (changeType === 'delete') return sev;
  if (changeType === 'rename' && sev === 'critical') return 'high';
  if (changeType === 'modify_behavior' && sev === 'critical') return 'high';
  return sev;
}

const VALID_CHANGE_TYPES = new Set<ChangeType>([
  'delete',
  'rename',
  'change_signature',
  'modify_behavior',
]);

function inferHopDistance(
  tracePath: string[],
  fallbackHop: 1 | 2 | 3
): 1 | 2 | 3 {
  if (tracePath.length <= 2) return 1;
  if (tracePath.length === 3) return 2;
  if (tracePath.length >= 4) return 3;
  return fallbackHop;
}

function resolveTraceParentId(
  tracePath: string[],
  candidates: ImpactedComponent[]
): string {
  // Walk intermediate trace steps from closest caller backward to find matching node
  for (let i = tracePath.length - 2; i >= 1; i -= 1) {
    const step = tracePath[i].toLowerCase();
    const match = candidates.find((candidate) => {
      const fileBase = candidate.filePath.split('/').pop()?.toLowerCase() ?? '';
      const shortName = candidate.name.split(' (')[0].toLowerCase();
      return (
        (candidate.filePath && step.includes(candidate.filePath.toLowerCase())) ||
        (fileBase && step.includes(fileBase)) ||
        (shortName && step.includes(shortName)) ||
        step.includes(candidate.id.toLowerCase())
      );
    });
    if (match) return match.id;
  }
  return 'node-target';
}

export function computeImpactAnalysis(
  targetId: string,
  changeType: ChangeType
): ImpactAnalysisResult {
  const target = IMPACT_TARGETS.find((t) => t.id === targetId);
  if (!target) {
    throw new Error(`Unknown impact target "${targetId}".`);
  }
  if (!VALID_CHANGE_TYPES.has(changeType)) {
    throw new Error(`Unsupported impact change type "${String(changeType)}".`);
  }
  const spec = TARGET_DEPENDENCY_SPECS[target.id];
  if (!spec) {
    throw new Error(`Missing dependency specification for "${target.id}".`);
  }

  const riskScore = spec.baseScoreByChange[changeType];
  const riskLevel = scoreToSeverity(riskScore);

  const directDependents: ImpactedComponent[] = spec.direct.map((item) => ({
    ...item,
    tracePath: [...item.tracePath],
    hopDistance: 1,
    severity: adjustComponentSeverity(item.severity, changeType),
  }));

  const transitiveDependents: ImpactedComponent[] = spec.transitive.map(
    (item) => ({
      ...item,
      tracePath: [...item.tracePath],
      hopDistance: inferHopDistance(item.tracePath, 2),
      severity: adjustComponentSeverity(item.severity, changeType),
    })
  );

  const affectedApis: ImpactedComponent[] = spec.apis.map((item) => ({
    ...item,
    tracePath: [...item.tracePath],
    hopDistance: inferHopDistance(item.tracePath, 2),
    severity: adjustComponentSeverity(item.severity, changeType),
  }));

  const databaseTouchpoints: ImpactedComponent[] = spec.databases.map(
    (item) => ({
      ...item,
      tracePath: [...item.tracePath],
      hopDistance: inferHopDistance(item.tracePath, 3),
      severity: adjustComponentSeverity(item.severity, changeType),
    })
  );

  const affectedTests: ImpactedComponent[] = spec.tests.map((item) => ({
    ...item,
    tracePath: [...item.tracePath],
    hopDistance: inferHopDistance(item.tracePath, 2),
    severity: adjustComponentSeverity(item.severity, changeType),
  }));

  const severityRank: Record<RiskSeverity, number> = {
    critical: 0,
    high: 1,
    medium: 2,
    low: 3,
  };

  const prioritizedComponents = [
    ...directDependents,
    ...transitiveDependents,
    ...affectedApis,
    ...databaseTouchpoints,
    ...affectedTests,
  ].sort((a, b) => severityRank[a.severity] - severityRank[b.severity]);

  const changeVerbMap: Record<ChangeType, string> = {
    delete: 'Deleting',
    rename: 'Renaming',
    change_signature: 'Changing the signature of',
    modify_behavior: 'Modifying the behavior of',
  };

  const summary = `${changeVerbMap[changeType]} ${target.symbolName} in ${target.filePath} impacts ${directDependents.length} direct dependent(s), ${transitiveDependents.length} transitive dependent(s), ${affectedApis.length} API boundary group(s), ${databaseTouchpoints.length} database touchpoint(s), and ${affectedTests.length} test suite(s).`;

  // Build layered impact graph (Layer 0: target, Layer 1: direct, Layer 2: transitive/API, Layer 3: DB/tests)
  const nodes: ImpactAnalysisResult['layeredGraph']['nodes'] = [
    {
      id: 'node-target',
      label: target.symbolName,
      sublabel: target.filePath,
      layer: 0,
      category: 'target',
      severity: riskLevel,
    },
    ...directDependents.map((d) => ({
      id: d.id,
      label: d.name.split(' (')[0],
      sublabel: d.moduleId,
      layer: 1 as const,
      category: 'direct' as const,
      severity: d.severity,
    })),
    ...transitiveDependents.map((t) => ({
      id: t.id,
      label: t.name.split(' (')[0],
      sublabel: t.moduleId,
      layer: 2 as const,
      category: 'transitive' as const,
      severity: t.severity,
    })),
    ...affectedApis.map((a) => ({
      id: a.id,
      label: a.name,
      sublabel: 'API Boundary',
      layer: 2 as const,
      category: 'boundary' as const,
      severity: a.severity,
    })),
    ...databaseTouchpoints.map((db) => ({
      id: db.id,
      label: db.name.replace('PostgreSQL table: ', 'DB: '),
      sublabel: 'Database',
      layer: 3 as const,
      category: 'boundary' as const,
      severity: db.severity,
    })),
    ...affectedTests.map((ts) => ({
      id: ts.id,
      label: ts.name.split('/').pop() ?? ts.name,
      sublabel: 'Test Suite',
      layer: 3 as const,
      category: 'boundary' as const,
      severity: ts.severity,
    })),
  ];

  const parentCandidates = [
    ...directDependents,
    ...transitiveDependents,
    ...affectedApis,
    ...databaseTouchpoints,
  ];

  const edges: ImpactAnalysisResult['layeredGraph']['edges'] = [];
  for (const d of directDependents) {
    edges.push({
      id: `e-target-${d.id}`,
      source: 'node-target',
      target: d.id,
      label: changeType === 'delete' ? 'breaks' : 'impacts',
    });
  }

  transitiveDependents.forEach((t) => {
    edges.push({
      id: `e-dir-${t.id}`,
      source: resolveTraceParentId(t.tracePath, directDependents),
      target: t.id,
      label: '2-hop',
    });
  });
  affectedApis.forEach((a) => {
    edges.push({
      id: `e-api-${a.id}`,
      source: resolveTraceParentId(a.tracePath, [...directDependents, ...transitiveDependents]),
      target: a.id,
      label: 'exposes',
    });
  });
  databaseTouchpoints.forEach((db) => {
    edges.push({
      id: `e-db-${db.id}`,
      source: resolveTraceParentId(db.tracePath, [...directDependents, ...transitiveDependents]),
      target: db.id,
      label: 'writes',
    });
  });
  affectedTests.forEach((ts) => {
    edges.push({
      id: `e-ts-${ts.id}`,
      source: resolveTraceParentId(ts.tracePath, parentCandidates),
      target: ts.id,
      label: 'verifies',
    });
  });

  return {
    target: { ...target },
    changeType,
    riskLevel,
    riskScore,
    summary,
    directDependents,
    transitiveDependents,
    affectedApis,
    databaseTouchpoints,
    affectedTests,
    prioritizedComponents,
    recommendations: spec.recommendationsByChange[changeType].map((rec) => ({ ...rec })),
    layeredGraph: { nodes, edges },
  };
}
