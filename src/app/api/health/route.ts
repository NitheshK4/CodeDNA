import { DEMO_REPOSITORY } from '@/lib/data/repository';

export async function GET() {
  return Response.json({
    status: 'ok',
    mode: 'deterministic-demo',
    repository: DEMO_REPOSITORY.slug,
    defaultBranch: DEMO_REPOSITORY.defaultBranch,
    lastIndexedAt: DEMO_REPOSITORY.lastIndexedAt,
    stats: DEMO_REPOSITORY.stats,
    endpoints: [
      'GET /api/health',
      'GET /api/graph',
      'POST /api/ask',
      'POST /api/impact-analysis',
    ],
  });
}
