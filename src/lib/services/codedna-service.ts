import { DEMO_REPOSITORY } from '@/lib/data/repository';
import {
  SEED_FILES,
  SEED_GRAPH_EDGES,
  SEED_MODULES,
  SEED_SYMBOLS,
  SEED_WATCHLIST,
} from '@/lib/data/modules';
import { SEED_COMMITS } from '@/lib/data/commits';
import { SEED_DECISIONS, SEED_UNDOCUMENTED_DECISIONS } from '@/lib/data/decisions';
import { PRESET_ASK_RESPONSES, SUGGESTED_QUESTIONS } from '@/lib/data/ask-knowledge';
import { computeImpactAnalysis, IMPACT_TARGETS } from '@/lib/data/impact-graph';
import { ONBOARDING_STEPS } from '@/lib/data/onboarding';
import type {
  AskResponse,
  ChangeType,
  CommitRecord,
  DecisionRecord,
  FileRecord,
  GraphEdge,
  ImpactAnalysisResult,
  ImpactTarget,
  ModuleRecord,
  OnboardingStep,
  RepositoryMeta,
  SymbolRecord,
  UndocumentedDecision,
  WatchlistItem,
} from '@/lib/types/codedna';

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

let askCounter = 0;

const DOMAIN_SHORT_TOKENS = new Set(['db', 'id', 'ts', 'py', 'ui', 'v1', 'v2']);

const STOPWORDS = new Set([
  'about',
  'after',
  'all',
  'also',
  'and',
  'any',
  'are',
  'been',
  'before',
  'being',
  'between',
  'both',
  'but',
  'can',
  'codebase',
  'commit',
  'commits',
  'could',
  'did',
  'does',
  'doing',
  'done',
  'each',
  'explain',
  'file',
  'files',
  'find',
  'for',
  'from',
  'function',
  'functions',
  'get',
  'give',
  'had',
  'has',
  'have',
  'her',
  'here',
  'hers',
  'him',
  'his',
  'how',
  'into',
  'its',
  'just',
  'know',
  'like',
  'list',
  'many',
  'may',
  'module',
  'modules',
  'more',
  'most',
  'much',
  'must',
  'not',
  'now',
  'off',
  'only',
  'other',
  'our',
  'out',
  'over',
  'repo',
  'repository',
  'show',
  'some',
  'such',
  'symbol',
  'symbols',
  'tell',
  'than',
  'that',
  'the',
  'their',
  'them',
  'then',
  'there',
  'these',
  'they',
  'this',
  'those',
  'through',
  'use',
  'used',
  'using',
  'very',
  'was',
  'were',
  'what',
  'when',
  'where',
  'which',
  'who',
  'why',
  'will',
  'with',
  'would',
  'you',
  'your',
]);

function extractSearchTokens(rawLower: string): {
  terms: string[];
  exactPhrases: string[];
} {
  const exactPhrases = Array.from(
    new Set(
      rawLower
        .split(/[^a-z0-9_/-]+/)
        .filter((t) => (t.includes('-') || t.includes('/')) && t.length >= 4)
    )
  );
  const splitTokens = rawLower.split(/[^a-z0-9_]+/).filter((t) => {
    if (STOPWORDS.has(t)) return false;
    if (DOMAIN_SHORT_TOKENS.has(t)) return true;
    return t.length >= 3;
  });
  const terms = Array.from(new Set(splitTokens));
  return { terms, exactPhrases };
}

function scoreTextMatch(
  haystack: string,
  terms: string[],
  exactPhrases: string[],
  primaryIdentifiers: string[] = []
): number {
  let score = 0;
  for (const phrase of exactPhrases) {
    if (haystack.includes(phrase)) {
      score += 6;
    }
  }
  const primaryLower = primaryIdentifiers.map((p) => p.toLowerCase());
  for (const term of terms) {
    if (primaryLower.some((p) => p === term || p.includes(term))) {
      score += 4;
      continue;
    }
    if (term.length <= 3) {
      const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      if (new RegExp(`\\b${escaped}\\b`).test(haystack)) {
        score += 1;
      }
    } else if (haystack.includes(term)) {
      score += 1;
    }
  }
  return score;
}

