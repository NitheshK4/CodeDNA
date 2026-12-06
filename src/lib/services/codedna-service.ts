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
  async getRepositoryOverview(): Promise<{
    repository: RepositoryMeta;
    modules: ModuleRecord[];
    edges: GraphEdge[];
    recentCommits: CommitRecord[];
    watchlist: WatchlistItem[];
  }> {
    // TODO(api): replace with GET /repositories/:id/overview
    await delay(120);
    return {
      repository: DEMO_REPOSITORY,
      modules: SEED_MODULES,
      edges: SEED_GRAPH_EDGES,
      recentCommits: SEED_COMMITS.slice(0, 5),
      watchlist: SEED_WATCHLIST,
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
      modules: SEED_MODULES,
      edges: SEED_GRAPH_EDGES,
      files: SEED_FILES,
      symbols: SEED_SYMBOLS,
      commits: SEED_COMMITS,
      decisions: SEED_DECISIONS,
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
      commits: SEED_COMMITS,
      decisions: SEED_DECISIONS,
      modules: SEED_MODULES,
    };
  },

  async getAskInitialState(): Promise<{
    suggestedQuestions: string[];
    defaultResponse: AskResponse;
  }> {
    await delay(80);
    return {
      suggestedQuestions: SUGGESTED_QUESTIONS,
      defaultResponse: PRESET_ASK_RESPONSES.validateuser,
    };
  },

  async askCodebase(rawQuery: string): Promise<AskResponse> {
    // TODO(api): replace with POST /ask { repositoryId, query }
    await delay(320);
    const q = rawQuery.trim().toLowerCase();

    if (q.includes('validateuser') || (q.includes('delete') && q.includes('validate'))) {
      return { ...PRESET_ASK_RESPONSES.validateuser, query: rawQuery.trim() || PRESET_ASK_RESPONSES.validateuser.query };
    }
    if (q.includes('jwt') || (q.includes('auth') && (q.includes('why') || q.includes('switch') || q.includes('migrate')))) {
      return { ...PRESET_ASK_RESPONSES.jwt, query: rawQuery.trim() || PRESET_ASK_RESPONSES.jwt.query };
    }
    if (q.includes('checkout') && (q.includes('flow') || q.includes('request') || q.includes('explain'))) {
      return { ...PRESET_ASK_RESPONSES.checkout, query: rawQuery.trim() || PRESET_ASK_RESPONSES.checkout.query };
    }
    if (
      q.includes('changed most') ||
      q.includes('most changed') ||
      q.includes('six months') ||
      q.includes('churn')
    ) {
      return { ...PRESET_ASK_RESPONSES.churn, query: rawQuery.trim() || PRESET_ASK_RESPONSES.churn.query };
    }

    // Deterministic grounded fallback search across seeded modules, commits, and ADRs
    const terms = q.split(/[^a-z0-9_/-]+/).filter((t) => t.length >= 3);

    const matchedModules = SEED_MODULES.filter((m) =>
      terms.some(
        (t) =>
          m.name.toLowerCase().includes(t) ||
          m.description.toLowerCase().includes(t) ||
          m.publicApis.some((a) => a.toLowerCase().includes(t))
      )
    ).slice(0, 4);

    const matchedCommits = SEED_COMMITS.filter((c) =>
      terms.some(
        (t) =>
          c.title.toLowerCase().includes(t) ||
          c.message.toLowerCase().includes(t) ||
          c.changedFiles.some((f) => f.toLowerCase().includes(t))
      )
    ).slice(0, 3);

    const matchedDecisions = SEED_DECISIONS.filter((d) =>
      terms.some(
        (t) =>
          d.title.toLowerCase().includes(t) ||
          d.context.toLowerCase().includes(t) ||
          d.documentedRationale.toLowerCase().includes(t)
      )
    ).slice(0, 2);

    const hasMatches =
      matchedModules.length > 0 || matchedCommits.length > 0 || matchedDecisions.length > 0;

    if (!hasMatches) {
      return {
        id: `ask-fallback-${Date.now()}`,
        query: rawQuery.trim(),
        createdAt: new Date().toISOString(),
        conclusion: `No direct match for "${rawQuery.trim()}" was found in the seeded acme/commerce-api knowledge index. Try asking about validateUser(), JWT authentication, Redis checkout caching, the orders ↔ payments cycle, or checkout request flow.`,
        confidence: 'Low',
        confidenceNote:
          'Demo keyword & graph lookup found 0 matching symbols, ADRs, or commits. CodeDNA refuses to fabricate unsupported claims.',
        assertions: [
          {
            statement: `No documented evidence or symbol references matched "${rawQuery.trim()}" in the seeded snapshot.`,
            evidenceType: 'not_found',
          },
        ],
        reasoningSteps: [
          'Searched 31 seeded modules, 12 indexed key files, 8 commits, and 5 ADRs.',
          'Returned an explicit "Not found" status instead of inventing unverified rationale.',
        ],
        affectedComponents: [],
        evidence: [],
        retrievalTrace: [
          { method: 'Keyword', used: true, hits: 0, latencyMs: 2, summary: '0 lexical hits in seeded modules/commits/ADRs.' },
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
        href: `/decisions?decision=${d.id}`,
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
        href: `/timeline?commit=${c.shortSha}`,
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

    return {
      id: `ask-query-${Date.now()}`,
      query: rawQuery.trim(),
      createdAt: new Date().toISOString(),
      conclusion: `Found ${matchedModules.length} related module(s), ${matchedCommits.length} commit(s), and ${matchedDecisions.length} ADR(s) in the seeded acme/commerce-api repository matching "${rawQuery.trim()}".`,
      confidence: matchedDecisions.length > 0 || matchedCommits.length > 0 ? 'Medium' : 'Low',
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
        ...(matchedDecisions.length > 0
          ? [
              {
                statement: `Documented context exists in ${matchedDecisions.map((d) => d.code).join(', ')}.`,
                evidenceType: 'documented' as const,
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
        `Extracted search terms: ${terms.join(', ')}.`,
        `Matched ${matchedModules.length} module(s), ${matchedCommits.length} commit(s), and ${matchedDecisions.length} ADR(s).`,
      ],
      affectedComponents: matchedModules.map((m) => ({
        name: m.name,
        moduleId: m.id,
        role: `${m.language} · ${m.owner ?? 'Unassigned'}`,
        href: `/architecture?module=${encodeURIComponent(m.id)}`,
      })),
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
          used: matchedModules.length > 0,
          hits: matchedModules.length,
          latencyMs: 3,
          summary: 'Resolved module metadata and public API boundaries.',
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
    return IMPACT_TARGETS;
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
      decisions: SEED_DECISIONS,
      undocumented: SEED_UNDOCUMENTED_DECISIONS,
    };
  },

  async getOnboardingData(): Promise<{
    steps: OnboardingStep[];
    modules: ModuleRecord[];
  }> {
    await delay(100);
    return {
      steps: ONBOARDING_STEPS,
      modules: SEED_MODULES,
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
      keywords: `${m.name} ${m.description} ${m.publicApis.join(' ')}`,
    }));

    const files: SearchHit[] = SEED_FILES.map((f) => ({
      id: `file-${f.id}`,
      kind: 'file',
      title: f.path,
      subtitle: `${f.language} · ${f.linesOfCode} LOC`,
      href: `/architecture?module=${encodeURIComponent(f.moduleId)}`,
      keywords: `${f.path} ${f.summary}`,
    }));

    const symbols: SearchHit[] = SEED_SYMBOLS.map((s) => ({
      id: `sym-${s.id}`,
      kind: 'symbol',
      title: s.name,
      subtitle: `${s.filePath}:${s.lineRange}`,
      href: IMPACT_TARGETS.some((t) => s.id.includes(t.id) || t.symbolName.toLowerCase().includes(s.name.toLowerCase()))
        ? `/impact?target=${encodeURIComponent(
            IMPACT_TARGETS.find((t) => t.symbolName.toLowerCase().includes(s.name.toLowerCase()))?.id ?? 'validateUser'
          )}`
        : `/architecture?module=${encodeURIComponent(s.moduleId)}`,
      keywords: `${s.name} ${s.signature} ${s.filePath} ${s.summary}`,
    }));

    const decisions: SearchHit[] = SEED_DECISIONS.map((d) => ({
      id: `adr-${d.id}`,
      kind: 'decision',
      title: `${d.code}: ${d.title}`,
      subtitle: `${d.status} · ${d.date} · ${d.owner}`,
      href: `/decisions?decision=${d.id}`,
      keywords: `${d.code} ${d.title} ${d.context} ${d.relatedModules.join(' ')}`,
    }));

    const commits: SearchHit[] = SEED_COMMITS.map((c) => ({
      id: `commit-${c.shortSha}`,
      kind: 'commit',
      title: `${c.shortSha} — ${c.title}`,
      subtitle: `${c.date} · ${c.author}`,
      href: `/timeline?commit=${c.shortSha}`,
      keywords: `${c.shortSha} ${c.title} ${c.message} ${c.affectedModules.join(' ')}`,
    }));

    return [...pages, ...symbols, ...modules, ...files, ...decisions, ...commits];
  },
};
