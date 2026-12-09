import assert from 'node:assert/strict';
import test from 'node:test';
import { SEED_COMMITS } from '@/lib/data/commits';
import { SEED_DECISIONS, SEED_UNDOCUMENTED_DECISIONS } from '@/lib/data/decisions';
import { computeImpactAnalysis, IMPACT_TARGETS } from '@/lib/data/impact-graph';
import { SEED_FILES, SEED_GRAPH_EDGES, SEED_MODULES } from '@/lib/data/modules';
import { DEMO_REPOSITORY } from '@/lib/data/repository';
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
  formatCommitMarkdown,
  formatDecisionMarkdown,
  formatImpactReportMarkdown,
  formatTimelineDiffMarkdown,
  sanitizeDownloadFilename,
  sanitizeMarkdownLine,
  triggerTextDownload,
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

  const missingSelf = findDependencyPath(
    'nonexistent/module',
    'nonexistent/module',
    SEED_MODULES,
    SEED_GRAPH_EDGES
  );
  assert.equal(missingSelf.found, false);
  assert.deepEqual(missingSelf.nodeIds, []);

  const undirected = findDependencyPath(
    'infrastructure/database',
    'modules/orders',
    SEED_MODULES,
    SEED_GRAPH_EDGES
  );
  assert.equal(undirected.found, true);
  assert.match(undirected.explanation, /undirected/i);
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
    const nodeIds = new Set(res.layeredGraph.nodes.map((n) => n.id));
    for (const edge of res.layeredGraph.edges) {
      assert.ok(nodeIds.has(edge.source), `Missing edge source ${edge.source}`);
      assert.ok(nodeIds.has(edge.target), `Missing edge target ${edge.target}`);
    }
    assert.ok(res.layeredGraph.edges.length >= res.prioritizedComponents.length);
  }

  assert.throws(() => computeImpactAnalysis('doesNotExist', 'delete'));
  assert.throws(() => computeImpactAnalysis('validateUser', 'invalid_change' as never));

  const clonedCheck = computeImpactAnalysis('validateUser', 'delete');
  const origName = clonedCheck.prioritizedComponents[0]?.name;
  clonedCheck.prioritizedComponents[0].name = 'MUTATED_LOCAL';
  const freshCheck = computeImpactAnalysis('validateUser', 'delete');
  assert.equal(freshCheck.prioritizedComponents[0]?.name, origName);
});

test('codeDnaService.askCodebase returns grounded presets, ADR lookups, and honest not-found fallback', async () => {
  const jwtAnswer = await codeDnaService.askCodebase('Why did we switch to JWT authentication?', {
    simulateDelay: false,
  });
  assert.equal(jwtAnswer.confidence, 'High');
  assert.ok(jwtAnswer.evidence.length > 0);
  assert.ok(jwtAnswer.assertions.some((a) => a.evidenceType === 'documented'));

  const adrFiveAnswer = await codeDnaService.askCodebase('Tell me about ADR-005', {
    simulateDelay: false,
  });
  assert.ok(
    adrFiveAnswer.evidence.some(
      (e) => e.id === 'adr-005' || e.title.includes('ADR-005') || e.href.includes('adr-005')
    )
  );

  const stopwordQuery = await codeDnaService.askCodebase(
    'What is the quantum flux capacitor for?',
    { simulateDelay: false }
  );
  assert.equal(stopwordQuery.confidence, 'Low');
  assert.equal(stopwordQuery.evidence.length, 0);
  assert.equal(stopwordQuery.assertions[0]?.evidenceType, 'not_found');

  const unknownAnswer = await codeDnaService.askCodebase('quantum_flux_capacitor_xyz', {
    simulateDelay: false,
  });
  assert.equal(unknownAnswer.confidence, 'Low');
  assert.equal(unknownAnswer.evidence.length, 0);
  assert.equal(unknownAnswer.assertions[0]?.evidenceType, 'not_found');

  const emptyAnswer = await codeDnaService.askCodebase('   ', { simulateDelay: false });
  assert.equal(emptyAnswer.confidence, 'Low');
  assert.equal(emptyAnswer.assertions[0]?.evidenceType, 'not_found');

  const watchlistAnswer = await codeDnaService.askCodebase(
    'Which modules are unowned on the watchlist?',
    { simulateDelay: false }
  );
  assert.ok(watchlistAnswer.evidence.some((e) => e.id === 'ev-watch-unowned-fraud'));
  assert.ok(watchlistAnswer.affectedComponents.some((c) => c.moduleId === 'modules/fraud'));
  assert.equal(
    watchlistAnswer.evidence.some((e) => e.id === 'ev-adr-001'),
    false
  );

  const symbolAnswer = await codeDnaService.askCodebase(
    'What happens if I delete verifyAccessToken()?',
    { simulateDelay: false }
  );
  assert.ok(symbolAnswer.evidence.some((e) => e.id === 'ev-adr-003'));
  assert.ok(
    symbolAnswer.evidence.some((e) => e.href === '/impact?target=verifyAccessToken')
  );
});

