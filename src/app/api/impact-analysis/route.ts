import { computeImpactAnalysis, IMPACT_TARGETS } from '@/lib/data/impact-graph';
import type { ChangeType } from '@/lib/types/codedna';

const VALID_CHANGE_TYPES = new Set<ChangeType>([
  'delete',
  'rename',
  'change_signature',
  'modify_behavior',
]);

const NO_STORE_HEADERS = { 'Cache-Control': 'no-store' };

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json(
      { error: 'Invalid JSON request body.' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    return Response.json(
      { error: 'Request body must be a JSON object.' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const { targetId, changeType = 'delete' } = body as {
    targetId?: unknown;
    changeType?: unknown;
  };

  if (
    typeof targetId !== 'string' ||
    !IMPACT_TARGETS.some((target) => target.id === targetId)
  ) {
    return Response.json(
      {
        error: 'Unknown or missing "targetId".',
        availableTargets: IMPACT_TARGETS.map((target) => target.id),
      },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  if (
    typeof changeType !== 'string' ||
    !VALID_CHANGE_TYPES.has(changeType as ChangeType)
  ) {
    return Response.json(
      {
        error: 'Invalid "changeType".',
        allowedChangeTypes: [...VALID_CHANGE_TYPES],
      },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const analysis = computeImpactAnalysis(targetId, changeType as ChangeType);
  return Response.json(analysis, { headers: NO_STORE_HEADERS });
}
