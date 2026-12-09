'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  AlertTriangle,
  Archive,
  ArrowRight,
  Calendar,
  CheckCircle2,
  Download,
  FileCode2,
  FileText,
  GitCommitHorizontal,
  Scale,
  Search,
  Sparkles,
  User,
  X,
} from 'lucide-react';
import { useApp } from '@/components/providers/app-context';
import { codeDnaService } from '@/lib/services/codedna-service';
import {
  draftAdrFromUndocumented,
  formatDecisionMarkdown,
  triggerTextDownload,
} from '@/lib/services/report-export';
import type { DecisionRecord, UndocumentedDecision } from '@/lib/types/codedna';
import {
  EvidenceBadge,
  SkeletonBlock,
  SurfaceCard,
} from '@/components/ui/primitives';
import { CopyButton } from '@/components/ui/copy-button';
import { cn, formatShortDate } from '@/lib/utils';

export function DecisionsView() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { pushToast } = useApp();

  const [decisions, setDecisions] = useState<DecisionRecord[]>([]);
  const [undocumented, setUndocumented] = useState<UndocumentedDecision[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [openDraftId, setOpenDraftId] = useState<string | null>(null);
  const mountedRef = useRef(false);
  const rawQueryParam = searchParams.get('decision') ?? searchParams.get('adr');
  const rawDecisionParam = (rawQueryParam ?? 'adr-001').trim().toLowerCase();

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const retryLoad = useCallback(() => {
    setLoading(true);
    setLoadError(null);
    codeDnaService
      .getDecisionsData()
      .then((res) => {
        if (!mountedRef.current) return;
        setDecisions(res.decisions);
        setUndocumented(res.undocumented);
        setLoading(false);
      })
      .catch((err) => {
        if (!mountedRef.current) return;
        setLoadError(
          err instanceof Error ? err.message : 'Unable to load architecture decisions.'
        );
        setLoading(false);
      });
  }, []);

  useEffect(() => {
    let active = true;
    codeDnaService
      .getDecisionsData()
      .then((res) => {
        if (!active || !mountedRef.current) return;
        setLoadError(null);
        setDecisions(res.decisions);
        setUndocumented(res.undocumented);
        setLoading(false);
      })
      .catch((err) => {
        if (!active || !mountedRef.current) return;
        setLoadError(
          err instanceof Error ? err.message : 'Unable to load architecture decisions.'
        );
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const scrollToUndocumented = useCallback(() => {
    if (typeof window === 'undefined') return;
    const section = document.getElementById('undocumented');
    if (!section) return;
    const prefersReducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)'
    ).matches;
    section.scrollIntoView({
      behavior: prefersReducedMotion ? 'auto' : 'smooth',
      block: 'start',
    });
  }, []);

  useEffect(() => {
    if (loading || loadError || typeof window === 'undefined') return;
    if (window.location.hash === '#undocumented') {
      scrollToUndocumented();
    }
    const onHashChange = () => {
      if (window.location.hash === '#undocumented') {
        scrollToUndocumented();
      }
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, [loading, loadError, scrollToUndocumented, searchParams]);

  const filteredDecisions = useMemo(() => {
    const q = search.trim().toLowerCase();
    return decisions.filter((d) => {
      if (statusFilter !== 'all' && d.status !== statusFilter) return false;
      if (!q) return true;
      return (
        d.code.toLowerCase().includes(q) ||
        d.title.toLowerCase().includes(q) ||
        d.context.toLowerCase().includes(q) ||
        d.documentedRationale.toLowerCase().includes(q) ||
        d.owner.toLowerCase().includes(q) ||
        d.relatedModules.some((m) => m.toLowerCase().includes(q)) ||
        d.relatedFiles.some((f) => f.toLowerCase().includes(q)) ||
        d.consequences.some((c) => c.toLowerCase().includes(q)) ||
        d.alternativesConsidered.some(
          (a) =>
            a.option.toLowerCase().includes(q) ||
            a.rejectedReason.toLowerCase().includes(q)
        )
      );
    });
  }, [decisions, search, statusFilter]);

  const selectedDecision = useMemo(() => {
    if (filteredDecisions.length === 0) return null;
    return (
      filteredDecisions.find(
        (d) =>
          d.id.toLowerCase() === rawDecisionParam ||
          d.code.toLowerCase() === rawDecisionParam
      ) ??
      filteredDecisions[0] ??
      null
    );
  }, [filteredDecisions, rawDecisionParam]);

  const hasValidDecisionParam =
    !rawQueryParam ||
    decisions.some(
      (d) =>
        d.id.toLowerCase() === rawDecisionParam ||
        d.code.toLowerCase() === rawDecisionParam
    );
  const maxAdrNumber = useMemo(() => {
    return decisions.reduce((max, d) => {
      const match = /^ADR-(\d+)$/i.exec(d.code);
      const parsed = match ? Number.parseInt(match[1], 10) : 0;
      return Math.max(max, parsed);
    }, decisions.length);
  }, [decisions]);

  const handleDownloadMarkdown = useCallback(
    (filename: string, content: string, label: string) => {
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
        description: label,
        variant: 'success',
      });
    },
    [pushToast]
  );

  if (loading) {
    return (
      <div className="space-y-4" aria-busy="true" aria-label="Loading architecture decisions">
        <SkeletonBlock className="h-14 w-full" />
        <div className="grid gap-4 lg:grid-cols-12">
          <SkeletonBlock className="h-[460px] lg:col-span-5" />
          <SkeletonBlock className="h-[460px] lg:col-span-7" />
        </div>
      </div>
    );
  }

  if (loadError) {
    return (
      <SurfaceCard className="p-6 text-center">
        <div role="alert" className="space-y-3">
          <p className="text-sm font-medium text-rose-300">
            Failed to load architecture decisions
          </p>
          <p className="text-xs text-slate-400">{loadError}</p>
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

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-50">
            Architecture Decisions
          </h1>
          <p className="text-xs text-slate-400">
            Formal Architecture Decision Records (ADRs) separated clearly from code-inferred undocumented conventions.
          </p>
        </div>
        {undocumented.length > 0 && (
          <button
            type="button"
            onClick={scrollToUndocumented}
            className="inline-flex shrink-0 items-center gap-1.5 self-start rounded-md border border-indigo-500/40 bg-indigo-500/10 px-3 py-1.5 font-mono text-xs text-indigo-200 hover:bg-indigo-500/20 sm:self-auto"
          >
            <Sparkles className="h-3.5 w-3.5 text-indigo-400" aria-hidden="true" />
            Undocumented conventions ({undocumented.length})
          </button>
        )}
      </div>

      {!hasValidDecisionParam && (
        <div
          role="status"
          className="rounded-lg border border-amber-500/35 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-200"
        >
          ADR <span className="font-mono font-semibold">{rawQueryParam}</span> was not found in the documented records; showing{' '}
          <span className="font-mono font-semibold">{selectedDecision?.code ?? 'ADR-001'}</span>.
        </div>
      )}

      {/* Search & Status Filters */}
      <SurfaceCard className="p-3.5">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative min-w-[220px] flex-1">
            <Search
              className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400"
              aria-hidden="true"
            />
            <label htmlFor="adr-search" className="visually-hidden">
              Search architecture decisions
            </label>
            <input
              id="adr-search"
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search Redis, JWT, inventory, modules, or owner..."
              className="w-full rounded-md border border-slate-800 bg-[#0b0f16] py-1.5 pl-8 pr-8 text-xs text-slate-100 placeholder:text-slate-400"
            />
            {search.length > 0 && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="Clear search query"
                className="absolute right-2 top-1.5 rounded p-0.5 text-slate-400 hover:bg-slate-800 hover:text-slate-200"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="ADR status filter">
            {['all', 'Accepted', 'Needs Review', 'Superseded'].map((status) => (
              <button
                key={status}
                type="button"
                aria-pressed={statusFilter === status}
                onClick={() => setStatusFilter(status)}
                className={cn(
                  'rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors',
                  statusFilter === status
                    ? 'border-cyan-500/50 bg-cyan-500/15 text-cyan-200'
                    : 'border-slate-800 bg-[#0b0f16] text-slate-300 hover:border-slate-700'
                )}
              >
                {status === 'all' ? 'All ADRs' : status}
              </button>
            ))}
          </div>
        </div>
      </SurfaceCard>

      {/* ADR List + Detail Pane */}
      <div className="grid gap-4 lg:grid-cols-12">
        <div className="space-y-2.5 lg:col-span-5">
          {filteredDecisions.length === 0 ? (
            <SurfaceCard className="p-6 text-center space-y-2.5">
              <p className="text-xs text-slate-400">
                {search.trim()
                  ? `No ADRs matched “${search.trim()}”${statusFilter !== 'all' ? ` in ${statusFilter}` : ''}.`
                  : `No ${statusFilter === 'all' ? '' : `${statusFilter} `}ADRs found.`}
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setStatusFilter('all');
                }}
                className="inline-flex items-center rounded border border-slate-700 bg-[#0b0f16] px-2.5 py-1 text-xs text-slate-200 hover:border-cyan-500/45"
              >
                Clear filters
              </button>
            </SurfaceCard>
          ) : (
            filteredDecisions.map((adr) => {
              const active = selectedDecision?.id === adr.id;
              return (
                <button
                  key={adr.id}
                  type="button"
                  aria-current={active ? 'true' : undefined}
                  onClick={() => {
                    router.replace(`/decisions?decision=${encodeURIComponent(adr.id)}`, {
                      scroll: false,
                    });
                  }}
                  className={cn(
                    'w-full rounded-lg border p-4 text-left transition-colors',
                    active
                      ? 'border-cyan-400/75 bg-cyan-500/10'
                      : 'border-slate-800 bg-[#0f141c] hover:border-slate-700'
                  )}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-cyan-300">
                      {adr.code}
                    </span>
                    <span
                      className={cn(
                        'inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-medium',
                        adr.status === 'Accepted'
                          ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300'
                          : adr.status === 'Superseded'
                            ? 'border-slate-600/60 bg-slate-800/60 text-slate-300'
                            : 'border-amber-500/35 bg-amber-500/10 text-amber-300'
                      )}
                    >
                      {adr.status === 'Accepted' ? (
                        <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                      ) : adr.status === 'Superseded' ? (
                        <Archive className="h-3 w-3" aria-hidden="true" />
                      ) : (
                        <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                      )}
                      {adr.status}
                    </span>
                  </div>
                  <h2 className="mt-1.5 text-sm font-semibold text-slate-100">
                    {adr.title}
                  </h2>
                  <p className="mt-1 line-clamp-2 text-xs text-slate-400">
                    {adr.context}
                  </p>
                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
                    <span>
                      {adr.owner} · {formatShortDate(adr.date)}
                    </span>
                    <span className="font-mono text-[10px] text-slate-300">
                      Evidence: {adr.evidenceQuality}
                    </span>
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Selected ADR Detail */}
        <SurfaceCard className="p-5 lg:col-span-7">
          {selectedDecision ? (
            <div className="space-y-5">
              <div className="border-b border-slate-800 pb-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Scale className="h-4 w-4 text-cyan-400" aria-hidden="true" />
                    <span className="font-mono text-xs font-semibold text-cyan-300">
                      {selectedDecision.code}
                    </span>
                    <EvidenceBadge type="documented" compact />
                  </div>
                  <span className="font-mono text-xs text-slate-400">
                    Evidence quality:{' '}
                    <strong className="text-emerald-300">
                      {selectedDecision.evidenceQuality}
                    </strong>
                  </span>
                </div>

                <h2 className="mt-2 text-lg font-semibold text-slate-50">
                  {selectedDecision.title}
                </h2>
                <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-4 text-xs text-slate-400">
                    <span className="inline-flex items-center gap-1.5">
                      <User className="h-3.5 w-3.5" aria-hidden="true" />
                      {selectedDecision.owner}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                      {formatShortDate(selectedDecision.date)}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <CopyButton
                      key={selectedDecision.id}
                      value={formatDecisionMarkdown(selectedDecision)}
                      label="Copy Markdown"
                      size="xs"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        handleDownloadMarkdown(
                          `${selectedDecision.code.toLowerCase()}.md`,
                          formatDecisionMarkdown(selectedDecision),
                          `Saved ${selectedDecision.code} architecture decision record.`
                        )
                      }
                      className="inline-flex min-h-6 items-center gap-1 rounded border border-slate-700/90 bg-[#0b0f16] px-1.5 py-0.5 font-mono text-[10px] text-slate-300 hover:border-cyan-500/45 hover:text-cyan-200"
                    >
                      <Download className="h-3 w-3" aria-hidden="true" />
                      .md
                    </button>
                  </div>
                </div>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <div className="rounded-lg border border-slate-800 bg-[#0b0f16] p-3.5">
                  <h3 className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
                    Decision Context
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-200">
                    {selectedDecision.context}
                  </p>
                </div>

                <div className="rounded-lg border border-cyan-500/25 bg-cyan-950/15 p-3.5">
                  <h3 className="font-mono text-[10px] uppercase tracking-wider text-cyan-300">
                    Documented Rationale
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-100">
                    {selectedDecision.documentedRationale}
                  </p>
                </div>
              </div>

              {/* Alternatives Considered */}
              <div>
                <h3 className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
                  Alternatives Considered
                </h3>
                <div className="mt-2 space-y-2">
                  {selectedDecision.alternativesConsidered.map((alt) => (
                    <div
                      key={alt.option}
                      className="rounded-md border border-slate-800 bg-[#0b0f16] p-3 text-xs"
                    >
                      <div className="font-semibold text-slate-100">{alt.option}</div>
                      <div className="mt-1 grid gap-2 sm:grid-cols-2 text-[11px]">
                        <p className="text-emerald-300/90">
                          <strong>Pros:</strong> {alt.pros}
                        </p>
                        <p className="text-rose-300/90">
                          <strong>Cons:</strong> {alt.cons}
                        </p>
                      </div>
                      <p className="mt-1.5 text-[11px] text-slate-400">
                        <strong>Why rejected:</strong> {alt.rejectedReason}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Consequences */}
              <div>
                <h3 className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
                  Consequences & Trade-offs
                </h3>
                <ul className="mt-1.5 space-y-1 text-xs text-slate-300 list-disc list-inside">
                  {selectedDecision.consequences.map((c, idx) => (
                    <li key={idx}>{c}</li>
                  ))}
                </ul>
              </div>

              {/* Related Modules, Files & Commits */}
              <div className="grid gap-4 border-t border-slate-800 pt-4 md:grid-cols-2">
                <div>
                  <h3 className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
                    Related Modules & Files
                  </h3>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {selectedDecision.relatedModules.map((mod) => (
                      <Link
                        key={mod}
                        href={`/architecture?module=${encodeURIComponent(mod)}`}
                        className="inline-flex items-center gap-1 rounded border border-slate-700 bg-[#0b0f16] px-2 py-0.5 font-mono text-[11px] text-cyan-200 hover:border-cyan-500/40"
                      >
                        {mod}
                        <ArrowRight className="h-3 w-3" aria-hidden="true" />
                      </Link>
                    ))}
                  </div>
                  <ul className="mt-2 space-y-1">
                    {selectedDecision.relatedFiles.map((f) => (
                      <li
                        key={f}
                        className="flex items-center gap-1.5 font-mono text-[11px] text-slate-400"
                      >
                        <FileCode2 className="h-3 w-3 text-slate-400" aria-hidden="true" />
                        {f}
                      </li>
                    ))}
                  </ul>
                </div>

                <div>
                  <h3 className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
                    Later Related Changes
                  </h3>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {selectedDecision.laterRelatedCommits.map((sha) => (
                      <Link
                        key={sha}
                        href={`/timeline?commit=${sha}`}
                        className="inline-flex items-center gap-1 rounded border border-indigo-500/35 bg-indigo-500/10 px-2.5 py-1 font-mono text-[11px] text-indigo-200 hover:bg-indigo-500/20"
                      >
                        <GitCommitHorizontal className="h-3 w-3" aria-hidden="true" />
                        Commit {sha}
                      </Link>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="py-12 text-center text-xs text-slate-400">
              Select an ADR or adjust search filters to inspect its rationale and alternatives.
            </div>
          )}
        </SurfaceCard>
      </div>

      {/* Distinct Section: Potential Undocumented Decisions */}
      <section id="undocumented" aria-labelledby="undocumented-heading" className="pt-2">
        <div className="rounded-xl border border-dashed border-indigo-500/40 bg-[#0d111b] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-indigo-400" aria-hidden="true" />
                <h2
                  id="undocumented-heading"
                  className="text-base font-semibold text-indigo-100"
                >
                  Potential Undocumented Decisions
                </h2>
              </div>
              <p className="mt-0.5 text-xs text-slate-400">
                Conventions detected by analyzing code structure and commit patterns—these are{' '}
                <strong className="text-indigo-200">not formal ADRs</strong> and should be verified with module owners.
              </p>
            </div>
            <EvidenceBadge type="inferred" />
          </div>

          {undocumented.length === 0 ? (
            <p className="text-xs text-slate-400">
              No undocumented convention patterns currently flagged.
            </p>
          ) : (
            <div className="grid gap-4 lg:grid-cols-3">
              {undocumented.map((item, idx) => {
                const draftOpen = openDraftId === item.id;
                const draftNum = maxAdrNumber + idx + 1;
                const draftMarkdown = draftAdrFromUndocumented(item, draftNum);
                const draftPanelId = `draft-${item.id}`;
                return (
                  <div
                    key={item.id}
                    className="flex flex-col justify-between rounded-lg border border-indigo-500/25 bg-[#090c13] p-4"
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[10px] uppercase text-indigo-300">
                          Confidence: {item.confidence}
                        </span>
                        <EvidenceBadge type="inferred" compact />
                      </div>
                      <h3 className="text-sm font-semibold text-slate-100">
                        {item.title}
                      </h3>
                      <p className="font-mono text-[11px] text-indigo-300/90">
                        {item.detectedFrom}
                      </p>
                      <p className="text-xs leading-relaxed text-slate-300">
                        {item.observedPattern}
                      </p>
                      <div className="rounded border border-amber-500/30 bg-amber-500/10 p-2 text-[11px] text-amber-200">
                        <strong>Documentation gap:</strong> {item.gapWarning}
                      </div>
                    </div>

                    <div className="mt-3 space-y-2.5 border-t border-slate-800 pt-2.5">
                      {item.relatedFiles.length > 0 && (
                        <ul className="space-y-1">
                          {item.relatedFiles.map((file) => (
                            <li
                              key={file}
                              className="flex items-center gap-1.5 font-mono text-[10px] text-slate-400"
                            >
                              <FileCode2 className="h-3 w-3 shrink-0 text-indigo-400/80" aria-hidden="true" />
                              <span className="truncate">{file}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap gap-1.5">
                          {item.affectedModules.map((mod) => (
                            <Link
                              key={mod}
                              href={`/architecture?module=${encodeURIComponent(mod)}`}
                              className="rounded border border-slate-800 bg-slate-900 px-1.5 py-0.5 font-mono text-[10px] text-slate-300 hover:border-indigo-400/50"
                            >
                              {mod}
                            </Link>
                          ))}
                        </div>
                        <button
                          type="button"
                          aria-expanded={draftOpen}
                          aria-controls={draftPanelId}
                          onClick={() => setOpenDraftId(draftOpen ? null : item.id)}
                          className="inline-flex min-h-6 shrink-0 items-center gap-1 rounded border border-indigo-500/40 bg-indigo-500/10 px-2 py-0.5 font-mono text-[10px] text-indigo-200 hover:bg-indigo-500/20"
                        >
                          <FileText className="h-3 w-3" aria-hidden="true" />
                          {draftOpen ? 'Hide draft' : 'Draft ADR'}
                        </button>
                      </div>

                      {draftOpen && (
                        <div
                          id={draftPanelId}
                          className="space-y-2 rounded border border-indigo-500/30 bg-[#0d121d] p-2.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-[10px] uppercase tracking-wider text-indigo-300">
                              Proposed ADR Markdown
                            </span>
                            <div className="flex items-center gap-1.5">
                              <CopyButton
                                key={item.id}
                                value={draftMarkdown}
                                label="Copy draft"
                                size="xs"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  handleDownloadMarkdown(
                                    `adr-${String(draftNum).padStart(3, '0')}-draft.md`,
                                    draftMarkdown,
                                    `Saved draft ADR-${String(draftNum).padStart(3, '0')}.`
                                  )
                                }
                                className="inline-flex min-h-6 items-center gap-1 rounded border border-slate-700 bg-[#0b0f16] px-1.5 py-0.5 font-mono text-[10px] text-slate-300 hover:border-cyan-500/45 hover:text-cyan-200"
                              >
                                <Download className="h-3 w-3" aria-hidden="true" />
                                .md
                              </button>
                            </div>
                          </div>
                          <pre className="max-h-40 overflow-auto whitespace-pre-wrap rounded border border-slate-800 bg-[#070a10] p-2 font-mono text-[10px] text-slate-300">
                            {draftMarkdown}
                          </pre>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