test('codeDnaService.getRepositoryOverview adapts recentCommits snapshot by branch', async () => {
  const mainOverview = await codeDnaService.getRepositoryOverview('main');
  const releaseOverview = await codeDnaService.getRepositoryOverview('release/v2.4');
  const archiveOverview = await codeDnaService.getRepositoryOverview('archive/v1.6-sessions');

  assert.equal(mainOverview.repository.defaultBranch, 'main');
  assert.equal(mainOverview.recentCommits[0]?.shortSha, 'f31c88d');
  assert.equal(mainOverview.branchCommitCount, 8);
  assert.equal(mainOverview.branchMilestoneCount, 3);
  assert.equal(releaseOverview.branchCommitCount, 7);
  assert.equal(releaseOverview.branchMilestoneCount, 3);
  assert.equal(archiveOverview.branchCommitCount, 1);
  assert.equal(archiveOverview.branchMilestoneCount, 1);
  assert.ok(archiveOverview.recentCommits.every((c) => c.date <= '2025-04-12'));
  assert.notEqual(
    mainOverview.recentCommits[0]?.shortSha,
    archiveOverview.recentCommits[0]?.shortSha
  );
});

test('codeDnaService.getGlobalSearchIndex indexes routes, modules, symbols, ADRs, and commits with valid hrefs', () => {
  const index = codeDnaService.getGlobalSearchIndex();
  const kinds = new Set(index.map((hit) => hit.kind));
  assert.deepEqual(
    [...kinds].sort(),
    ['commit', 'decision', 'file', 'module', 'page', 'symbol']
  );
  const validateHit = index.find((hit) => hit.title.includes('validateUser'));
  assert.ok(validateHit);
  assert.match(validateHit.href, /^\/impact\?/);
  const checkoutSubmitHit = index.find((hit) => hit.title.includes('CheckoutOrchestrator.submit'));
  assert.ok(checkoutSubmitHit);
  assert.equal(checkoutSubmitHit.href, '/impact?target=checkoutSubmit');
  const fraudRiskHit = index.find((hit) => hit.title.includes('score_checkout_risk'));
  assert.ok(fraudRiskHit);
  assert.equal(fraudRiskHit.href, '/impact?target=scoreCheckoutRisk');
  for (const hit of index) {
    assert.ok(hit.title.trim().length > 0);
    assert.ok(hit.href.startsWith('/'));
  }
});

test('formatShortDate handles valid ISO dates, rejects calendar rollovers, and preserves invalid input', () => {
  assert.equal(formatShortDate('2026-06-15'), 'Jun 15, 2026');
  assert.equal(formatShortDate('2024-02-29'), 'Feb 29, 2024');
  assert.equal(formatShortDate('2026-02-30'), '2026-02-30');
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
  const filteredSubgraph = detectCircularDependencies(
    SEED_MODULES.filter((m) => m.id === 'modules/orders'),
    SEED_GRAPH_EDGES
  );
  assert.equal(filteredSubgraph.cycles.length, 0);
  assert.equal(filteredSubgraph.cycleEdgeIds.size, 0);
});

test('computeGraphMetrics computes fan-in, fan-out, instability index, and handles Object.prototype keys', () => {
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

  const protoMetrics = computeGraphMetrics(
    [{ id: 'toString' } as ModuleRecord, { id: 'constructor' } as ModuleRecord],
    []
  );
  assert.equal(Object.getPrototypeOf(protoMetrics), null);
  const toStringDesc = Object.getOwnPropertyDescriptor(protoMetrics, 'toString');
  assert.equal((toStringDesc?.value as { total: number } | undefined)?.total, 0);
});

