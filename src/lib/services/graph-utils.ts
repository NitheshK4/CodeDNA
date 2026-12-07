import type { GraphEdge, ModuleRecord } from '@/lib/types/codedna';

export interface PathResult {
  found: boolean;
  nodeIds: string[];
  edgeIds: string[];
  explanation: string;
}

/**
 * Finds the shortest directed (or fallback undirected) path between two modules
 * in the seeded dependency graph and produces a human-readable explanation.
 */
export function findDependencyPath(
  fromId: string,
  toId: string,
  modules: ModuleRecord[],
  edges: GraphEdge[]
): PathResult {
  if (!fromId || !toId) {
    return { found: false, nodeIds: [], edgeIds: [], explanation: 'Select two modules to trace a dependency path.' };
  }

  const moduleIds = new Set(modules.map((m) => m.id));
  if (!moduleIds.has(fromId) || !moduleIds.has(toId)) {
    const missingId = !moduleIds.has(fromId) ? fromId : toId;
    return {
      found: false,
      nodeIds: [],
      edgeIds: [],
      explanation: `Module ${missingId} is not present in the active graph view.`,
    };
  }

  if (fromId === toId) {
    return {
      found: true,
      nodeIds: [fromId],
      edgeIds: [],
      explanation: `${fromId} is the same source and target module.`,
    };
  }

  const activeEdges = edges.filter(
    (e) => moduleIds.has(e.source) && moduleIds.has(e.target)
  );

  const runBfs = (directed: boolean): { nodeIds: string[]; edgeIds: string[] } | null => {
    const queue: { node: string; path: string[]; edgePath: string[] }[] = [
      { node: fromId, path: [fromId], edgePath: [] },
    ];
    const visited = new Set<string>([fromId]);

    while (queue.length > 0) {
      const current = queue.shift()!;
      const neighbors = activeEdges.filter((e) =>
        directed ? e.source === current.node : e.source === current.node || e.target === current.node
      );

      for (const edge of neighbors) {
        const nextNode = edge.source === current.node ? edge.target : edge.source;
        if (visited.has(nextNode)) continue;
        const nextPath = [...current.path, nextNode];
        const nextEdges = [...current.edgePath, edge.id];
        if (nextNode === toId) {
          return { nodeIds: nextPath, edgeIds: nextEdges };
        }
        visited.add(nextNode);
        queue.push({ node: nextNode, path: nextPath, edgePath: nextEdges });
      }
    }
    return null;
  };

  const directedHit = runBfs(true);
  if (directedHit) {
    const steps = directedHit.edgeIds
      .map((eid) => {
        const edge = edges.find((e) => e.id === eid);
        return edge ? `${edge.source} —(${edge.type}: ${edge.label})→ ${edge.target}` : '';
      })
      .filter(Boolean);

    return {
      found: true,
      nodeIds: directedHit.nodeIds,
      edgeIds: directedHit.edgeIds,
      explanation: `Directed dependency path (${directedHit.nodeIds.length - 1} hop${directedHit.nodeIds.length - 1 === 1 ? '' : 's'}): ${steps.join(' ; ')}.`,
    };
  }

  const undirectedHit = runBfs(false);
  if (undirectedHit) {
    const steps = undirectedHit.edgeIds
      .map((eid) => {
        const edge = edges.find((e) => e.id === eid);
        return edge ? `${edge.source} ↔ ${edge.target} (${edge.label})` : '';
      })
      .filter(Boolean);

    return {
      found: true,
      nodeIds: undirectedHit.nodeIds,
      edgeIds: undirectedHit.edgeIds,
      explanation: `No strict outgoing path from ${fromId} to ${toId}; connected via ${undirectedHit.nodeIds.length - 1} undirected relationship(s): ${steps.join(' ; ')}.`,
    };
  }

  const fromMod = modules.find((m) => m.id === fromId)?.name ?? fromId;
  const toMod = modules.find((m) => m.id === toId)?.name ?? toId;

  return {
    found: false,
    nodeIds: [],
    edgeIds: [],
    explanation: `No dependency chain found between ${fromMod} and ${toMod} in the active graph view.`,
  };
}

