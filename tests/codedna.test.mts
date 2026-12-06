import assert from 'node:assert/strict';
import test from 'node:test';
import { SEED_DECISIONS, SEED_UNDOCUMENTED_DECISIONS } from '@/lib/data/decisions';
import { computeImpactAnalysis, IMPACT_TARGETS } from '@/lib/data/impact-graph';
import { SEED_GRAPH_EDGES, SEED_MODULES } from '@/lib/data/modules';
import { codeDnaService } from '@/lib/services/codedna-service';
import {
  computeGraphMetrics,
  detectCircularDependencies,
  findDependencyPath,
  getModuleConnectionCount,
} from '@/lib/services/graph-utils';
import {
  draftAdrFromUndocumented,
  formatAskBriefingMarkdown,
  formatDecisionMarkdown,
  formatImpactReportMarkdown,
} from '@/lib/services/report-export';
import type { GraphEdge, ModuleRecord } from '@/lib/types/codedna';
import { formatShortDate } from '@/lib/utils';

test('findDependencyPath resolves directed path, self-path, and unreachable fallback', () => {
  const directed = findDependencyPath(
    'apps/api',
    'modules/payments',
    SEED_MODULES,
    SEED_GRAPH_EDGES
  );
  assert.equal(directed.found, true);
  assert.equal(directed.nodeIds[0], 'apps/api');
  assert.equal(directed.nodeIds.at(-1), 'modules/payments');
  assert.ok(directed.edgeIds.length >= 1);
  assert.match(directed.explanation, /Directed dependency path/);

  const self = findDependencyPath('apps/api', 'apps/api', SEED_MODULES, SEED_GRAPH_EDGES);
  assert.equal(self.found, true);
  assert.deepEqual(self.nodeIds, ['apps/api']);
  assert.deepEqual(self.edgeIds, []);

  const missing = findDependencyPath('apps/api', 'nonexistent/module', SEED_MODULES, SEED_GRAPH_EDGES);
  assert.equal(missing.found, false);
  assert.deepEqual(missing.nodeIds, []);
});

test('getModuleConnectionCount computes incoming, outgoing, and total counts', () => {
  const counts = getModuleConnectionCount('modules/checkout', SEED_GRAPH_EDGES);
  assert.ok(counts.incoming >= 1);
  assert.ok(counts.outgoing >= 1);
  assert.equal(counts.total, counts.incoming + counts.outgoing);
});

test('computeImpactAnalysis produces deterministic blast radius across change types', () => {
  const deleteResult = computeImpactAnalysis('validateUser', 'delete');
  const modifyResult = computeImpactAnalysis('validateUser', 'modify_behavior');

  assert.equal(deleteResult.target.id, 'validateUser');
  assert.ok(deleteResult.riskScore > modifyResult.riskScore);
  assert.equal(deleteResult.riskLevel, 'critical');
  assert.ok(deleteResult.directDependents.length >= 2);
  assert.ok(deleteResult.affectedTests.length >= 1);
  assert.ok(deleteResult.layeredGraph.nodes.some((node) => node.layer === 0));

  for (const target of IMPACT_TARGETS) {
    const res = computeImpactAnalysis(target.id, 'change_signature');
    assert.equal(res.target.id, target.id);
    assert.ok(res.riskScore >= 0 && res.riskScore <= 100);
    assert.ok(res.recommendations.length >= 1);
  }
});

test('codeDnaService.askCodebase returns grounded presets and honest not-found fallback', async () => {
  const jwtAnswer = await codeDnaService.askCodebase('Why did we switch to JWT authentication?');
  assert.equal(jwtAnswer.confidence, 'High');
  assert.ok(jwtAnswer.evidence.length > 0);
  assert.ok(jwtAnswer.assertions.some((a) => a.evidenceType === 'documented'));

  const unknownAnswer = await codeDnaService.askCodebase('quantum_flux_capacitor_xyz');
  assert.equal(unknownAnswer.confidence, 'Low');
  assert.equal(unknownAnswer.evidence.length, 0);
  assert.equal(unknownAnswer.assertions[0]?.evidenceType, 'not_found');
});

test('codeDnaService.getGlobalSearchIndex indexes routes, modules, symbols, ADRs, and commits', () => {
  const index = codeDnaService.getGlobalSearchIndex();
  const kinds = new Set(index.map((hit) => hit.kind));
  assert.deepEqual(
    [...kinds].sort(),
    ['commit', 'decision', 'file', 'module', 'page', 'symbol']
  );
  assert.ok(index.some((hit) => hit.title.includes('validateUser')));
});

