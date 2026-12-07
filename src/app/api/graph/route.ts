import { SEED_GRAPH_EDGES, SEED_MODULES } from '@/lib/data/modules';
import { detectCircularDependencies } from '@/lib/services/graph-utils';
import type { Language } from '@/lib/types/codedna';

const LANGUAGE_CANONICAL: Record<string, Language> = {
  typescript: 'TypeScript',
  python: 'Python',
  sql: 'SQL',
};

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const moduleFilter = searchParams.get('module')?.trim() ?? '';
  const languageRaw = searchParams.get('language')?.trim() ?? '';
  const circularParam = searchParams.get('circular');

  if (
    circularParam !== null &&
    circularParam !== 'true' &&
    circularParam !== 'false'
  ) {
    return Response.json(
      { error: 'Invalid "circular" parameter. Expected "true" or "false".' },
      { status: 400 }
    );
  }
  const circularOnly = circularParam === 'true';

  const languageParam = languageRaw
    ? LANGUAGE_CANONICAL[languageRaw.toLowerCase()]
    : undefined;

  if (languageRaw && !languageParam) {
    return Response.json(
      {
        error: `Unsupported language "${languageRaw}". Expected TypeScript, Python, or SQL.`,
      },
      { status: 400 }
    );
  }

  let modules = SEED_MODULES;
  if (languageParam) {
    modules = modules.filter((mod) => mod.language === languageParam);
  }

  let edges = SEED_GRAPH_EDGES;
  if (circularOnly) {
    const cycleResult = detectCircularDependencies(modules, SEED_GRAPH_EDGES);
    let activeCycles = cycleResult.cycles;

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
      for (const edge of SEED_GRAPH_EDGES) {
        if (sccSet.has(edge.source) && sccSet.has(edge.target)) {
          cycleEdgeIds.add(edge.id);
        }
      }
    }

    modules = modules.filter((mod) => cycleModuleIds.has(mod.id));
    edges = SEED_GRAPH_EDGES.filter((edge) => cycleEdgeIds.has(edge.id));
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

  return Response.json({
    mode: 'deterministic-demo',
    filters: {
      module: moduleFilter || null,
      language: languageParam ?? null,
      circular: circularOnly,
    },
    counts: {
      modules: modules.length,
      edges: filteredEdges.length,
    },
    modules,
    edges: filteredEdges,
  });
}
