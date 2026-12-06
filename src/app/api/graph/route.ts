import { SEED_GRAPH_EDGES, SEED_MODULES } from '@/lib/data/modules';
import type { Language } from '@/lib/types/codedna';

const VALID_LANGUAGES = new Set<Language>(['TypeScript', 'Python', 'SQL']);

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const moduleFilter = searchParams.get('module')?.trim() ?? '';
  const languageParam = searchParams.get('language')?.trim() ?? '';
  const circularOnly = searchParams.get('circular') === 'true';

  if (languageParam && !VALID_LANGUAGES.has(languageParam as Language)) {
    return Response.json(
      {
        error: `Unsupported language "${languageParam}". Expected TypeScript, Python, or SQL.`,
      },
      { status: 400 }
    );
  }

  let edges = SEED_GRAPH_EDGES;
  if (circularOnly) {
    edges = edges.filter((edge) => edge.isCircular);
  }

  let modules = SEED_MODULES;
  if (languageParam) {
    modules = modules.filter((mod) => mod.language === languageParam);
  }
  if (moduleFilter) {
    const query = moduleFilter.toLowerCase();
    modules = modules.filter(
      (mod) =>
        mod.id.toLowerCase().includes(query) ||
        mod.name.toLowerCase().includes(query)
    );
  }
  if (circularOnly) {
    const cycleModuleIds = new Set(
      edges.flatMap((edge) => [edge.source, edge.target])
    );
    modules = modules.filter((mod) => cycleModuleIds.has(mod.id));
  }

  const visibleIds = new Set(modules.map((mod) => mod.id));
  const filteredEdges = edges.filter(
    (edge) => visibleIds.has(edge.source) && visibleIds.has(edge.target)
  );

  return Response.json({
    mode: 'deterministic-demo',
    filters: {
      module: moduleFilter || null,
      language: languageParam || null,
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
