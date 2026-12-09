'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  ArrowLeftRight,
  ArrowRight,
  Calendar,
  Download,
  FileCode2,
  GitBranch,
  GitCommitHorizontal,
  GitCompare,
  History,
  MinusCircle,
  PlusCircle,
  RotateCcw,
  Scale,
  Search,
  ShieldCheck,
  TestTube2,
  User,
  X,
} from 'lucide-react';
import { useApp } from '@/components/providers/app-context';
import { codeDnaService } from '@/lib/services/codedna-service';
import {
  formatCommitMarkdown,
  formatTimelineDiffMarkdown,
  triggerTextDownload,
} from '@/lib/services/report-export';
import { CommitRecord, DecisionRecord } from '@/lib/types/codedna';
import {
  EvidenceBadge,
  SkeletonBlock,
  SurfaceCard,
} from '@/components/ui/primitives';
import { CopyButton } from '@/components/ui/copy-button';
import { cn, formatShortDate } from '@/lib/utils';

interface TimelinePayload {
  commits: CommitRecord[];
  decisions: DecisionRecord[];
}

const VALID_CATEGORIES = new Set([
  'all',
  'auth',
  'cache',
  'orders',
  'payments',
  'api',
  'database',
  'reliability',
]);

export function TimelineView() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { pushToast } = useApp();

  const urlSearchQuery = searchParams.get('q') ?? '';
  const [data, setData] = useState<TimelinePayload | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [draftQuery, setDraftQuery] = useState<string | null>(null);
  const mountedRef = useRef(false);
  const lastSyncedUrlQRef = useRef<string | null>(null);
  const searchQuery = draftQuery ?? urlSearchQuery;

  const commitParam = searchParams.get('commit');
  const selectedSha = commitParam ?? 'a74c903';
  const rawCategory = searchParams.get('category') ?? 'all';
  const categoryFilter = VALID_CATEGORIES.has(rawCategory) ? rawCategory : 'all';
  const rawAuthor = searchParams.get('author') ?? 'all';
  const yearParam = searchParams.get('year');
  const dateFilter: 'all' | '2026' | '2025' =
    yearParam === '2026' || yearParam === '2025' ? yearParam : 'all';
  const milestonesOnly = searchParams.get('milestones') === 'true';
  const compareMode = searchParams.get('compare') === 'true';
  const fromParam = searchParams.get('from');
  const toParam = searchParams.get('to');

  const updateTimelineParams = useCallback(
    (updates: Record<string, string | null>) => {
      const next = new URLSearchParams(searchParams.toString());
      Object.entries(updates).forEach(([k, v]) => {
        if (v === null || v === '') next.delete(k);
        else next.set(k, v);
      });
      const qs = next.toString();
      router.replace(qs ? `/timeline?${qs}` : '/timeline', { scroll: false });
    },
    [router, searchParams]
  );

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // Sync URL ?q= updates without overwriting active user typing
  useEffect(() => {
    if (lastSyncedUrlQRef.current !== null && lastSyncedUrlQRef.current === urlSearchQuery) {
      lastSyncedUrlQRef.current = null;
      return;
    }
    queueMicrotask(() => {
      if (mountedRef.current) {
        setDraftQuery(null);
      }
    });
  }, [urlSearchQuery]);

  // Debounce draftQuery -> URL ?q= sync
  useEffect(() => {
    if (draftQuery === null) return;
    const trimmed = draftQuery.trim();
    if (trimmed === urlSearchQuery) return;
    const timer = window.setTimeout(() => {
      lastSyncedUrlQRef.current = trimmed;
      updateTimelineParams({ q: trimmed || null });
    }, 180);
    return () => window.clearTimeout(timer);
  }, [draftQuery, updateTimelineParams, urlSearchQuery]);

  const retryLoad = useCallback(() => {
    setLoadError(null);
    codeDnaService
      .getTimelineData()
      .then((res) => {
        if (mountedRef.current) {
          setLoadError(null);
          setData({ commits: res.commits, decisions: res.decisions });
        }
      })
      .catch(() => {
        if (mountedRef.current) {
          setLoadError('Failed to load temporal commit timeline.');
        }
      });
  }, []);

  useEffect(() => {
    let active = true;
    codeDnaService
      .getTimelineData()
      .then((res) => {
        if (active && mountedRef.current) {
          setLoadError(null);
          setData({ commits: res.commits, decisions: res.decisions });
        }
      })
      .catch(() => {
        if (active && mountedRef.current) {
          setLoadError('Failed to load temporal commit timeline.');
        }
      });
    return () => {
      active = false;
    };
  }, []);

  const commitsNewestFirst = useMemo(() => {
    if (!data) return [];
    return [...data.commits].sort((a, b) => b.date.localeCompare(a.date));
  }, [data]);

  const compareFromSha = useMemo(() => {
    if (!data) return 'c41a09e';
    if (fromParam && data.commits.some((c) => c.shortSha === fromParam)) {
      return fromParam;
    }
    return 'c41a09e';
  }, [data, fromParam]);

  const compareToSha = useMemo(() => {
    if (!data) return 'a74c903';
    if (toParam && data.commits.some((c) => c.shortSha === toParam)) {
      return toParam;
    }
    return 'a74c903';
  }, [data, toParam]);

  const authMilestones = useMemo(() => {
    return commitsNewestFirst
      .filter((c) => c.isMilestone)
      .sort((a, b) => (a.milestoneOrder ?? 0) - (b.milestoneOrder ?? 0));
  }, [commitsNewestFirst]);

  const authors = useMemo(() => {
    return Array.from(new Set(commitsNewestFirst.map((c) => c.author)));
  }, [commitsNewestFirst]);

  const authorFilter =
    rawAuthor === 'all' || authors.includes(rawAuthor) ? rawAuthor : 'all';

  const filteredCommits = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return commitsNewestFirst.filter((c) => {
      if (categoryFilter !== 'all' && c.category !== categoryFilter) return false;
      if (authorFilter !== 'all' && c.author !== authorFilter) return false;
      if (dateFilter !== 'all' && !c.date.startsWith(dateFilter)) return false;
      if (milestonesOnly && !c.isMilestone) return false;
      if (q) {
        const matches =
          c.title.toLowerCase().includes(q) ||
          c.message.toLowerCase().includes(q) ||
          c.shortSha.toLowerCase().includes(q) ||
          c.sha.toLowerCase().includes(q) ||
          c.changedFiles.some((f) => f.toLowerCase().includes(q)) ||
          c.affectedModules.some((m) => m.toLowerCase().includes(q));
        if (!matches) return false;
      }
      return true;
    });
  }, [authorFilter, categoryFilter, commitsNewestFirst, dateFilter, milestonesOnly, searchQuery]);

  const topTouchedModules = useMemo(() => {
    const counts = new Map<string, number>();
    for (const commit of filteredCommits) {
      for (const mod of new Set(commit.affectedModules)) {
        if (mod === 'tests') continue;
        counts.set(mod, (counts.get(mod) ?? 0) + 1);
      }
    }
    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3);
  }, [filteredCommits]);

  const hasActiveFilters =
    categoryFilter !== 'all' ||
    authorFilter !== 'all' ||
    dateFilter !== 'all' ||
    milestonesOnly ||
    searchQuery.trim().length > 0;

  const resetTimelineFilters = () => {
    setDraftQuery(null);
    updateTimelineParams({
      q: null,
      category: null,
      author: null,
      year: null,
      milestones: null,
    });
  };

  const hasValidCommitParam =
    !commitParam ||
    !data ||
    data.commits.some(
      (c) => c.shortSha === commitParam || c.sha === commitParam
    );

  const handleDownloadMarkdown = useCallback(
    (filename: string, content: string, description: string) => {
      const downloaded = triggerTextDownload(
        filename,
        content,
        'text/markdown;charset=utf-8'
      );
      if (!downloaded) {
        pushToast({
          title: 'Download failed',
          description: `Unable to export ${filename} in this browser environment.`,
          variant: 'warning',
        });
        return;
      }
      pushToast({
        title: `Downloaded ${filename}`,
        description,
        variant: 'success',
      });
    },
    [pushToast]
  );

  const selectedCommit = useMemo(() => {
    if (filteredCommits.length === 0) return null;
    return (
      filteredCommits.find(
        (c) => c.shortSha === selectedSha || c.sha === selectedSha
      ) ?? filteredCommits[0]
    );
  }, [filteredCommits, selectedSha]);

  // Compute deterministic aggregate diff between two commits sorted chronologically
  const comparisonDiff = useMemo(() => {
    if (commitsNewestFirst.length === 0) return null;
    const chronological = [...commitsNewestFirst].sort((a, b) =>
      a.date.localeCompare(b.date)
    );
    const fromIdx = chronological.findIndex((c) => c.shortSha === compareFromSha);
    const toIdx = chronological.findIndex((c) => c.shortSha === compareToSha);
    if (fromIdx === -1 || toIdx === -1) return null;

    const isSameCommit = fromIdx === toIdx;
    const isReversed = fromIdx > toIdx;
    const startIdx = Math.min(fromIdx, toIdx);
    const endIdx = Math.max(fromIdx, toIdx);
    const fromCommit = chronological[startIdx];
    const toCommit = chronological[endIdx];
    const spanCommits = chronological.slice(startIdx + 1, endIdx + 1);

    const addedSet = new Set<string>();
    const removedSet = new Set<string>();
    const changedSet = new Set<string>();
    for (const c of spanCommits) {
      for (const m of c.diff.addedModules) {
        if (removedSet.has(m)) removedSet.delete(m);
        else addedSet.add(m);
      }
      for (const m of c.diff.removedModules) {
        if (addedSet.has(m)) addedSet.delete(m);
        else removedSet.add(m);
      }
      for (const m of c.diff.changedModules) {
        changedSet.add(m);
      }
    }
    const addedModules = Array.from(addedSet);
    const removedModules = Array.from(removedSet);
    const changedModules = Array.from(changedSet).filter((m) => !addedSet.has(m));

    const addedEdgesMap = new Map<string, CommitRecord['diff']['addedEdges'][number]>();
    const removedEdgesMap = new Map<string, CommitRecord['diff']['removedEdges'][number]>();
    for (const c of spanCommits) {
      for (const edge of c.diff.addedEdges) {
        const key = `${edge.from}->${edge.to}:${edge.type}`;
        if (removedEdgesMap.has(key)) {
          removedEdgesMap.delete(key);
        } else {
          addedEdgesMap.set(key, edge);
        }
      }
      for (const edge of c.diff.removedEdges) {
        const key = `${edge.from}->${edge.to}:${edge.type}`;
        if (addedEdgesMap.has(key)) {
          addedEdgesMap.delete(key);
        } else {
          removedEdgesMap.set(key, edge);
        }
      }
    }

    return {
      fromCommit,
      toCommit,
      isSameCommit,
      isReversed,
      commitCount: spanCommits.length,
      addedModules,
      removedModules,
      changedModules,
      addedEdges: [...addedEdgesMap.values()],
      removedEdges: [...removedEdgesMap.values()],
    };
  }, [commitsNewestFirst, compareFromSha, compareToSha]);

  if (loadError && !data) {
    return (
      <SurfaceCard className="p-6 text-center">
        <div role="alert" className="space-y-3">
          <p className="text-sm font-medium text-rose-300">{loadError}</p>
          <button
            type="button"
            onClick={retryLoad}
            className="inline-flex items-center gap-1.5 rounded-md border border-cyan-500/40 bg-cyan-500/10 px-3 py-1.5 text-xs font-medium text-cyan-200 hover:bg-cyan-500/20"
          >
            Retry
          </button>
        </div>
      </SurfaceCard>
    );
  }

  if (!data) {
    return (
      <div className="space-y-4" aria-busy="true" aria-label="Loading temporal timeline">
        <SkeletonBlock className="h-44 w-full" />
        <div className="grid gap-4 lg:grid-cols-12">
          <SkeletonBlock className="h-[460px] lg:col-span-5" />
          <SkeletonBlock className="h-[460px] lg:col-span-7" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header + Mode Switch */}
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-50">
            Temporal Architecture Timeline
          </h1>
          <p className="text-xs text-slate-400">
            Trace how modules, dependency edges, and architectural decisions evolved across Git history.
          </p>
        </div>

        <button
          type="button"
          aria-pressed={compareMode}
          onClick={() => updateTimelineParams({ compare: compareMode ? null : 'true' })}
          className={cn(
            'inline-flex items-center gap-2 rounded-md border px-3.5 py-2 text-xs font-medium transition-colors',
            compareMode
              ? 'border-indigo-400/60 bg-indigo-500/20 text-indigo-100'
              : 'border-slate-700 bg-[#111722] text-slate-200 hover:border-indigo-500/40'
          )}
        >
          <GitCompare className="h-3.5 w-3.5 text-indigo-400" aria-hidden="true" />
          {compareMode ? 'Exit comparison mode' : 'Compare two versions'}
        </button>
      </div>

      {/* Signature Temporal Auth Evolution Card */}
      <SurfaceCard className="border-indigo-500/25 bg-gradient-to-br from-[#111523] via-[#0e131c] to-[#0b0f16] p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 pb-3">
          <div>
            <div className="flex items-center gap-2">
              <History className="h-4 w-4 text-indigo-400" aria-hidden="true" />
              <h2 className="text-sm font-semibold text-slate-100">
                Authentication Architecture Evolution
              </h2>
            </div>
            <p className="mt-0.5 text-xs text-slate-400">
              Three seeded architectural shifts transforming acme/commerce-api from stateful DB sessions to short-lived JWT + rotating refresh tokens.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              updateTimelineParams({
                compare: 'true',
                from: 'c41a09e',
                to: 'a74c903',
              });
            }}
            className="rounded border border-indigo-500/35 bg-indigo-500/10 px-2.5 py-1 font-mono text-[11px] text-indigo-200 hover:bg-indigo-500/20"
          >
            Diff v1.6 → v2.4
          </button>
        </div>

        <div className="mt-4 grid gap-3 md:grid-cols-3">
          {authMilestones.map((m, idx) => {
            const isSelected = !compareMode && selectedCommit?.shortSha === m.shortSha;
            return (
              <button
                key={m.sha}
                type="button"
                aria-pressed={isSelected}
                onClick={() => {
                  updateTimelineParams({ compare: null, commit: m.shortSha });
                }}
                className={cn(
                  'relative flex flex-col justify-between rounded-lg border p-3.5 text-left transition-colors',
                  isSelected
                    ? 'border-indigo-400 bg-indigo-500/12 ring-1 ring-indigo-400/30'
                    : 'border-slate-800 bg-[#0b0f16] hover:border-indigo-500/40'
                )}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded border border-indigo-500/30 bg-indigo-500/10 px-1.5 py-0.5 font-mono text-[10px] font-medium text-indigo-300">
                      {m.milestoneLabel}
                    </span>
                    <span className="font-mono text-[10px] text-slate-400">
                      {m.tag ?? m.shortSha}
                    </span>
                  </div>
                  <h3 className="mt-2 text-xs font-semibold text-slate-100">
                    {m.title}
                  </h3>
                  <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
                    {m.diff.afterSummary}
                  </p>
                </div>

                <div className="mt-3 flex items-center justify-between border-t border-slate-800/80 pt-2 font-mono text-[10px] text-slate-400">
                  <span>{formatShortDate(m.date)} · {m.author}</span>
                  {idx < authMilestones.length - 1 ? (
                    <ArrowRight className="h-3 w-3 text-indigo-400" aria-hidden="true" />
                  ) : (
                    <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </SurfaceCard>

      {/* Comparison Mode Panel */}
      {compareMode && comparisonDiff && (
        <SurfaceCard className="border-indigo-500/35 p-5 space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-800 pb-4">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-semibold text-slate-100">
                  Side-by-Side Architecture Diff
                </h2>
                <CopyButton
                  key={`${comparisonDiff.fromCommit.shortSha}-${comparisonDiff.toCommit.shortSha}`}
                  value={formatTimelineDiffMarkdown(comparisonDiff)}
                  label="Copy diff"
                  size="xs"
                />
                <button
                  type="button"
                  onClick={() =>
                    handleDownloadMarkdown(
                      `diff-${comparisonDiff.fromCommit.shortSha}-to-${comparisonDiff.toCommit.shortSha}.md`,
                      formatTimelineDiffMarkdown(comparisonDiff),
                      `Saved architecture diff ${comparisonDiff.fromCommit.shortSha} → ${comparisonDiff.toCommit.shortSha}.`
                    )
                  }
                  className="inline-flex min-h-6 items-center gap-1 rounded border border-slate-700/90 bg-[#0b0f16] px-1.5 py-0.5 font-mono text-[10px] text-slate-300 hover:border-cyan-500/45 hover:text-cyan-200"
                >
                  <Download className="h-3 w-3" aria-hidden="true" />
                  .md
                </button>
              </div>
              <p className="text-xs text-slate-400">
                {comparisonDiff.isSameCommit
                  ? 'Selected the same baseline and target commit — choose two distinct snapshots to view transitions.'
                  : `Inspecting structural and dependency changes across ${comparisonDiff.commitCount} architectural transition(s) (${comparisonDiff.fromCommit.shortSha} → ${comparisonDiff.toCommit.shortSha}).`}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div>
                <label htmlFor="compare-from" className="block text-[10px] uppercase text-slate-400">
                  Baseline Commit
                </label>
                <select
                  id="compare-from"
                  value={compareFromSha}
                  onChange={(e) => updateTimelineParams({ from: e.target.value })}
                  className="mt-1 rounded border border-slate-700 bg-[#0b0f16] px-2.5 py-1.5 font-mono text-xs text-slate-200"
                >
                  {commitsNewestFirst.map((c) => (
                    <option key={c.sha} value={c.shortSha}>
                      {c.shortSha} {c.tag ? `(${c.tag})` : ''} · {c.date}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                aria-label="Swap baseline and target commits"
                onClick={() =>
                  updateTimelineParams({
                    from: compareToSha,
                    to: compareFromSha,
                  })
                }
                className="mt-4 rounded border border-slate-700 bg-[#0b0f16] p-1.5 text-indigo-300 hover:border-indigo-500/50 hover:text-indigo-200"
              >
                <ArrowLeftRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <div>
                <label htmlFor="compare-to" className="block text-[10px] uppercase text-slate-400">
                  Target Commit
                </label>
                <select
                  id="compare-to"
                  value={compareToSha}
                  onChange={(e) => updateTimelineParams({ to: e.target.value })}
                  className="mt-1 rounded border border-slate-700 bg-[#0b0f16] px-2.5 py-1.5 font-mono text-xs text-slate-200"
                >
                  {commitsNewestFirst.map((c) => (
                    <option key={c.sha} value={c.shortSha}>
                      {c.shortSha} {c.tag ? `(${c.tag})` : ''} · {c.date}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {comparisonDiff.isReversed && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
              <span>
                Baseline ({compareFromSha}) is newer than Target ({compareToSha}) — displaying chronological evolution from {comparisonDiff.fromCommit.shortSha} to {comparisonDiff.toCommit.shortSha}.
              </span>
              <button
                type="button"
                onClick={() =>
                  updateTimelineParams({
                    from: comparisonDiff.fromCommit.shortSha,
                    to: comparisonDiff.toCommit.shortSha,
                  })
                }
                className="rounded border border-amber-500/40 px-2 py-0.5 font-mono text-[11px] hover:bg-amber-500/20"
              >
                Align dropdowns
              </button>
            </div>
          )}

          {/* Before / After Summaries */}
          <div className="grid gap-4 md:grid-cols-2">
            <div className="rounded-lg border border-slate-800 bg-[#0b0f16] p-4">
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs font-semibold text-slate-300">
                  Before · {comparisonDiff.fromCommit.shortSha} ({formatShortDate(comparisonDiff.fromCommit.date)})
                </span>
                <EvidenceBadge type="documented" compact />
              </div>
              <p className="mt-2 text-xs font-medium text-slate-100">
                {comparisonDiff.fromCommit.title}
              </p>
              <p className="mt-1 text-xs text-slate-400">
                {comparisonDiff.fromCommit.diff.afterSummary}
              </p>
            </div>

            <div className="rounded-lg border border-indigo-500/35 bg-indigo-950/15 p-4">
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs font-semibold text-indigo-200">
                  After · {comparisonDiff.toCommit.shortSha} ({formatShortDate(comparisonDiff.toCommit.date)})
                </span>
                <EvidenceBadge type="documented" compact />
              </div>
              <p className="mt-2 text-xs font-medium text-slate-100">
                {comparisonDiff.toCommit.title}
              </p>
              <p className="mt-1 text-xs text-slate-300">
                {comparisonDiff.toCommit.diff.afterSummary}
              </p>
            </div>
          </div>

          {/* Module & Edge Delta */}
          <div className="grid gap-4 md:grid-cols-3">
            <div className="rounded-lg border border-slate-800 bg-[#0b0f16] p-3.5 space-y-3">
              <div>
                <div className="flex items-center justify-between">
                  <h3 className="font-mono text-[11px] uppercase tracking-wider text-emerald-300">
                    Added Modules ({comparisonDiff.addedModules.length})
                  </h3>
                  <EvidenceBadge type="inferred" compact />
                </div>
                {comparisonDiff.addedModules.length === 0 ? (
                  <p className="mt-2 text-xs text-slate-400">No new modules added in this range.</p>
                ) : (
                  <ul className="mt-2 space-y-1">
                    {comparisonDiff.addedModules.map((m) => (
                      <li key={m}>
                        <Link
                          href={`/architecture?module=${encodeURIComponent(m)}`}
                          className="inline-flex items-center gap-1.5 font-mono text-xs text-emerald-300 hover:underline"
                        >
                          <PlusCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          {m}
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {comparisonDiff.removedModules.length > 0 && (
                <div className="border-t border-slate-800/80 pt-2.5">
                  <h4 className="font-mono text-[11px] uppercase tracking-wider text-rose-300">
                    Removed Modules ({comparisonDiff.removedModules.length})
                  </h4>
                  <ul className="mt-1.5 space-y-1">
                    {comparisonDiff.removedModules.map((m) => (
                      <li key={m} className="flex items-center gap-1.5 font-mono text-xs text-rose-300">
                        <MinusCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        {m}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            <div className="rounded-lg border border-slate-800 bg-[#0b0f16] p-3.5">
              <div className="flex items-center justify-between">
                <h3 className="font-mono text-[11px] uppercase tracking-wider text-cyan-300">
                  Modified Modules ({comparisonDiff.changedModules.length})
                </h3>
                <EvidenceBadge type="inferred" compact />
              </div>
              {comparisonDiff.changedModules.length === 0 ? (
                <p className="mt-2 text-xs text-slate-400">No existing modules modified in this range.</p>
              ) : (
                <ul className="mt-2 flex flex-wrap gap-1.5">
                  {comparisonDiff.changedModules.map((m) => (
                    <li key={m}>
                      <Link
                        href={`/architecture?module=${encodeURIComponent(m)}`}
                        className="inline-block rounded border border-slate-700 bg-slate-900 px-2 py-0.5 font-mono text-[11px] text-cyan-200 hover:border-cyan-500/40"
                      >
                        {m}
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="rounded-lg border border-slate-800 bg-[#0b0f16] p-3.5">
              <div className="flex items-center justify-between">
                <h3 className="font-mono text-[11px] uppercase tracking-wider text-indigo-300">
                  Edge Transitions ({comparisonDiff.addedEdges.length + comparisonDiff.removedEdges.length})
                </h3>
                <EvidenceBadge type="inferred" compact />
              </div>
              {comparisonDiff.addedEdges.length === 0 && comparisonDiff.removedEdges.length === 0 ? (
                <p className="mt-2 text-xs text-slate-400">No dependency edges changed in this range.</p>
              ) : (
                <ul className="mt-2 space-y-2 text-[11px]">
                  {comparisonDiff.addedEdges.map((edge) => (
                    <li key={`add-${edge.from}-${edge.to}-${edge.type}`} className="flex items-start gap-1.5 text-emerald-300">
                      <PlusCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>
                        <strong className="font-mono">{edge.from} → {edge.to}</strong>: {edge.reason}
                      </span>
                    </li>
                  ))}
                  {comparisonDiff.removedEdges.map((edge) => (
                    <li key={`rem-${edge.from}-${edge.to}-${edge.type}`} className="flex items-start gap-1.5 text-rose-300">
                      <MinusCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>
                        <strong className="font-mono">{edge.from} ✕ {edge.to}</strong>: {edge.reason}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </SurfaceCard>
      )}

      {!hasValidCommitParam && (
        <div
          role="status"
          className="rounded-lg border border-amber-500/35 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-200"
        >
          Commit <span className="font-mono font-semibold">{commitParam}</span> was not found in the seeded history; showing{' '}
          <span className="font-mono font-semibold">{selectedCommit?.shortSha ?? 'latest'}</span>.
        </div>
      )}

      {/* Filter Bar + Vertical Timeline + Detail Pane */}
      <SurfaceCard className="p-3.5 space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative min-w-[210px] flex-1">
            <Search
              className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400"
              aria-hidden="true"
            />
            <label htmlFor="tl-search" className="visually-hidden">
              Search commits, files, or modules
            </label>
            <input
              id="tl-search"
              type="text"
              value={searchQuery}
              onChange={(e) => setDraftQuery(e.target.value)}
              onBlur={() => {
                if (draftQuery !== null && draftQuery.trim() === urlSearchQuery) {
                  setDraftQuery(null);
                }
              }}
              placeholder="Search commits, SHA, file, or module..."
              className="w-full rounded-md border border-slate-800 bg-[#0b0f16] py-1.5 pl-8 pr-8 text-xs text-slate-100 placeholder:text-slate-400"
            />
            {searchQuery.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setDraftQuery(null);
                  updateTimelineParams({ q: null });
                }}
                aria-label="Clear commit search"
                className="absolute right-2 top-1.5 rounded p-0.5 text-slate-400 hover:bg-slate-800 hover:text-slate-200"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>

          <div>
            <label htmlFor="tl-category" className="visually-hidden">
              Category
            </label>
            <select
              id="tl-category"
              value={categoryFilter}
              onChange={(e) =>
                updateTimelineParams({
                  category: e.target.value === 'all' ? null : e.target.value,
                })
              }
              className="rounded-md border border-slate-800 bg-[#0b0f16] px-2.5 py-1.5 text-xs text-slate-200"
            >
              <option value="all">All categories</option>
              <option value="auth">Auth</option>
              <option value="cache">Cache / Redis</option>
              <option value="orders">Orders & Checkout</option>
              <option value="payments">Payments</option>
              <option value="api">API</option>
              <option value="database">Database</option>
              <option value="reliability">Reliability</option>
            </select>
          </div>

          <div>
            <label htmlFor="tl-author" className="visually-hidden">
              Author
            </label>
            <select
              id="tl-author"
              value={authorFilter}
              onChange={(e) =>
                updateTimelineParams({
                  author: e.target.value === 'all' ? null : e.target.value,
                })
              }
              className="rounded-md border border-slate-800 bg-[#0b0f16] px-2.5 py-1.5 text-xs text-slate-200"
            >
              <option value="all">All authors</option>
              {authors.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="tl-date" className="visually-hidden">
              Date range
            </label>
            <select
              id="tl-date"
              value={dateFilter}
              onChange={(e) =>
                updateTimelineParams({
                  year: e.target.value === 'all' ? null : e.target.value,
                })
              }
              className="rounded-md border border-slate-800 bg-[#0b0f16] px-2.5 py-1.5 text-xs text-slate-200"
            >
              <option value="all">All dates (2025–2026)</option>
              <option value="2026">2026 commits</option>
              <option value="2025">2025 commits</option>
            </select>
          </div>

          <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-slate-800 bg-[#0b0f16] px-2.5 py-1.5 text-xs text-slate-200">
            <input
              type="checkbox"
              checked={milestonesOnly}
              onChange={(e) =>
                updateTimelineParams({
                  milestones: e.target.checked ? 'true' : null,
                })
              }
              className="h-3.5 w-3.5 rounded accent-indigo-400"
            />
            Auth milestones only
          </label>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetTimelineFilters}
              className="inline-flex min-h-6 items-center gap-1 rounded-md border border-slate-700 bg-[#0b0f16] px-2.5 py-1.5 text-xs text-slate-300 hover:border-cyan-500/45 hover:text-cyan-200"
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              Reset
            </button>
          )}
        </div>

        {/* Churn Summary Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/80 pt-2.5 text-[11px] text-slate-400">
          <div className="flex flex-wrap items-center gap-3 font-mono">
            <span>
              Showing <strong className="text-slate-200">{filteredCommits.length}</strong> of{' '}
              {commitsNewestFirst.length} commits
            </span>
            <span>
              Milestones:{' '}
              <strong className="text-indigo-300">
                {filteredCommits.filter((c) => c.isMilestone).length}
              </strong>
            </span>
          </div>
          {topTouchedModules.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
                Top churn:
              </span>
              {topTouchedModules.map(([mod, count]) => (
                <Link
                  key={mod}
                  href={`/architecture?module=${encodeURIComponent(mod)}`}
                  className="rounded border border-slate-800 bg-[#0b0f16] px-1.5 py-0.5 font-mono text-[10px] text-cyan-300 hover:border-cyan-500/40"
                >
                  {mod} ({count})
                </Link>
              ))}
            </div>
          )}
        </div>
      </SurfaceCard>

      <div className="grid gap-4 lg:grid-cols-12">
        {/* Vertical Commit Timeline */}
        <SurfaceCard className="p-4 lg:col-span-5">
          <h2 className="border-b border-slate-800 pb-2.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
            Commit Timeline ({filteredCommits.length})
          </h2>

          {filteredCommits.length === 0 ? (
            <div className="py-10 text-center space-y-2 text-xs text-slate-400">
              <p>No seeded commits match the selected filters.</p>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={resetTimelineFilters}
                  className="inline-flex items-center gap-1 rounded border border-cyan-500/40 bg-cyan-500/10 px-2.5 py-1 text-xs text-cyan-200 hover:bg-cyan-500/20"
                >
                  <RotateCcw className="h-3 w-3" aria-hidden="true" />
                  Clear all filters
                </button>
              )}
            </div>
          ) : (
            <ol className="relative mt-4 space-y-3 border-l border-slate-800 pl-4">
              {filteredCommits.map((commit) => {
                const active = selectedCommit?.shortSha === commit.shortSha;
                return (
                  <li key={commit.sha} className="relative">
                    <span
                      className={cn(
                        'absolute -left-[21px] top-3 h-2.5 w-2.5 rounded-full border-2 border-[#0f141c]',
                        commit.isMilestone
                          ? 'bg-indigo-400'
                          : active
                            ? 'bg-cyan-400'
                            : 'bg-slate-600'
                      )}
                      aria-hidden="true"
                    />
                    <button
                      type="button"
                      aria-current={active ? 'true' : undefined}
                      onClick={() => {
                        updateTimelineParams({ commit: commit.shortSha });
                      }}
                      className={cn(
                        'w-full rounded-lg border p-3 text-left transition-colors',
                        active
                          ? 'border-indigo-400/70 bg-indigo-500/12'
                          : 'border-slate-800 bg-[#0b0f16] hover:border-slate-700'
                      )}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <span className="font-mono text-[11px] text-indigo-300">
                          {commit.shortSha}
                          {commit.tag ? ` · ${commit.tag}` : ''}
                        </span>
                        <span className="font-mono text-[10px] text-slate-400">
                          {formatShortDate(commit.date)}
                        </span>
                      </div>
                      <p className="mt-1 text-xs font-medium text-slate-100">
                        {commit.title}
                      </p>
                      <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
                        <span>{commit.author}</span>
                        <span className="rounded border border-slate-800 bg-slate-900 px-1.5 py-0.5 font-mono text-[10px] uppercase text-slate-300">
                          {commit.category}
                        </span>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ol>
          )}
        </SurfaceCard>

        {/* Commit Detail Panel */}
        <SurfaceCard className="p-5 lg:col-span-7">
          {selectedCommit ? (
            <div className="space-y-5">
              <div className="border-b border-slate-800 pb-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 font-mono text-xs text-indigo-300">
                    <GitCommitHorizontal className="h-4 w-4" aria-hidden="true" />
                    <span>{selectedCommit.shortSha}</span>
                    <CopyButton
                      key={selectedCommit.sha}
                      value={selectedCommit.sha}
                      ariaLabel={`Copy full SHA for commit ${selectedCommit.shortSha}`}
                    />
                    {selectedCommit.tag && (
                      <span className="inline-flex items-center gap-1 rounded border border-indigo-500/35 bg-indigo-500/15 px-1.5 py-0.5 text-[10px]">
                        <GitBranch className="h-3 w-3" aria-hidden="true" />
                        {selectedCommit.tag}
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <CopyButton
                      key={`md-${selectedCommit.sha}`}
                      value={formatCommitMarkdown(selectedCommit)}
                      label="Copy Markdown"
                      size="xs"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        handleDownloadMarkdown(
                          `commit-${selectedCommit.shortSha}.md`,
                          formatCommitMarkdown(selectedCommit),
                          `Saved architectural summary for commit ${selectedCommit.shortSha}.`
                        )
                      }
                      className="inline-flex min-h-6 items-center gap-1 rounded border border-slate-700/90 bg-[#0b0f16] px-1.5 py-0.5 font-mono text-[10px] text-slate-300 hover:border-cyan-500/45 hover:text-cyan-200"
                    >
                      <Download className="h-3 w-3" aria-hidden="true" />
                      .md
                    </button>
                    <span className="font-mono text-xs text-slate-400">
                      Confidence: <strong className="text-emerald-300 uppercase">{selectedCommit.confidence}</strong>
                    </span>
                  </div>
                </div>

                <h2 className="mt-2 text-base font-semibold text-slate-50">
                  {selectedCommit.title}
                </h2>
                <p className="mt-1.5 rounded border border-slate-800 bg-[#0b0f16] px-3 py-2 font-mono text-xs text-slate-300">
                  {selectedCommit.message}
                </p>

                <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-slate-400">
                  <span className="inline-flex items-center gap-1.5">
                    <User className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                    {selectedCommit.author} ({selectedCommit.authorRole})
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Calendar className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                    {formatShortDate(selectedCommit.date)}
                  </span>
                </div>
              </div>

              {/* Documented Consequence vs Inferred Impact */}
              <div className="grid gap-3 md:grid-cols-2">
                <div className="rounded-lg border border-slate-800 bg-[#0b0f16] p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-200">
                      Architecture Consequence
                    </span>
                    <EvidenceBadge type="documented" compact />
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-slate-300">
                    {selectedCommit.consequence}
                  </p>
                </div>

                <div className="rounded-lg border border-slate-800 bg-[#0b0f16] p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-200">
                      Graph & Churn Analysis
                    </span>
                    <EvidenceBadge type="inferred" compact />
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-slate-300">
                    {selectedCommit.inferredImpact}
                  </p>
                </div>
              </div>

              {/* Before / After */}
              <div className="grid gap-3 md:grid-cols-2">
                <div className="rounded border border-slate-800/90 bg-[#0b0f16] p-3">
                  <div className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
                    Before state
                  </div>
                  <p className="mt-1 text-xs text-slate-300">
                    {selectedCommit.diff.beforeSummary}
                  </p>
                </div>
                <div className="rounded border border-cyan-500/25 bg-cyan-950/15 p-3">
                  <div className="font-mono text-[10px] uppercase tracking-wider text-cyan-300">
                    After state
                  </div>
                  <p className="mt-1 text-xs text-slate-200">
                    {selectedCommit.diff.afterSummary}
                  </p>
                </div>
              </div>

              {/* Changed Files & Dependency Edges */}
              <div className="grid gap-4 md:grid-cols-2">
                <div>
                  <h3 className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
                    Changed Files ({selectedCommit.changedFiles.length})
                  </h3>
                  <ul className="mt-1.5 space-y-1">
                    {selectedCommit.changedFiles.map((file) => (
                      <li
                        key={file}
                        className="flex items-center gap-1.5 rounded border border-slate-800 bg-[#0b0f16] px-2 py-1 font-mono text-[11px] text-slate-200"
                      >
                        <FileCode2 className="h-3 w-3 shrink-0 text-cyan-400" aria-hidden="true" />
                        <span className="truncate">{file}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div>
                  <h3 className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
                    Dependency Changes & Affected Tests
                  </h3>
                  <div className="mt-1.5 space-y-1.5 text-[11px]">
                    {selectedCommit.diff.addedEdges.map((e, idx) => (
                      <div
                        key={`ae-${idx}`}
                        className="rounded border border-emerald-500/25 bg-emerald-500/5 px-2 py-1 text-emerald-200"
                      >
                        + <span className="font-mono">{e.from} → {e.to}</span>: {e.reason}
                      </div>
                    ))}
                    {selectedCommit.diff.removedEdges.map((e, idx) => (
                      <div
                        key={`re-${idx}`}
                        className="rounded border border-rose-500/25 bg-rose-500/5 px-2 py-1 text-rose-200"
                      >
                        - <span className="font-mono">{e.from} ✕ {e.to}</span>: {e.reason}
                      </div>
                    ))}
                    {selectedCommit.affectedTests.map((t) => (
                      <div
                        key={t}
                        className="flex items-center gap-1.5 rounded border border-slate-800 bg-[#0b0f16] px-2 py-1 font-mono text-slate-300"
                      >
                        <TestTube2 className="h-3 w-3 shrink-0 text-emerald-400" aria-hidden="true" />
                        <span className="truncate">{t}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Links */}
              <div className="flex flex-wrap items-center gap-2 border-t border-slate-800 pt-3">
                {selectedCommit.linkedAdrIds.map((adrId) => {
                  const adr = data.decisions.find((d) => d.id === adrId);
                  return (
                    <Link
                      key={adrId}
                      href={`/decisions?decision=${encodeURIComponent(adrId)}`}
                      className="inline-flex items-center gap-1.5 rounded border border-cyan-500/35 bg-cyan-500/10 px-2.5 py-1 text-xs font-medium text-cyan-200 hover:bg-cyan-500/20"
                    >
                      <Scale className="h-3.5 w-3.5" aria-hidden="true" />
                      {adr ? `${adr.code}: ${adr.title}` : adrId}
                    </Link>
                  );
                })}
                {selectedCommit.affectedModules
                  .filter((mod) => mod !== 'tests')
                  .map((mod) => (
                    <Link
                      key={mod}
                      href={`/architecture?module=${encodeURIComponent(mod)}`}
                      className="inline-flex items-center gap-1 rounded border border-slate-700 bg-[#0b0f16] px-2.5 py-1 font-mono text-[11px] text-slate-300 hover:border-slate-500"
                    >
                      Inspect {mod}
                      <ArrowRight className="h-3 w-3" aria-hidden="true" />
                    </Link>
                  ))}
              </div>
            </div>
          ) : (
            <div className="flex h-full min-h-[260px] flex-col items-center justify-center text-center text-xs text-slate-400">
              <History className="h-8 w-8 text-slate-500" aria-hidden="true" />
              <p className="mt-2">Select a matching commit or clear your timeline filters to inspect architectural details.</p>
            </div>
          )}
        </SurfaceCard>
      </div>
    </div>
  );
}