function cloneAskResponse(res: AskResponse, queryOverride?: string): AskResponse {
  askCounter += 1;
  return {
    ...res,
    id: `${res.id}-${askCounter}`,
    query: queryOverride ?? res.query,
    assertions: res.assertions.map((a) => ({ ...a })),
    reasoningSteps: [...res.reasoningSteps],
    affectedComponents: res.affectedComponents.map((c) => ({ ...c })),
    evidence: res.evidence.map((e) => ({ ...e })),
    retrievalTrace: res.retrievalTrace.map((t) => ({ ...t })),
  };
}

function resolveImpactTargetForSymbol(symbolName: string, symbolId?: string) {
  const normalized = symbolName.replace(/\(\)$/, '').toLowerCase();
  return IMPACT_TARGETS.find(
    (t) =>
      (symbolId && symbolId === `sym-${t.id}`) ||
      t.symbolName.replace(/\(\)$/, '').toLowerCase() === normalized
  );
}

function getSortedCommits(): CommitRecord[] {
  return [...SEED_COMMITS]
    .sort((a, b) => b.date.localeCompare(a.date))
    .map((c) => ({
      ...c,
      changedFiles: [...c.changedFiles],
      affectedModules: [...c.affectedModules],
      affectedTests: [...c.affectedTests],
      linkedAdrIds: [...c.linkedAdrIds],
      diff: {
        ...c.diff,
        addedModules: [...c.diff.addedModules],
        removedModules: [...c.diff.removedModules],
        changedModules: [...c.diff.changedModules],
        addedEdges: c.diff.addedEdges.map((e) => ({ ...e })),
        removedEdges: c.diff.removedEdges.map((e) => ({ ...e })),
      },
    }));
}

export interface SearchHit {
  id: string;
  kind: 'page' | 'module' | 'file' | 'symbol' | 'decision' | 'commit';
  title: string;
  subtitle: string;
  href: string;
  keywords: string;
}

/**
 * Client-side CodeDNA data & intelligence service.
 *
 * Adapter boundary for future production backend integration:
 * - TODO(api): POST /repositories
 * - TODO(api): POST /repositories/:id/index
 * - TODO(api): GET  /graph
 * - TODO(api): POST /ask
 * - TODO(api): POST /impact-analysis
 */
