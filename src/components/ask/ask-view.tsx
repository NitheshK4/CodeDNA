'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  ArrowRight,
  ChevronDown,
  ChevronRight,
  Clock,
  Cpu,
  FileCode2,
  GitCommitHorizontal,
  History,
  MessageSquareCode,
  Scale,
  Send,
  Sparkles,
} from 'lucide-react';
import { codeDnaService } from '@/lib/services/codedna-service';
import { formatAskBriefingMarkdown } from '@/lib/services/report-export';
import { SUGGESTED_QUESTIONS } from '@/lib/data/ask-knowledge';
import type { AskResponse, EvidenceType } from '@/lib/types/codedna';
import {
  DemoBadge,
  EvidenceBadge,
  SkeletonBlock,
  SurfaceCard,
} from '@/components/ui/primitives';
import { CopyButton } from '@/components/ui/copy-button';
import { cn } from '@/lib/utils';

const RECENT_STORAGE_KEY = 'codedna:recent-queries';

export function AskView() {
  const searchParams = useSearchParams();
  const [queryInput, setQueryInput] = useState<string>(SUGGESTED_QUESTIONS[0]);
  const [recentQueries, setRecentQueries] = useState<string[]>(SUGGESTED_QUESTIONS);
  const [response, setResponse] = useState<AskResponse | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [reasoningOpen, setReasoningOpen] = useState<boolean>(true);
  const [provenanceFilter, setProvenanceFilter] = useState<'all' | EvidenceType>('all');

  const runQuery = useCallback(async (q: string) => {
    const trimmed = q.trim();
    if (!trimmed) return;
    setIsLoading(true);
    setQueryInput(trimmed);
    setProvenanceFilter('all');

    setRecentQueries((prev) => {
      const next = [trimmed, ...prev.filter((item) => item !== trimmed)].slice(0, 8);
      try {
        window.localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });

    const res = await codeDnaService.askCodebase(trimmed);
    setResponse(res);
    setIsLoading(false);
  }, []);

  useEffect(() => {
    let active = true;
    const qParam = searchParams.get('q');

    const load = async () => {
      try {
        const saved = window.localStorage.getItem(RECENT_STORAGE_KEY);
        if (saved && active) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed) && parsed.length > 0) {
            setRecentQueries(parsed);
          }
        }
      } catch {
        // ignore
      }

      if (qParam) {
        const res = await codeDnaService.askCodebase(qParam);
        if (!active) return;
        setQueryInput(qParam);
        setResponse(res);
        setIsLoading(false);
      } else {
        const { defaultResponse } = await codeDnaService.getAskInitialState();
        if (!active) return;
        setResponse(defaultResponse);
        setQueryInput(defaultResponse.query);
        setIsLoading(false);
      }
    };

    load();
    return () => {
      active = false;
    };
  }, [searchParams]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    runQuery(queryInput);
  };

  const handleTextareaKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (e.nativeEvent.isComposing || e.keyCode === 229) {
        return;
      }
      runQuery(queryInput);
    }
  };

  const handleResetHistory = () => {
    setRecentQueries(SUGGESTED_QUESTIONS);
    try {
      window.localStorage.removeItem(RECENT_STORAGE_KEY);
    } catch {
      // ignore
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-xl font-semibold tracking-tight text-slate-50">
              Ask Codebase
            </h1>
            <DemoBadge compact />
          </div>
          <p className="text-xs text-slate-400">
            Grounded deterministic answers linking source files, commits, ADRs, and graph edges—never inventing undocumented rationale.
          </p>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-12">
        {/* Left Recent Queries Rail */}
        <SurfaceCard className="p-4 lg:col-span-3 space-y-4 h-fit">
          <div>
            <div className="flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider text-slate-400">
                <History className="h-3.5 w-3.5 text-indigo-400" aria-hidden="true" />
                Recent Queries
              </h2>
              <button
                type="button"
                onClick={handleResetHistory}
                className="font-mono text-[10px] text-slate-400 hover:text-cyan-300"
              >
                Reset
              </button>
            </div>
            <ul className="mt-2.5 space-y-1.5">
              {recentQueries.map((q) => {
                const active = response?.query === q;
                return (
                  <li key={q}>
                    <button
                      type="button"
                      onClick={() => runQuery(q)}
                      className={cn(
                        'w-full rounded-md border px-2.5 py-2 text-left text-xs transition-colors',
                        active
                          ? 'border-cyan-500/45 bg-cyan-500/10 text-cyan-100'
                          : 'border-slate-800 bg-[#0b0f16] text-slate-300 hover:border-slate-700 hover:text-slate-100'
                      )}
                    >
                      {q}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>

          <div className="rounded-md border border-slate-800 bg-[#0b0f16] p-3 text-[11px] text-slate-400">
            <div className="font-mono text-[10px] uppercase tracking-wider text-cyan-300">
              Simulated Demo Retrieval
            </div>
            <p className="mt-1 leading-relaxed">
              Responses are deterministically synthesized from seeded repository fixtures. No live LLM, Qdrant, or Neo4j server is running.
            </p>
          </div>
        </SurfaceCard>

        {/* Main Query Composer & Grounded Response */}
        <div className="space-y-4 lg:col-span-9">
          {/* Composer */}
          <SurfaceCard className="p-4">
            <form onSubmit={handleSubmit} className="space-y-3">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="ask-composer"
                  className="font-mono text-[11px] uppercase tracking-wider text-slate-400"
                >
                  Architecture Question
                </label>
                <span className="font-mono text-[10px] text-slate-500">
                  Enter to run · Shift+Enter for newline
                </span>
              </div>
              <textarea
                id="ask-composer"
                rows={3}
                value={queryInput}
                onChange={(e) => setQueryInput(e.target.value)}
                onKeyDown={handleTextareaKeyDown}
                placeholder="Ask about symbol impact, auth history, request flows, or module churn..."
                className="w-full resize-none rounded-md border border-slate-800 bg-[#0b0f16] p-3 text-sm text-slate-100 placeholder:text-slate-500 focus:border-cyan-500/50"
              />

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {SUGGESTED_QUESTIONS.map((sq) => (
                    <button
                      key={sq}
                      type="button"
                      onClick={() => runQuery(sq)}
                      className="rounded-full border border-slate-800 bg-[#0b0f16] px-2.5 py-1 text-[11px] text-slate-300 hover:border-cyan-500/40 hover:text-cyan-200"
                    >
                      {sq}
                    </button>
                  ))}
                </div>

                <button
                  type="submit"
                  disabled={isLoading || !queryInput.trim()}
                  className="inline-flex items-center gap-1.5 rounded-md bg-cyan-500 px-3.5 py-1.5 text-xs font-semibold text-slate-950 transition-colors hover:bg-cyan-400 disabled:opacity-50"
                >
                  <Send className="h-3.5 w-3.5" aria-hidden="true" />
                  {isLoading ? 'Analyzing...' : 'Ask Codebase'}
                </button>
              </div>
            </form>
          </SurfaceCard>

          {/* Answer Workspace */}
          {isLoading ? (
            <SurfaceCard className="p-5 space-y-4" aria-busy="true" aria-label="Loading answer">
              <div className="flex items-center gap-2 text-xs text-cyan-300">
                <Sparkles
                  className="h-4 w-4 animate-pulse motion-reduce:animate-none"
                  aria-hidden="true"
                />
                <span>Simulating hybrid retrieval (Graph + Keyword + Git history)...</span>
              </div>
              <SkeletonBlock className="h-20 w-full" />
              <div className="grid gap-3 md:grid-cols-2">
                <SkeletonBlock className="h-28" />
                <SkeletonBlock className="h-28" />
              </div>
            </SurfaceCard>
          ) : response ? (
            <div className="space-y-4">
              {/* Conclusion + Confidence */}
              <SurfaceCard className="p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-800/80 pb-3">
                  <div className="flex items-center gap-2">
                    <MessageSquareCode className="h-4 w-4 text-cyan-400" aria-hidden="true" />
                    <h2 className="text-sm font-semibold text-slate-100">
                      Grounded Conclusion
                    </h2>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <CopyButton
                      value={formatAskBriefingMarkdown(response)}
                      label="Copy brief"
                      size="xs"
                    />
                    <span
                      className={cn(
                        'rounded border px-2 py-0.5 font-mono text-[11px] font-medium',
                        response.confidence === 'High'
                          ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300'
                          : response.confidence === 'Medium'
                            ? 'border-amber-500/35 bg-amber-500/10 text-amber-300'
                            : 'border-slate-700 bg-slate-800 text-slate-300'
                      )}
                    >
                      Confidence: {response.confidence}
                    </span>
                  </div>
                </div>

                <p className="text-sm leading-relaxed text-slate-100">
                  {response.conclusion}
                </p>
                <p className="text-xs text-slate-400">{response.confidenceNote}</p>

                {/* Explicit Truthfulness Assertions */}
                <div className="space-y-2 pt-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
                      Statement Provenance
                    </h3>
                    <div
                      className="flex flex-wrap items-center gap-1"
                      role="group"
                      aria-label="Filter statements by provenance"
                    >
                      {(
                        [
                          { id: 'all', label: 'All' },
                          { id: 'documented', label: 'Documented' },
                          { id: 'inferred', label: 'Inferred' },
                          { id: 'not_found', label: 'Not found' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          aria-pressed={provenanceFilter === opt.id}
                          onClick={() => setProvenanceFilter(opt.id)}
                          className={cn(
                            'rounded border px-2 py-0.5 font-mono text-[10px] transition-colors',
                            provenanceFilter === opt.id
                              ? 'border-cyan-500/50 bg-cyan-500/15 text-cyan-200'
                              : 'border-slate-800 bg-[#0b0f16] text-slate-400 hover:border-slate-700 hover:text-slate-200'
                          )}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <ul className="space-y-2">
                    {(() => {
                      const visibleAssertions = response.assertions.filter(
                        (a) =>
                          provenanceFilter === 'all' ||
                          a.evidenceType === provenanceFilter
                      );
                      if (visibleAssertions.length === 0) {
                        return (
                          <li className="rounded border border-slate-800 bg-[#0b0f16] px-3 py-2 text-xs text-slate-400">
                            No assertions in this answer have provenance &ldquo;
                            {provenanceFilter.replace('_', ' ')}&rdquo;.
                          </li>
                        );
                      }
                      return visibleAssertions.map((a, idx) => (
                        <li
                          key={idx}
                          className="flex flex-col justify-between gap-2 rounded-md border border-slate-800 bg-[#0b0f16] p-3 sm:flex-row sm:items-start"
                        >
                          <span className="text-xs leading-relaxed text-slate-200">
                            {a.statement}
                          </span>
                          <div className="shrink-0">
                            <EvidenceBadge type={a.evidenceType} />
                          </div>
                        </li>
                      ));
                    })()}
                  </ul>
                </div>

                {/* Collapsible Reasoning */}
                <div className="rounded-md border border-slate-800 bg-[#0b0f16]">
                  <button
                    type="button"
                    aria-expanded={reasoningOpen}
                    onClick={() => setReasoningOpen((r) => !r)}
                    className="flex w-full items-center justify-between px-3 py-2 text-left text-xs font-medium text-slate-200 hover:bg-slate-800/40"
                  >
                    <span className="inline-flex items-center gap-1.5">
                      {reasoningOpen ? (
                        <ChevronDown className="h-3.5 w-3.5 text-cyan-400" aria-hidden="true" />
                      ) : (
                        <ChevronRight className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                      )}
                      Deterministic reasoning trace ({response.reasoningSteps.length} steps)
                    </span>
                  </button>
                  {reasoningOpen && (
                    <ol className="space-y-1.5 border-t border-slate-800 px-3 py-2.5 text-xs text-slate-300 list-decimal list-inside">
                      {response.reasoningSteps.map((step, idx) => (
                        <li key={idx} className="leading-relaxed">
                          {step}
                        </li>
                      ))}
                    </ol>
                  )}
                </div>
              </SurfaceCard>

              {/* Simulated Retrieval Trace */}
              <SurfaceCard className="p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-mono text-[11px] uppercase tracking-wider text-slate-400">
                    Simulated Retrieval Trace (Demo Explanation UI)
                  </h3>
                  <span className="font-mono text-[10px] text-slate-500">
                    No live vector DB / LLM active
                  </span>
                </div>
                <div className="mt-3 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                  {response.retrievalTrace.map((trace) => (
                    <div
                      key={trace.method}
                      className={cn(
                        'rounded border p-2.5 text-xs',
                        trace.used
                          ? 'border-cyan-500/30 bg-cyan-950/15'
                          : 'border-slate-800 bg-[#0b0f16] opacity-70'
                      )}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-mono font-semibold text-slate-100">
                          {trace.method}
                        </span>
                        <span className="inline-flex items-center gap-1 font-mono text-[10px] text-cyan-300">
                          <Clock className="h-2.5 w-2.5" aria-hidden="true" />
                          {trace.used ? `${trace.hits} hits · ${trace.latencyMs}ms` : 'Skipped'}
                        </span>
                      </div>
                      <p className="mt-1 text-[11px] leading-snug text-slate-400">
                        {trace.summary}
                      </p>
                    </div>
                  ))}
                </div>
              </SurfaceCard>

              {/* Affected Components + Evidence Cards */}
              <div className="grid gap-4 lg:grid-cols-12">
                <SurfaceCard className="p-4 lg:col-span-5">
                  <h3 className="font-mono text-[11px] uppercase tracking-wider text-slate-400">
                    Affected Components ({response.affectedComponents.length})
                  </h3>
                  {response.affectedComponents.length === 0 ? (
                    <p className="mt-3 text-xs text-slate-500">
                      No repository components matched this query.
                    </p>
                  ) : (
                    <ul className="mt-2.5 space-y-2">
                      {response.affectedComponents.map((comp) => (
                        <li key={comp.name}>
                          <Link
                            href={comp.href}
                            className="flex items-center justify-between gap-2 rounded-md border border-slate-800 bg-[#0b0f16] p-2.5 hover:border-cyan-500/40"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 font-mono text-xs font-medium text-cyan-200">
                                <Cpu className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                                <span className="truncate">{comp.name}</span>
                              </div>
                              <div className="mt-0.5 text-[11px] text-slate-400">
                                {comp.role}
                              </div>
                            </div>
                            <ArrowRight className="h-3.5 w-3.5 shrink-0 text-slate-500" aria-hidden="true" />
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                </SurfaceCard>

                <SurfaceCard className="p-4 lg:col-span-7">
                  <h3 className="font-mono text-[11px] uppercase tracking-wider text-slate-400">
                    Source Evidence ({response.evidence.length})
                  </h3>
                  {response.evidence.length === 0 ? (
                    <p className="mt-3 text-xs text-slate-500">
                      No source files, commits, or ADRs matched this query.
                    </p>
                  ) : (
                    <ul className="mt-2.5 space-y-2.5">
                      {response.evidence.map((ev) => {
                        const Icon =
                          ev.kind === 'commit'
                            ? GitCommitHorizontal
                            : ev.kind === 'adr'
                              ? Scale
                              : FileCode2;
                        return (
                          <li key={ev.id}>
                            <Link
                              href={ev.href}
                              className="block rounded-md border border-slate-800 bg-[#0b0f16] p-3 transition-colors hover:border-cyan-500/40"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-slate-100">
                                  <Icon className="h-3.5 w-3.5 text-cyan-400" aria-hidden="true" />
                                  {ev.title}
                                </span>
                                <EvidenceBadge type={ev.evidenceType} compact />
                              </div>
                              <div className="mt-1 font-mono text-[11px] text-indigo-300">
                                {ev.reference}
                              </div>
                              <p className="mt-1.5 text-xs text-slate-300">
                                {ev.snippet}
                              </p>
                            </Link>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </SurfaceCard>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
