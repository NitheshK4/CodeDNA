'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  ArrowRight,
  Calendar,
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
} from 'lucide-react';
import { codeDnaService } from '@/lib/services/codedna-service';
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

export function TimelineView() {
  const searchParams = useSearchParams();
  const router = useRouter();

  const [data, setData] = useState<TimelinePayload | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [compareFromSha, setCompareFromSha] = useState<string>('c41a09e');
  const [compareToSha, setCompareToSha] = useState<string>('a74c903');

  const selectedSha = searchParams.get('commit') ?? 'a74c903';
  const categoryFilter = searchParams.get('category') ?? 'all';
  const authorFilter = searchParams.get('author') ?? 'all';
  const yearParam = searchParams.get('year');
  const dateFilter: 'all' | '2026' | '2025' =
    yearParam === '2026' || yearParam === '2025' ? yearParam : 'all';
  const milestonesOnly = searchParams.get('milestones') === 'true';
  const compareMode = searchParams.get('compare') === 'true';

  const updateTimelineParams = (updates: Record<string, string | null>) => {
    const next = new URLSearchParams(searchParams.toString());
    Object.entries(updates).forEach(([k, v]) => {
      if (v === null || v === '') next.delete(k);
      else next.set(k, v);
    });
    const qs = next.toString();
    router.replace(qs ? `/timeline?${qs}` : '/timeline', { scroll: false });
  };

  useEffect(() => {
    let active = true;
    codeDnaService.getTimelineData().then((res) => {
      if (active) setData({ commits: res.commits, decisions: res.decisions });
    });
    return () => {
      active = false;
    };
  }, []);

  const authMilestones = useMemo(() => {
    if (!data) return [];
    return data.commits
      .filter((c) => c.isMilestone)
      .sort((a, b) => (a.milestoneOrder ?? 0) - (b.milestoneOrder ?? 0));
  }, [data]);

  const authors = useMemo(() => {
    if (!data) return [];
    return Array.from(new Set(data.commits.map((c) => c.author)));
  }, [data]);

  const filteredCommits = useMemo(() => {
    if (!data) return [];
    const q = searchQuery.trim().toLowerCase();
    return data.commits.filter((c) => {
      if (categoryFilter !== 'all' && c.category !== categoryFilter) return false;
      if (authorFilter !== 'all' && c.author !== authorFilter) return false;
      if (dateFilter !== 'all' && !c.date.startsWith(dateFilter)) return false;
      if (milestonesOnly && !c.isMilestone) return false;
      if (q) {
        const matches =
          c.title.toLowerCase().includes(q) ||
          c.message.toLowerCase().includes(q) ||
          c.shortSha.toLowerCase().includes(q) ||
          c.changedFiles.some((f) => f.toLowerCase().includes(q)) ||
          c.affectedModules.some((m) => m.toLowerCase().includes(q));
        if (!matches) return false;
      }
      return true;
    });
  }, [authorFilter, categoryFilter, data, dateFilter, milestonesOnly, searchQuery]);

  const topTouchedModules = useMemo(() => {
    const counts = new Map<string, number>();
    for (const commit of filteredCommits) {
      for (const mod of commit.affectedModules) {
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
    setSearchQuery('');
    updateTimelineParams({
      category: null,
      author: null,
      year: null,
      milestones: null,
    });
  };

  const selectedCommit = useMemo(() => {
    if (!data) return null;
    return (
      data.commits.find((c) => c.shortSha === selectedSha || c.sha === selectedSha) ??
      filteredCommits[0] ??
      data.commits[0]
    );
  }, [data, filteredCommits, selectedSha]);

  // Compute deterministic aggregate diff between two commits sorted chronologically
  const comparisonDiff = useMemo(() => {
    if (!data) return null;
    const chronological = [...data.commits].sort((a, b) =>
      a.date.localeCompare(b.date)
    );
    const fromIdx = chronological.findIndex((c) => c.shortSha === compareFromSha);
    const toIdx = chronological.findIndex((c) => c.shortSha === compareToSha);
    if (fromIdx === -1 || toIdx === -1) return null;

    const startIdx = Math.min(fromIdx, toIdx);
    const endIdx = Math.max(fromIdx, toIdx);
    const fromCommit = chronological[startIdx];
    const toCommit = chronological[endIdx];
    const spanCommits = chronological.slice(startIdx + 1, endIdx + 1);

    const addedModules = Array.from(
      new Set(spanCommits.flatMap((c) => c.diff.addedModules))
    );
    const removedModules = Array.from(
      new Set(spanCommits.flatMap((c) => c.diff.removedModules))
    );
    const changedModules = Array.from(
      new Set(spanCommits.flatMap((c) => c.diff.changedModules))
    );
    const addedEdges = spanCommits.flatMap((c) => c.diff.addedEdges);
    const removedEdges = spanCommits.flatMap((c) => c.diff.removedEdges);

    return {
      fromCommit,
      toCommit,
      commitCount: spanCommits.length,
      addedModules,
      removedModules,
      changedModules,
      addedEdges,
      removedEdges,
    };
  }, [compareFromSha, compareToSha, data]);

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
              setCompareFromSha('c41a09e');
              setCompareToSha('a74c903');
              updateTimelineParams({ compare: 'true' });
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
            <div>
              <h2 className="text-sm font-semibold text-slate-100">
                Side-by-Side Architecture Diff
              </h2>
              <p className="text-xs text-slate-400">
                Inspecting structural and dependency changes across {comparisonDiff.commitCount} architectural transition(s).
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
                  onChange={(e) => setCompareFromSha(e.target.value)}
                  className="mt-1 rounded border border-slate-700 bg-[#0b0f16] px-2.5 py-1.5 font-mono text-xs text-slate-200"
                >
                  {data.commits.map((c) => (
                    <option key={c.sha} value={c.shortSha}>
                      {c.shortSha} {c.tag ? `(${c.tag})` : ''} · {c.date}
                    </option>
                  ))}
                </select>
              </div>
              <ArrowRight className="mt-4 h-4 w-4 text-indigo-400" aria-hidden="true" />
              <div>
                <label htmlFor="compare-to" className="block text-[10px] uppercase text-slate-400">
                  Target Commit
                </label>
                <select
                  id="compare-to"
                  value={compareToSha}
                  onChange={(e) => setCompareToSha(e.target.value)}
                  className="mt-1 rounded border border-slate-700 bg-[#0b0f16] px-2.5 py-1.5 font-mono text-xs text-slate-200"
                >
                  {data.commits.map((c) => (
                    <option key={c.sha} value={c.shortSha}>
                      {c.shortSha} {c.tag ? `(${c.tag})` : ''} · {c.date}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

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
            <div className="rounded-lg border border-slate-800 bg-[#0b0f16] p-3.5">
              <div className="flex items-center justify-between">
                <h3 className="font-mono text-[11px] uppercase tracking-wider text-emerald-300">
                  Added Modules
                </h3>
                <EvidenceBadge type="inferred" compact />
              </div>
              {comparisonDiff.addedModules.length === 0 ? (
                <p className="mt-2 text-xs text-slate-500">No new modules added in this range.</p>
              ) : (
                <ul className="mt-2 space-y-1">
                  {comparisonDiff.addedModules.map((m) => (
                    <li key={m} className="flex items-center gap-1.5 font-mono text-xs text-emerald-300">
                      <PlusCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      {m}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="rounded-lg border border-slate-800 bg-[#0b0f16] p-3.5">
              <div className="flex items-center justify-between">
                <h3 className="font-mono text-[11px] uppercase tracking-wider text-cyan-300">
                  Modified Modules ({comparisonDiff.changedModules.length})
                </h3>
                <EvidenceBadge type="inferred" compact />
              </div>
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
            </div>

            <div className="rounded-lg border border-slate-800 bg-[#0b0f16] p-3.5">
              <div className="flex items-center justify-between">
                <h3 className="font-mono text-[11px] uppercase tracking-wider text-indigo-300">
                  Edge Transitions
                </h3>
                <EvidenceBadge type="inferred" compact />
              </div>
              <ul className="mt-2 space-y-2 text-[11px]">
                {comparisonDiff.addedEdges.map((edge, idx) => (
                  <li key={`add-${idx}`} className="flex items-start gap-1.5 text-emerald-300">
                    <PlusCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>
                      <strong className="font-mono">{edge.from} → {edge.to}</strong>: {edge.reason}
                    </span>
                  </li>
                ))}
                {comparisonDiff.removedEdges.map((edge, idx) => (
                  <li key={`rem-${idx}`} className="flex items-start gap-1.5 text-rose-300">
                    <MinusCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>
                      <strong className="font-mono">{edge.from} ✕ {edge.to}</strong>: {edge.reason}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </SurfaceCard>
      )}

      {/* Filter Bar + Vertical Timeline + Detail Pane */}
      <SurfaceCard className="p-3.5 space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative min-w-[210px] flex-1">
            <Search
              className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-500"
              aria-hidden="true"
            />
            <label htmlFor="tl-search" className="visually-hidden">
              Search commits, files, or modules
            </label>
            <input
              id="tl-search"
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search commits, SHA, file, or module..."
              className="w-full rounded-md border border-slate-800 bg-[#0b0f16] py-1.5 pl-8 pr-3 text-xs text-slate-100 placeholder:text-slate-500"
            />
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
              {data.commits.length} commits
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
              <span className="font-mono text-[10px] uppercase tracking-wider text-slate-500">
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
                        <span className="font-mono text-[10px] text-slate-500">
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
                  <span className="font-mono text-xs text-slate-400">
                    Confidence: <strong className="text-emerald-300 uppercase">{selectedCommit.confidence}</strong>
                  </span>
                </div>

                <h2 className="mt-2 text-base font-semibold text-slate-50">
                  {selectedCommit.title}
                </h2>
                <p className="mt-1.5 rounded border border-slate-800 bg-[#0b0f16] px-3 py-2 font-mono text-xs text-slate-300">
                  {selectedCommit.message}
                </p>

                <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-slate-400">
                  <span className="inline-flex items-center gap-1.5">
                    <User className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                    {selectedCommit.author} ({selectedCommit.authorRole})
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Calendar className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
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
                      href={`/decisions?decision=${adrId}`}
                      className="inline-flex items-center gap-1.5 rounded border border-cyan-500/35 bg-cyan-500/10 px-2.5 py-1 text-xs font-medium text-cyan-200 hover:bg-cyan-500/20"
                    >
                      <Scale className="h-3.5 w-3.5" aria-hidden="true" />
                      {adr ? `${adr.code}: ${adr.title}` : adrId}
                    </Link>
                  );
                })}
                {selectedCommit.affectedModules.slice(0, 3).map((mod) => (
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
          ) : null}
        </SurfaceCard>
      </div>
    </div>
  );
}
