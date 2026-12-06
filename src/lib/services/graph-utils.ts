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
  if (fromId === toId) {
    return {
      found: true,
      nodeIds: [fromId],
      edgeIds: [],
      explanation: `${fromId} is the same source and target module.`,
    };
  }

  const runBfs = (directed: boolean): { nodeIds: string[]; edgeIds: string[] } | null => {
    const queue: { node: string; path: string[]; edgePath: string[] }[] = [
      { node: fromId, path: [fromId], edgePath: [] },
    ];
    const visited = new Set<string>([fromId]);

    while (queue.length > 0) {
      const current = queue.shift()!;
      const neighbors = edges.filter((e) =>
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