test('formatShortDate formats valid ISO dates and passes through invalid strings', () => {
  assert.equal(formatShortDate('2026-06-15'), 'Jun 15, 2026');
  assert.equal(formatShortDate('not-a-date'), 'not-a-date');
});

test('detectCircularDependencies discovers seeded SCC cycles and arbitrary 3-node cycles', () => {
  const seeded = detectCircularDependencies(SEED_MODULES, SEED_GRAPH_EDGES);
  assert.equal(seeded.cycles.length, 2);
  assert.ok(seeded.cycleModuleIds.has('modules/orders'));
  assert.ok(seeded.cycleModuleIds.has('modules/payments'));
  assert.ok(seeded.cycleModuleIds.has('modules/auth'));
  assert.ok(seeded.cycleModuleIds.has('modules/users'));
  assert.ok(seeded.cycleEdgeIds.size >= 4);

  const syntheticModules: Pick<ModuleRecord, 'id'>[] = [
    { id: 'a' },
    { id: 'b' },
    { id: 'c' },
    { id: 'd' },
  ];
  const syntheticEdges: GraphEdge[] = [
    { id: 'e1', source: 'a', target: 'b', type: 'imports', label: 'a->b', description: '' },
    { id: 'e2', source: 'b', target: 'c', type: 'calls', label: 'b->c', description: '' },
    { id: 'e3', source: 'c', target: 'a', type: 'imports', label: 'c->a', description: '' },
    { id: 'e4', source: 'c', target: 'd', type: 'database', label: 'c->d', description: '' },
  ];
  const threeCycle = detectCircularDependencies(
    syntheticModules as ModuleRecord[],
    syntheticEdges
  );
  assert.equal(threeCycle.cycles.length, 1);
  assert.deepEqual([...threeCycle.cycleModuleIds].sort(), ['a', 'b', 'c']);
  assert.equal(threeCycle.cycleEdgeIds.has('e4'), false);
});

test('computeGraphMetrics computes fan-in, fan-out, and instability index', () => {
  const metrics = computeGraphMetrics(SEED_MODULES, SEED_GRAPH_EDGES);
  const dbMetrics = metrics['infrastructure/database'];
  assert.ok(dbMetrics);
  assert.ok(dbMetrics.fanIn > 0);
  assert.equal(dbMetrics.fanOut, 0);
  assert.equal(dbMetrics.instability, 0);

  const apiMetrics = metrics['apps/api'];
  assert.ok(apiMetrics);
  assert.ok(apiMetrics.fanOut > 0);
  assert.ok(apiMetrics.instability > 0 && apiMetrics.instability <= 1);
});

test('formatImpactReportMarkdown renders target metadata, dependents, and P0/P1 plan', () => {
  const analysis = computeImpactAnalysis('validateUser', 'delete');
  const md = formatImpactReportMarkdown(analysis);
  assert.match(md, /# Blast Radius Report: validateUser\(\)/);
  assert.match(md, /Risk Score:\*\* 92\/100 \(CRITICAL\)/);
  assert.match(md, /## Direct Dependents/);
  assert.match(md, /## Migration & Verification Plan/);
});

test('formatDecisionMarkdown and draftAdrFromUndocumented preserve provenance warnings', () => {
  const adrMd = formatDecisionMarkdown(SEED_DECISIONS[0]);
  assert.match(adrMd, /# ADR-001:/);
  assert.match(adrMd, /## Alternatives Considered/);

  const draft = draftAdrFromUndocumented(SEED_UNDOCUMENTED_DECISIONS[0], 6);
  assert.match(draft, /# ADR-006:/);
  assert.match(draft, /owner review required/);
  assert.match(draft, /## Open Documentation Gap/);
});

test('formatAskBriefingMarkdown formats grounded conclusion with provenance tags', async () => {
  const answer = await codeDnaService.askCodebase('Why did we switch to JWT authentication?');
  const md = formatAskBriefingMarkdown(answer);
  assert.match(md, /# CodeDNA Architecture Answer:/);
  assert.match(md, /## Statement Provenance/);
  assert.match(md, /\[DOCUMENTED\]/);
});