test('formatImpactReportMarkdown renders target metadata, dependents, and P0/P1 plan', () => {
  const analysis = computeImpactAnalysis('validateUser', 'delete');
  const md = formatImpactReportMarkdown(analysis);
  assert.match(md, /# Blast Radius Report: validateUser\(\)/);
  assert.match(md, /Risk Score:\*\* 92\/100 \(CRITICAL\)/);
  assert.match(md, /## Direct Dependents/);
  assert.match(md, /## Migration & Verification Plan/);
});

test('formatDecisionMarkdown and draftAdrFromUndocumented preserve provenance warnings and metadata', () => {
  const adrMd = formatDecisionMarkdown(SEED_DECISIONS[0]);
  assert.match(adrMd, /# ADR-001:/);
  assert.match(adrMd, /## Alternatives Considered/);
  assert.match(adrMd, /## Related Files/);
  assert.match(adrMd, /## Later Related Commits/);

  const draft = draftAdrFromUndocumented(SEED_UNDOCUMENTED_DECISIONS[0], 6);
  assert.match(draft, /# ADR-006:/);
  assert.match(draft, /\*\*Date:\*\*/);
  assert.match(draft, /\*\*Owner:\*\*/);
  assert.match(draft, /## Context/);
  assert.match(draft, /## Consequences/);
  assert.match(draft, /owner review required/);
  assert.match(draft, /## Open Documentation Gap/);
});

test('formatAskBriefingMarkdown sanitizes headings, emits empty fallbacks, and triggerTextDownload guards SSR', async () => {
  const answer = await codeDnaService.askCodebase('Why did we switch to JWT authentication?', {
    simulateDelay: false,
  });
  const md = formatAskBriefingMarkdown(answer);
  assert.match(md, /# CodeDNA Architecture Answer:/);
  assert.match(md, /## Statement Provenance/);
  assert.match(md, /\[DOCUMENTED\]/);

  const emptyAnswer = await codeDnaService.askCodebase('Line1\n# Injected\nLine2', {
    simulateDelay: false,
  });
  const emptyMd = formatAskBriefingMarkdown(emptyAnswer);
  assert.equal(emptyMd.split('\n')[0], '# CodeDNA Architecture Answer: Line1 # Injected Line2');
  assert.match(emptyMd, /- None/);

  assert.equal(triggerTextDownload('test.md', '# safe SSR test'), false);
});

test('timeline Markdown exporters and filename/line sanitizers handle edge cases', () => {
  assert.equal(sanitizeMarkdownLine('  line1\n# heading\tline2  '), 'line1 # heading line2');
  assert.equal(sanitizeDownloadFilename('../../evil/path/report?.md'), 'report_.md');
  assert.equal(sanitizeDownloadFilename('...'), 'codedna-export.txt');

  const commitMd = formatCommitMarkdown(SEED_COMMITS[0]);
  assert.match(commitMd, new RegExp(`# Commit ${SEED_COMMITS[0].shortSha}:`));
  assert.match(commitMd, /## Dependency Transitions/);

  const diffMd = formatTimelineDiffMarkdown({
    fromCommit: SEED_COMMITS[SEED_COMMITS.length - 1],
    toCommit: SEED_COMMITS[0],
    commitCount: SEED_COMMITS.length - 1,
    addedModules: ['infrastructure/cache'],
    removedModules: [],
    changedModules: ['modules/checkout'],
    addedEdges: SEED_COMMITS[0].diff.addedEdges,
    removedEdges: [],
  });
  assert.match(diffMd, /# Architecture Diff:/);
  assert.match(diffMd, /`infrastructure\/cache`/);
});

test('seeded dataset cross-references, commit ordering, and repository stats stay consistent', () => {
  assert.equal(DEMO_REPOSITORY.stats.modules, SEED_MODULES.length);
  assert.equal(DEMO_REPOSITORY.stats.databaseTables, 30);
  assert.equal(DEMO_REPOSITORY.branches[0]?.commitSha, SEED_COMMITS[0]?.shortSha);

  const metrics = computeGraphMetrics(SEED_MODULES, SEED_GRAPH_EDGES);
  for (const mod of SEED_MODULES) {
    assert.ok(
      metrics[mod.id] && metrics[mod.id].total > 0,
      `Module ${mod.id} should have at least one dependency graph edge`
    );
  }

  for (let i = 1; i < SEED_COMMITS.length; i += 1) {
    assert.ok(
      SEED_COMMITS[i - 1].date >= SEED_COMMITS[i].date,
      `SEED_COMMITS out of descending order at index ${i}`
    );
  }

  const commitShas = new Set(SEED_COMMITS.map((c) => c.shortSha));
  for (const file of SEED_FILES) {
    assert.ok(
      commitShas.has(file.lastModifiedCommit),
      `Unknown commit ${file.lastModifiedCommit} on file ${file.path}`
    );
  }

  const moduleMap = new Map(SEED_MODULES.map((m) => [m.id, m]));
  for (const decision of SEED_DECISIONS) {
    for (const sha of decision.laterRelatedCommits) {
      assert.ok(commitShas.has(sha), `Unknown commit ${sha} in ${decision.id}`);
    }
    for (const modId of decision.relatedModules) {
      const mod = moduleMap.get(modId);
      assert.ok(mod, `Unknown module ${modId} in ${decision.id}`);
      assert.ok(
        mod.linkedAdrIds?.includes(decision.id),
        `Module ${modId} missing symmetric link to ${decision.id}`
      );
    }
  }
});