export const codeDnaService = {
  async getRepositoryOverview(branch?: string): Promise<{
    repository: RepositoryMeta;
    modules: ModuleRecord[];
    edges: GraphEdge[];
    recentCommits: CommitRecord[];
    branchCommitCount: number;
    branchMilestoneCount: number;
    watchlist: WatchlistItem[];
  }> {
    // TODO(api): replace with GET /repositories/:id/overview
    await delay(120);
    const allCommits = getSortedCommits();
    const activeBranch = branch ?? DEMO_REPOSITORY.defaultBranch;
    const branchMeta = DEMO_REPOSITORY.branches.find((b) => b.name === activeBranch);
    const cutoffCommit = branchMeta
      ? allCommits.find((c) => c.shortSha === branchMeta.commitSha)
      : undefined;

    const branchCommits = cutoffCommit
      ? allCommits.filter((c) => c.date <= cutoffCommit.date)
      : allCommits;

    return {
      repository: {
        ...DEMO_REPOSITORY,
        branches: DEMO_REPOSITORY.branches.map((b) => ({ ...b })),
        stats: {
          ...DEMO_REPOSITORY.stats,
          confidenceBreakdown: DEMO_REPOSITORY.stats.confidenceBreakdown.map((item) => ({ ...item })),
        },
        languages: DEMO_REPOSITORY.languages.map((l) => ({ ...l })),
        healthFactors: DEMO_REPOSITORY.healthFactors.map((h) => ({ ...h })),
      },
      modules: SEED_MODULES.map((m) => ({
        ...m,
        publicApis: [...m.publicApis],
        databaseTables: [...m.databaseTables],
        testSuites: [...m.testSuites],
        linkedAdrIds: [...m.linkedAdrIds],
        position: { ...m.position },
      })),
      edges: SEED_GRAPH_EDGES.map((e) => ({ ...e })),
      recentCommits: branchCommits.slice(0, 5),
      branchCommitCount: branchCommits.length,
      branchMilestoneCount: branchCommits.filter((c) => c.isMilestone).length,
      watchlist: SEED_WATCHLIST.map((w) => ({ ...w })),
    };
  },

  async reindexRepository(repoId: string, branch: string): Promise<{
    indexedAt: string;
    durationSec: number;
    filesProcessed: number;
    modulesMapped: number;
  }> {
    // TODO(api): replace with POST /repositories/:id/index { branch }
    void repoId;
    void branch;
    await delay(650);
    return {
      indexedAt: new Date().toISOString(),
      durationSec: 1.4,
      filesProcessed: DEMO_REPOSITORY.stats.files,
      modulesMapped: DEMO_REPOSITORY.stats.modules,
    };
  },

  async getArchitectureGraph(): Promise<{
    modules: ModuleRecord[];
    edges: GraphEdge[];
    files: FileRecord[];
    symbols: SymbolRecord[];
    commits: CommitRecord[];
    decisions: DecisionRecord[];
  }> {
    // TODO(api): replace with GET /graph
    await delay(140);
    return {
      modules: SEED_MODULES.map((m) => ({
        ...m,
        publicApis: [...m.publicApis],
        databaseTables: [...m.databaseTables],
        testSuites: [...m.testSuites],
        linkedAdrIds: [...m.linkedAdrIds],
        position: { ...m.position },
      })),
      edges: SEED_GRAPH_EDGES.map((e) => ({ ...e })),
      files: SEED_FILES.map((f) => ({ ...f })),
      symbols: SEED_SYMBOLS.map((s) => ({ ...s })),
      commits: getSortedCommits(),
      decisions: SEED_DECISIONS.map((d) => ({
        ...d,
        relatedModules: [...d.relatedModules],
        relatedFiles: [...d.relatedFiles],
        alternativesConsidered: d.alternativesConsidered.map((a) => ({ ...a })),
        consequences: [...d.consequences],
        laterRelatedCommits: [...d.laterRelatedCommits],
      })),
    };
  },

  async getTimelineData(): Promise<{
    commits: CommitRecord[];
    decisions: DecisionRecord[];
    modules: ModuleRecord[];
  }> {
    // TODO(api): replace with GET /repositories/:id/timeline
    await delay(120);
    return {
      commits: getSortedCommits(),
      decisions: SEED_DECISIONS.map((d) => ({
        ...d,
        relatedModules: [...d.relatedModules],
        relatedFiles: [...d.relatedFiles],
        alternativesConsidered: d.alternativesConsidered.map((a) => ({ ...a })),
        consequences: [...d.consequences],
        laterRelatedCommits: [...d.laterRelatedCommits],
      })),
      modules: SEED_MODULES.map((m) => ({
        ...m,
        publicApis: [...m.publicApis],
        databaseTables: [...m.databaseTables],
        testSuites: [...m.testSuites],
        linkedAdrIds: [...m.linkedAdrIds],
        position: { ...m.position },
      })),
    };
  },

  async getAskInitialState(): Promise<{
    suggestedQuestions: string[];
    defaultResponse: AskResponse;
  }> {
    await delay(80);
    return {
      suggestedQuestions: [...SUGGESTED_QUESTIONS],
      defaultResponse: cloneAskResponse(PRESET_ASK_RESPONSES.validateuser),
    };
  },

  async askCodebase(
    rawQuery: string,
    options?: { simulateDelay?: boolean }
  ): Promise<AskResponse> {
    // TODO(api): replace with POST /ask { repositoryId, query }
    if (options?.simulateDelay !== false) {
      await delay(320);
    }
    const trimmed = rawQuery.trim();
    const q = trimmed.toLowerCase();

    if (!trimmed) {
      askCounter += 1;
      return {
        id: `ask-empty-${askCounter}`,
        query: '',
        createdAt: new Date().toISOString(),
        conclusion:
          'Enter an architecture question about acme/commerce-api to search modules, symbols, commits, and ADRs.',
        confidence: 'Low',
        confidenceNote: 'No query terms were provided.',
        assertions: [
          {
            statement: 'Provide a module, symbol, commit SHA, or ADR topic to inspect grounded evidence.',
            evidenceType: 'not_found',
          },
        ],
        reasoningSteps: ['Skipped retrieval because the query string was empty.'],
        affectedComponents: [],
        evidence: [],
        retrievalTrace: [
          { method: 'Keyword', used: false, hits: 0, latencyMs: 0, summary: 'Empty query string.' },
          { method: 'Graph', used: false, hits: 0, latencyMs: 0, summary: 'Empty query string.' },
          { method: 'Git history', used: false, hits: 0, latencyMs: 0, summary: 'Empty query string.' },
          { method: 'Vector', used: false, hits: 0, latencyMs: 0, summary: 'Live vector index disabled in local demo mode.' },
        ],
      };
    }

    if (
      (q.includes('validateuser') && !q.includes('adr') && !q.includes('not delete')) ||
      (q.includes('delete') && q.includes('validate'))
    ) {
      return cloneAskResponse(
        PRESET_ASK_RESPONSES.validateuser,
        trimmed || PRESET_ASK_RESPONSES.validateuser.query
      );
    }
    if (
      q.includes('jwt') ||
      (q.includes('auth') &&
        (q.includes('switch') ||
          q.includes('migrate') ||
          (q.includes('why') &&
            (q.includes('session') || q.includes('token') || q.includes('latency')))))
    ) {
      return cloneAskResponse(
        PRESET_ASK_RESPONSES.jwt,
        trimmed || PRESET_ASK_RESPONSES.jwt.query
      );
    }
    if (
      q.includes('checkout') &&
      (q.includes('flow') || q.includes('request')) &&
      !q.includes('fraud') &&
      !q.includes('timeout')
    ) {
      return cloneAskResponse(
        PRESET_ASK_RESPONSES.checkout,
        trimmed || PRESET_ASK_RESPONSES.checkout.query
      );
    }
    if (
      q.includes('changed most') ||
      q.includes('most changed') ||
      q.includes('six months') ||
      q.includes('churn')
    ) {
      return cloneAskResponse(
        PRESET_ASK_RESPONSES.churn,
        trimmed || PRESET_ASK_RESPONSES.churn.query
      );
    }

    // Deterministic grounded fallback search across seeded modules, files, symbols, commits, ADRs, and inferred conventions
    const { terms, exactPhrases } = extractSearchTokens(q);
    const hasSearchTokens = terms.length > 0 || exactPhrases.length > 0;

    const rankAndFilter = <T>(
      items: T[],
      getHaystack: (item: T) => string,
      getPrimary: (item: T) => string[],
      limit: number
    ): T[] => {
      if (!hasSearchTokens) return [];
      const scored = items
        .map((item) => ({
          item,
          score: scoreTextMatch(
            getHaystack(item).toLowerCase(),
            terms,
            exactPhrases,
            getPrimary(item)
          ),
        }))
        .filter((entry) => entry.score > 0)
        .sort((a, b) => b.score - a.score);
      if (scored.length === 0) return [];
      const topScore = scored[0].score;
      // If a high-confidence exact identifier/phrase matched (>= 5), suppress weak generic noise
      const minThreshold = topScore >= 5 ? 4 : 1;
      return scored
        .filter((entry) => entry.score >= minThreshold)
        .slice(0, limit)
        .map((entry) => entry.item);
    };

    const matchedModules = rankAndFilter(
      SEED_MODULES,
      (m) =>
        `${m.id} ${m.name} ${m.language} ${m.owner ?? 'unowned'} ${m.team} ${m.description} ${m.riskReason ?? ''} ${m.publicApis.join(' ')} ${m.databaseTables.join(' ')} ${m.testSuites.join(' ')}`,
      (m) => [m.id, m.name, ...m.publicApis, ...m.databaseTables],
      4
    );

    const matchedFiles = rankAndFilter(
      SEED_FILES,
      (f) => `${f.path} ${f.moduleId} ${f.summary} ${f.owner ?? 'unowned'} ${f.lastModifiedCommit}`,
      (f) => [f.path, f.lastModifiedCommit],
      3
    );

    const matchedSymbols = rankAndFilter(
      SEED_SYMBOLS,
      (s) => `${s.name} ${s.signature} ${s.filePath} ${s.summary}`,
      (s) => [s.name, s.filePath],
      3
    );

    const matchedCommits = rankAndFilter(
      getSortedCommits(),
      (c) =>
        `${c.shortSha} ${c.sha} ${c.title} ${c.message} ${c.author} ${c.tag ?? ''} ${c.changedFiles.join(' ')} ${c.affectedModules.join(' ')}`,
      (c) => [c.shortSha, c.sha, ...(c.tag ? [c.tag] : [])],
      3
    );

    const matchedDecisions = rankAndFilter(
      SEED_DECISIONS,
      (d) =>
        `${d.id} ${d.code} ${d.title} ${d.owner} ${d.context} ${d.documentedRationale} ${d.consequences.join(' ')} ${d.alternativesConsidered.map((a) => `${a.option} ${a.pros} ${a.cons} ${a.rejectedReason}`).join(' ')} ${d.relatedModules.join(' ')} ${d.relatedFiles.join(' ')}`,
      (d) => [d.id, d.code],
      2
    );

    const matchedUndocumented = rankAndFilter(
      SEED_UNDOCUMENTED_DECISIONS,
      (u) =>
        `${u.id} ${u.title} ${u.detectedFrom} ${u.observedPattern} ${u.inferredRationale} ${u.affectedModules.join(' ')} ${u.relatedFiles.join(' ')}`,
      (u) => [u.id, u.title],
      2
    );

    const matchedWatchlist = rankAndFilter(
      SEED_WATCHLIST,
      (w) => `${w.id} ${w.title} ${w.category} ${w.moduleId} ${w.metric} ${w.summary} watchlist`,
      (w) => [w.moduleId, w.category],
      2
    );

    const hasMatches =
      matchedModules.length > 0 ||
      matchedFiles.length > 0 ||
      matchedSymbols.length > 0 ||
      matchedCommits.length > 0 ||
      matchedDecisions.length > 0 ||
      matchedUndocumented.length > 0 ||
      matchedWatchlist.length > 0;

    if (!hasMatches) {
      askCounter += 1;
      return {
        id: `ask-fallback-${askCounter}`,
        query: trimmed,
        createdAt: new Date().toISOString(),
        conclusion: `No direct match for "${trimmed}" was found in the seeded acme/commerce-api knowledge index. Try asking about validateUser(), JWT authentication, Redis checkout caching, the orders ↔ payments cycle, or checkout request flow.`,
        confidence: 'Low',
        confidenceNote:
          'Demo keyword & graph lookup found 0 matching symbols, ADRs, files, or commits. CodeDNA refuses to fabricate unsupported claims.',
        assertions: [
          {
            statement: `No documented evidence or symbol references matched "${trimmed}" in the seeded snapshot.`,
            evidenceType: 'not_found',
          },
        ],
        reasoningSteps: [
          `Searched ${SEED_MODULES.length} seeded modules, ${SEED_FILES.length} indexed key files, ${SEED_SYMBOLS.length} symbols, ${SEED_COMMITS.length} commits, ${SEED_DECISIONS.length} ADRs, and ${SEED_UNDOCUMENTED_DECISIONS.length} inferred conventions.`,
          'Returned an explicit "Not found" status instead of inventing unverified rationale.',
        ],
        affectedComponents: [],
        evidence: [],
        retrievalTrace: [
          { method: 'Keyword', used: true, hits: 0, latencyMs: 2, summary: '0 lexical hits in seeded modules/files/commits/ADRs.' },
          { method: 'Graph', used: true, hits: 0, latencyMs: 2, summary: 'No matching node or symbol anchor found.' },
          { method: 'Git history', used: true, hits: 0, latencyMs: 3, summary: 'No matching commit messages or changed files.' },
          { method: 'Vector', used: false, hits: 0, latencyMs: 0, summary: 'Live vector index disabled in local demo mode.' },
        ],
      };
    }

    const evidence = [
      ...matchedDecisions.map((d) => ({
        id: `ev-${d.id}`,
        title: `${d.code}: ${d.title}`,
        kind: 'adr' as const,
        reference: `${d.code} · ${d.status} · ${d.date} · ${d.owner}`,
        snippet: d.documentedRationale,
        evidenceType: 'documented' as const,
        author: d.owner,
        date: d.date,
        href: `/decisions?decision=${encodeURIComponent(d.id)}`,
      })),
      ...matchedUndocumented.map((u) => ({
        id: `ev-${u.id}`,
        title: `Undocumented convention: ${u.title}`,
        kind: 'graph_inference' as const,
        reference: `${u.detectedFrom} · ${u.confidence} confidence`,
        snippet: u.observedPattern,
        evidenceType: 'inferred' as const,
        href: '/decisions#undocumented',
      })),
      ...matchedCommits.map((c) => ({
        id: `ev-${c.shortSha}`,
        title: c.title,
        kind: 'commit' as const,
        reference: `${c.shortSha} · ${c.date} · ${c.author}`,
        snippet: c.message,
        evidenceType: 'documented' as const,
        author: c.author,
        date: c.date,
        href: `/timeline?commit=${encodeURIComponent(c.shortSha)}`,
      })),
      ...matchedFiles.map((f) => ({
        id: `ev-${f.id}`,
        title: f.path,
        kind: 'file' as const,
        reference: `${f.moduleId} · ${f.linesOfCode} LOC · last commit ${f.lastModifiedCommit}`,
        snippet: f.summary,
        evidenceType: 'documented' as const,
        href: `/architecture?module=${encodeURIComponent(f.moduleId)}`,
      })),
      ...matchedSymbols
        .filter((s) => !matchedFiles.some((f) => f.path === s.filePath))
        .map((s) => {
          const impactTarget = resolveImpactTargetForSymbol(s.name, s.id);
          return {
            id: `ev-${s.id}`,
            title: s.signature,
            kind: 'file' as const,
            reference: `${s.filePath}:${s.lineRange}`,
            snippet: s.summary,
            evidenceType: 'documented' as const,
            href: impactTarget
              ? `/impact?target=${encodeURIComponent(impactTarget.id)}`
              : `/architecture?module=${encodeURIComponent(s.moduleId)}`,
          };
        }),
      ...matchedWatchlist.map((w) => ({
        id: `ev-${w.id}`,
        title: w.title,
        kind: 'graph_inference' as const,
        reference: `Watchlist (${w.severity.toUpperCase()}) · ${w.metric}`,
        snippet: w.summary,
        evidenceType: w.evidenceType,
        href: w.href,
      })),
      ...matchedModules.map((m) => ({
        id: `ev-${m.id}`,
        title: m.name,
        kind: 'file' as const,
        reference: `${m.path} · ${m.fileCount} files · ${m.language}`,
        snippet: m.description,
        evidenceType: 'inferred' as const,
        href: `/architecture?module=${encodeURIComponent(m.id)}`,
      })),
    ];

    const componentModuleIds = new Set<string>();
    const affectedComponents = [
      ...matchedModules.map((m) => {
        componentModuleIds.add(m.id);
        return {
          name: m.name,
          moduleId: m.id,
          role: `${m.language} · ${m.owner ?? 'Unassigned'}`,
          href: `/architecture?module=${encodeURIComponent(m.id)}`,
        };
      }),
      ...matchedSymbols
        .filter((s) => !componentModuleIds.has(s.moduleId))
        .map((s) => {
          componentModuleIds.add(s.moduleId);
          const impactTarget = resolveImpactTargetForSymbol(s.name, s.id);
          return {
            name: s.name,
            moduleId: s.moduleId,
            role: `${s.filePath}:${s.lineRange}`,
            href: impactTarget
              ? `/impact?target=${encodeURIComponent(impactTarget.id)}`
              : `/architecture?module=${encodeURIComponent(s.moduleId)}`,
          };
        }),
      ...matchedFiles
        .filter((f) => !componentModuleIds.has(f.moduleId))
        .map((f) => {
          componentModuleIds.add(f.moduleId);
          return {
            name: f.path,
            moduleId: f.moduleId,
            role: `${f.language} · ${f.linesOfCode} LOC`,
            href: `/architecture?module=${encodeURIComponent(f.moduleId)}`,
          };
        }),
      ...matchedWatchlist
        .filter((w) => !componentModuleIds.has(w.moduleId))
        .map((w) => {
          componentModuleIds.add(w.moduleId);
          return {
            name: w.moduleId,
            moduleId: w.moduleId,
            role: `${w.metric} (${w.severity})`,
            href: w.href,
          };
        }),
    ];

    const extractedTokens = Array.from(new Set([...exactPhrases, ...terms]));

    askCounter += 1;
    return {
      id: `ask-query-${askCounter}`,
      query: trimmed,
      createdAt: new Date().toISOString(),
      conclusion: `Found ${matchedModules.length} module(s), ${matchedFiles.length + matchedSymbols.length} file/symbol match(es), ${matchedCommits.length} commit(s), ${matchedDecisions.length} ADR(s), and ${matchedWatchlist.length} watchlist signal(s) in the seeded acme/commerce-api repository matching "${trimmed}".`,
      confidence:
        matchedDecisions.length > 0 || matchedCommits.length > 0 || matchedSymbols.length > 0
          ? 'Medium'
          : 'Low',
      confidenceNote:
        'Synthesized deterministically from seeded keyword & graph matches in demo mode.',
      assertions: [
        ...(matchedModules.length > 0
          ? [
              {
                statement: `Matched modules: ${matchedModules.map((m) => m.name).join(', ')}.`,
                evidenceType: 'inferred' as const,
              },
            ]
          : []),
        ...(matchedFiles.length > 0 || matchedSymbols.length > 0
          ? [
              {
                statement: `Indexed artifacts: ${[...matchedSymbols.map((s) => s.name), ...matchedFiles.map((f) => f.path)].join(', ')}.`,
                evidenceType: 'documented' as const,
              },
            ]
          : []),
        ...(matchedWatchlist.length > 0
          ? [
              {
                statement: `Watchlist risks flagged: ${matchedWatchlist.map((w) => w.title).join('; ')}.`,
                evidenceType: 'inferred' as const,
              },
            ]
          : []),
        ...(matchedDecisions.length > 0
          ? [
              {
                statement: `Documented context exists in ${matchedDecisions.map((d) => d.code).join(', ')}.`,
                evidenceType: 'documented' as const,
              },
            ]
          : matchedUndocumented.length > 0
            ? [
                {
                  statement: `Inferred undocumented convention: ${matchedUndocumented.map((u) => u.title).join(', ')}.`,
                  evidenceType: 'inferred' as const,
                },
              ]
            : [
                {
                  statement: 'No formal ADR specifically addresses this query in the seeded repository.',
                  evidenceType: 'not_found' as const,
                },
              ]),
      ],
      reasoningSteps: [
        `Extracted search terms: ${extractedTokens.length > 0 ? extractedTokens.join(', ') : trimmed}.`,
        `Matched ${matchedModules.length} module(s), ${matchedFiles.length} file(s), ${matchedSymbols.length} symbol(s), ${matchedCommits.length} commit(s), ${matchedDecisions.length} ADR(s), ${matchedUndocumented.length} inferred convention(s), and ${matchedWatchlist.length} watchlist signal(s).`,
      ],
      affectedComponents,
      evidence,
      retrievalTrace: [
        {
          method: 'Keyword',
          used: true,
          hits: evidence.length,
          latencyMs: 4,
          summary: `Matched ${evidence.length} seeded records against query tokens.`,
        },
        {
          method: 'Graph',
          used: matchedModules.length > 0 || matchedSymbols.length > 0,
          hits: matchedModules.length + matchedSymbols.length,
          latencyMs: 3,
          summary: 'Resolved module metadata, symbols, and public API boundaries.',
        },
        {
          method: 'Git history',
          used: matchedCommits.length > 0,
          hits: matchedCommits.length,
          latencyMs: 4,
          summary: 'Scanned seeded commit messages and changed file lists.',
        },
        {
          method: 'Vector',
          used: false,
          hits: 0,
          latencyMs: 0,
          summary: 'Simulated demo mode uses deterministic lookup rather than live Qdrant embeddings.',
        },
      ],
    };
  },

  async getImpactTargets(): Promise<ImpactTarget[]> {
    return IMPACT_TARGETS.map((t) => ({ ...t }));
  },

  async runImpactAnalysis(
    targetId: string,
    changeType: ChangeType
  ): Promise<ImpactAnalysisResult> {
    // TODO(api): replace with POST /impact-analysis { targetId, changeType }
    await delay(280);
    return computeImpactAnalysis(targetId, changeType);
  },

  async getDecisionsData(): Promise<{
    decisions: DecisionRecord[];
    undocumented: UndocumentedDecision[];
  }> {
    // TODO(api): replace with GET /repositories/:id/decisions
    await delay(110);
    return {
      decisions: SEED_DECISIONS.map((d) => ({
        ...d,
        relatedModules: [...d.relatedModules],
        relatedFiles: [...d.relatedFiles],
        alternativesConsidered: d.alternativesConsidered.map((a) => ({ ...a })),
        consequences: [...d.consequences],
        laterRelatedCommits: [...d.laterRelatedCommits],
      })),
      undocumented: SEED_UNDOCUMENTED_DECISIONS.map((u) => ({
        ...u,
        affectedModules: [...u.affectedModules],
        relatedFiles: [...u.relatedFiles],
      })),
    };
  },

  async getOnboardingData(): Promise<{
    steps: OnboardingStep[];
    modules: ModuleRecord[];
  }> {
    await delay(100);
    return {
      steps: ONBOARDING_STEPS.map((s) => ({
        ...s,
        objectives: [...s.objectives],
        artifacts: s.artifacts.map((a) => ({ ...a })),
      })),
      modules: SEED_MODULES.map((m) => ({
        ...m,
        publicApis: [...m.publicApis],
        databaseTables: [...m.databaseTables],
        testSuites: [...m.testSuites],
        linkedAdrIds: [...m.linkedAdrIds],
        position: { ...m.position },
      })),
    };
  },

  getGlobalSearchIndex(): SearchHit[] {
    const pages: SearchHit[] = [
      { id: 'pg-overview', kind: 'page', title: 'Overview', subtitle: 'Executive architecture summary & health', href: '/', keywords: 'home summary health overview' },
      { id: 'pg-arch', kind: 'page', title: 'Architecture Explorer', subtitle: 'Interactive dependency graph & path tracer', href: '/architecture', keywords: 'graph nodes edges dependencies circular' },
      { id: 'pg-ask', kind: 'page', title: 'Ask Codebase', subtitle: 'Grounded architecture assistant & evidence', href: '/ask', keywords: 'ai assistant query question evidence' },
      { id: 'pg-timeline', kind: 'page', title: 'Temporal Timeline', subtitle: 'Commit milestones & architecture diff mode', href: '/timeline', keywords: 'history commits diff auth evolution' },
      { id: 'pg-impact', kind: 'page', title: 'Impact Analysis', subtitle: 'Simulate symbol/module change blast radius', href: '/impact', keywords: 'blast radius risk dependents tests' },
      { id: 'pg-decisions', kind: 'page', title: 'Architecture Decisions', subtitle: 'ADRs & inferred undocumented conventions', href: '/decisions', keywords: 'adr redis jwt decisions' },
      { id: 'pg-onboarding', kind: 'page', title: 'Developer Onboarding', subtitle: '5-step guided learning path for acme/commerce-api', href: '/onboarding', keywords: 'guide learning new engineer steps' },
    ];

    const modules: SearchHit[] = SEED_MODULES.map((m) => ({
      id: `mod-${m.id}`,
      kind: 'module',
      title: m.name,
      subtitle: `${m.language} · ${m.fileCount} files · ${m.owner ?? 'Unowned'}`,
      href: `/architecture?module=${encodeURIComponent(m.id)}`,
      keywords: `${m.name} ${m.team} ${m.description} ${m.publicApis.join(' ')} ${m.databaseTables.join(' ')}`,
    }));

    const files: SearchHit[] = SEED_FILES.map((f) => ({
      id: `file-${f.id}`,
      kind: 'file',
      title: f.path,
      subtitle: `${f.language} · ${f.linesOfCode} LOC`,
      href: `/architecture?module=${encodeURIComponent(f.moduleId)}`,
      keywords: `${f.path} ${f.owner ?? 'unowned'} ${f.summary}`,
    }));

    const symbols: SearchHit[] = SEED_SYMBOLS.map((s) => {
      const impactTarget = resolveImpactTargetForSymbol(s.name, s.id);
      return {
        id: s.id,
        kind: 'symbol',
        title: s.name,
        subtitle: `${s.filePath}:${s.lineRange}`,
        href: impactTarget
          ? `/impact?target=${encodeURIComponent(impactTarget.id)}`
          : `/architecture?module=${encodeURIComponent(s.moduleId)}`,
        keywords: `${s.name} ${s.signature} ${s.filePath} ${s.summary}`,
      };
    });

    const decisions: SearchHit[] = [
      ...SEED_DECISIONS.map((d) => ({
        id: d.id,
        kind: 'decision' as const,
        title: `${d.code}: ${d.title}`,
        subtitle: `${d.status} · ${d.date} · ${d.owner}`,
        href: `/decisions?decision=${encodeURIComponent(d.id)}`,
        keywords: `${d.code} ${d.title} ${d.context} ${d.relatedModules.join(' ')}`,
      })),
      ...SEED_UNDOCUMENTED_DECISIONS.map((u) => ({
        id: u.id,
        kind: 'decision' as const,
        title: `Undocumented: ${u.title}`,
        subtitle: `Inferred (${u.confidence}) · ${u.affectedModules.slice(0, 2).join(', ')}`,
        href: '/decisions#undocumented',
        keywords: `${u.title} ${u.detectedFrom} ${u.observedPattern} ${u.affectedModules.join(' ')}`,
      })),
    ];

    const commits: SearchHit[] = getSortedCommits().map((c) => ({
      id: `commit-${c.shortSha}`,
      kind: 'commit',
      title: `${c.shortSha} — ${c.title}`,
      subtitle: `${c.date} · ${c.author}`,
      href: `/timeline?commit=${encodeURIComponent(c.shortSha)}`,
      keywords: `${c.shortSha} ${c.sha} ${c.tag ?? ''} ${c.title} ${c.message} ${c.affectedModules.join(' ')}`,
    }));

    return [...pages, ...symbols, ...modules, ...files, ...decisions, ...commits];
  },
};
