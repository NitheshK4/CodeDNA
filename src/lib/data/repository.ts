import type { RepositoryMeta } from '@/lib/types/codedna';

export const DEMO_REPOSITORY: RepositoryMeta = {
  id: 'repo-acme-commerce-api',
  slug: 'acme/commerce-api',
  name: 'commerce-api',
  owner: 'acme',
  defaultBranch: 'main',
  branches: [
    {
      id: 'branch-main',
      name: 'main',
      commitSha: 'f31c88d',
      lastIndexedAt: '2026-12-06T18:42:00Z',
      summary: 'Production branch with 15m JWT + rotating refresh tokens, Stripe idempotency, and Python fraud scoring.',
      isDefault: true,
    },
    {
      id: 'branch-release-2-4',
      name: 'release/v2.4',
      commitSha: '91f2e08',
      lastIndexedAt: '2026-08-22T14:15:00Z',
      summary: 'Release branch with rotating refresh tokens and Stripe webhook idempotency hardening.',
    },
    {
      id: 'branch-v1-6-sessions',
      name: 'archive/v1.6-sessions',
      commitSha: 'c41a09e',
      lastIndexedAt: '2025-04-12T16:20:00Z',
      summary: 'Historical baseline prior to Redis checkout caching and stateless JWT migration.',
    },
  ],
  isDemo: true,
  demoBannerText:
    'Demo repository — seeded deterministic snapshot of acme/commerce-api (no live GitHub, LLM, Neo4j, or Qdrant connection)',
  lastIndexedAt: '2026-12-06T18:42:00Z',
  indexingDurationSec: 4.2,
  stats: {
    files: 184,
    modules: 31,
    functions: 1842,
    apis: 12,
    databaseTables: 30,
    commitsAnalyzed: 412,
    healthScore: 84,
    confidenceScore: 89,
    confidenceBreakdown: [
      {
        label: 'AST & import resolution',
        weight: '40%',
        detail: '98% of TypeScript & Python module edges resolved statically in the seeded snapshot.',
      },
      {
        label: 'Git commit linkage',
        weight: '30%',
        detail: '412 commits mapped to modules, test files, and architectural milestones.',
      },
      {
        label: 'ADR & doc coverage',
        weight: '20%',
        detail: '5 documented ADRs cover auth & caching; 3 recurring conventions lack formal ADRs.',
      },
      {
        label: 'Test-to-module mapping',
        weight: '10%',
        detail: '26 of 31 modules have explicit unit or integration suite references.',
      },
    ],
  },
  languages: [
    { language: 'TypeScript', percentage: 72, files: 132, color: '#22d3ee' },
    { language: 'Python', percentage: 21, files: 39, color: '#818cf8' },
    { language: 'SQL', percentage: 7, files: 13, color: '#f59e0b' },
  ],
  healthFactors: [
    {
      id: 'factor-coupling',
      label: 'Module Coupling',
      score: 21,
      maxScore: 25,
      status: 'healthy',
      summary: 'Clean API → domain → infrastructure layering across core modules; modules/checkout coordinates 7 downstream dependencies.',
      targetHref: '/architecture?module=modules%2Fcheckout',
    },
    {
      id: 'factor-cycles',
      label: 'Circular Dependencies',
      score: 18,
      maxScore: 25,
      status: 'attention',
      summary: '2 bidirectional cycles detected (modules/orders ↔ modules/payments and modules/auth ↔ modules/users).',
      targetHref: '/architecture?circular=true',
    },
    {
      id: 'factor-tests',
      label: 'Test Coverage Signals',
      score: 23,
      maxScore: 25,
      status: 'healthy',
      summary: 'Critical auth, checkout, and payment paths have mapped unit and integration test suites.',
      targetHref: '/impact?target=validateUser',
    },
    {
      id: 'factor-decisions',
      label: 'Decision Documentation',
      score: 22,
      maxScore: 25,
      status: 'attention',
      summary: 'Core auth & Redis shifts have ADRs, but 3 inferred conventions (error envelope, fraud threshold, SQL retries) remain undocumented.',
      targetHref: '/decisions#undocumented',
    },
  ],
};

export const DEMO_USER = {
  name: 'Alex Rivera',
  role: 'Staff Architect',
  initials: 'AR',
  workspaceMode: 'Local Demo Sandbox',
};
