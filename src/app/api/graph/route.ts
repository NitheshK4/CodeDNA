import { SEED_GRAPH_EDGES, SEED_MODULES } from '@/lib/data/modules';
import {
  computeGraphMetrics,
  detectCircularDependencies,
} from '@/lib/services/graph-utils';
import type { HealthStatus, Language, ModuleRecord } from '@/lib/types/codedna';

const LANGUAGE_CANONICAL: Record<string, Language> = {
  typescript: 'TypeScript',
  python: 'Python',
  sql: 'SQL',
};

const VALID_LAYERS = new Set<ModuleRecord['layer']>([
  'api',
  'domain',
  'infrastructure',
  'packages',
  'analytics',
  'tests',
]);

const VALID_HEALTH = new Set<HealthStatus>([
  'healthy',
  'attention',
  'at_risk',
]);

const NO_STORE_HEADERS = { 'Cache-Control': 'no-store' };

function badRequest(error: string) {
  return Response.json({ error }, { status: 400, headers: NO_STORE_HEADERS });
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const moduleFilter = searchParams.get('module')?.trim() ?? '';
  const languageRaw = searchParams.get('language')?.trim() ?? '';
  const layerRaw = searchParams.get('layer')?.trim().toLowerCase() ?? '';
  const healthRaw = searchParams.get('health')?.trim().toLowerCase() ?? '';
  const flowRaw = searchParams.get('flow')?.trim().toLowerCase() ?? '';
  const circularParam = searchParams.get('circular');

  if (
    circularParam !== null &&
    circularParam !== 'true' &&
    circularParam !== 'false'
  ) {
    return badRequest('Invalid "circular" parameter. Expected "true" or "false".');
  }
  const circularOnly = circularParam === 'true';

  const languageParam = languageRaw
    ? LANGUAGE_CANONICAL[languageRaw.toLowerCase()]
    : undefined;

  if (languageRaw && !languageParam) {
    return badRequest(
      `Unsupported language "${languageRaw}". Expected TypeScript, Python, or SQL.`
    );
  }

  if (layerRaw && !VALID_LAYERS.has(layerRaw as ModuleRecord['layer'])) {
    return badRequest(
      `Unsupported layer "${layerRaw}". Expected one of: ${[...VALID_LAYERS].join(', ')}.`
    );
  }
  const layerParam = layerRaw ? (layerRaw as ModuleRecord['layer']) : null;

  if (healthRaw && !VALID_HEALTH.has(healthRaw as HealthStatus)) {
    return badRequest(
      `Unsupported health "${healthRaw}". Expected one of: ${[...VALID_HEALTH].join(', ')}.`
    );
  }
  const healthParam = healthRaw ? (healthRaw as HealthStatus) : null;

  if (flowRaw && flowRaw !== 'checkout') {
    return badRequest(`Unsupported flow "${flowRaw}". Expected "checkout".`);
  }
  const flowParam = flowRaw || null;

  let modules = SEED_MODULES;
  if (languageParam) {
    modules = modules.filter((mod) => mod.language === languageParam);
  }
  if (layerParam) {
    modules = modules.filter((mod) => mod.layer === layerParam);
  }
  if (healthParam) {
    modules = modules.filter((mod) => mod.health === healthParam);
  }

  let edges = SEED_GRAPH_EDGES;
  if (flowParam === 'checkout') {
    edges = edges.filter((edge) => Boolean(edge.inCheckoutFlow));
    const flowModuleIds = new Set(
      edges.flatMap((edge) => [edge.source, edge.target])
    );
    modules = modules.filter((mod) => flowModuleIds.has(mod.id));
  }

  let activeCycles: string[][] = [];
  if (circularOnly) {
    const cycleResult = detectCircularDependencies(modules, edges);
    activeCycles = cycleResult.cycles;

    if (moduleFilter) {
      const query = moduleFilter.toLowerCase();
      const matchedIds = new Set(
        modules
          .filter(
            (mod) =>
              mod.id.toLowerCase().includes(query) ||
              mod.name.toLowerCase().includes(query)
          )
          .map((mod) => mod.id)
      );
      activeCycles = activeCycles.filter((scc) =>
        scc.some((id) => matchedIds.has(id))
      );
    }

    const cycleModuleIds = new Set(activeCycles.flat());
    const cycleEdgeIds = new Set<string>();
    for (const scc of activeCycles) {
      const sccSet = new Set(scc);
      for (const edge of edges) {
        if (sccSet.has(edge.source) && sccSet.has(edge.target)) {
          cycleEdgeIds.add(edge.id);
        }
      }
    }

    modules = modules.filter((mod) => cycleModuleIds.has(mod.id));
    edges = edges.filter((edge) => cycleEdgeIds.has(edge.id));
  } else if (moduleFilter) {
    const query = moduleFilter.toLowerCase();
    modules = modules.filter(
      (mod) =>
        mod.id.toLowerCase().includes(query) ||
        mod.name.toLowerCase().includes(query)
    );
  }

  const visibleIds = new Set(modules.map((mod) => mod.id));
  const filteredEdges = edges.filter(
    (edge) => visibleIds.has(edge.source) && visibleIds.has(edge.target)
  );
  if (!circularOnly) {
    activeCycles = detectCircularDependencies(modules, filteredEdges).cycles;
  }
  const metrics = computeGraphMetrics(modules, filteredEdges);

  return Response.json(
    {
      mode: 'deterministic-demo',
      filters: {
        module: moduleFilter || null,
        language: languageParam ?? null,
        layer: layerParam,
        health: healthParam,
        flow: flowParam,
        circular: circularOnly,
      },
      counts: {
        modules: modules.length,
        edges: filteredEdges.length,
        cycles: activeCycles.length,
      },
      cycles: activeCycles,
      metrics,
      modules,
      edges: filteredEdges,
    },
    { headers: NO_STORE_HEADERS }
  );
}