export interface CycleDetectionResult {
  cycles: string[][];
  cycleModuleIds: Set<string>;
  cycleEdgeIds: Set<string>;
}

export interface ModuleCouplingMetrics {
  moduleId: string;
  fanIn: number;
  fanOut: number;
  total: number;
  /** Martin instability metric: Ce / (Ca + Ce), from 0 (stable) to 1 (maximally unstable). */
  instability: number;
}

export function getModuleConnectionCount(moduleId: string, edges: GraphEdge[]): {
  incoming: number;
  outgoing: number;
  total: number;
} {
  let incoming = 0;
  let outgoing = 0;
  for (const edge of edges) {
    if (edge.source === moduleId) outgoing += 1;
    if (edge.target === moduleId) incoming += 1;
  }
  return { incoming, outgoing, total: incoming + outgoing };
}

/**
 * Detects strongly connected dependency cycles (length >= 2 or self-loops)
 * using Tarjan's SCC algorithm over the active graph edges.
 */
export function detectCircularDependencies(
  modules: ModuleRecord[],
  edges: GraphEdge[]
): CycleDetectionResult {
  const adjacency = new Map<string, string[]>();
  const selfLoops = new Set<string>();
  const moduleIds = new Set(modules.map((m) => m.id));

  for (const mod of modules) {
    adjacency.set(mod.id, []);
  }
  const activeEdges = edges.filter(
    (edge) => moduleIds.has(edge.source) && moduleIds.has(edge.target)
  );
  for (const edge of activeEdges) {
    adjacency.get(edge.source)!.push(edge.target);
    if (edge.source === edge.target) {
      selfLoops.add(edge.source);
    }
  }

  let index = 0;
  const indices = new Map<string, number>();
  const lowlink = new Map<string, number>();
  const onStack = new Set<string>();
  const stack: string[] = [];
  const cycles: string[][] = [];

  const strongConnect = (node: string) => {
    indices.set(node, index);
    lowlink.set(node, index);
    index += 1;
    stack.push(node);
    onStack.add(node);

    for (const neighbor of adjacency.get(node) ?? []) {
      if (!indices.has(neighbor)) {
        strongConnect(neighbor);
        lowlink.set(node, Math.min(lowlink.get(node)!, lowlink.get(neighbor)!));
      } else if (onStack.has(neighbor)) {
        lowlink.set(node, Math.min(lowlink.get(node)!, indices.get(neighbor)!));
      }
    }

    if (lowlink.get(node) === indices.get(node)) {
      const scc: string[] = [];
      let w: string;
      do {
        w = stack.pop()!;
        onStack.delete(w);
        scc.push(w);
      } while (w !== node);

      if (scc.length > 1 || selfLoops.has(scc[0])) {
        cycles.push(scc.reverse());
      }
    }
  };

  for (const node of adjacency.keys()) {
    if (!indices.has(node)) {
      strongConnect(node);
    }
  }

  const cycleModuleIds = new Set<string>(cycles.flat());
  const cycleEdgeIds = new Set<string>();

  for (const scc of cycles) {
    const sccSet = new Set(scc);
    for (const edge of activeEdges) {
      if (sccSet.has(edge.source) && sccSet.has(edge.target)) {
        cycleEdgeIds.add(edge.id);
      }
    }
  }

  return { cycles, cycleModuleIds, cycleEdgeIds };
}

/**
 * Computes fan-in, fan-out, and Martin instability metrics for every module.
 */
export function computeGraphMetrics(
  modules: ModuleRecord[],
  edges: GraphEdge[]
): Record<string, ModuleCouplingMetrics> {
  const metrics = Object.create(null) as Record<string, ModuleCouplingMetrics>;
  for (const mod of modules) {
    const { incoming, outgoing, total } = getModuleConnectionCount(mod.id, edges);
    const instability = total === 0 ? 0 : Number((outgoing / total).toFixed(2));
    metrics[mod.id] = {
      moduleId: mod.id,
      fanIn: incoming,
      fanOut: outgoing,
      total,
      instability,
    };
  }
  return metrics;
}
