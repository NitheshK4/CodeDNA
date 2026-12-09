'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Database,
  Download,
  FileCode2,
  GitBranch,
  Play,
  Route,
  Server,
  ShieldAlert,
  TestTube2,
} from 'lucide-react';
import { useApp } from '@/components/providers/app-context';
import { IMPACT_TARGETS } from '@/lib/data/impact-graph';
import { codeDnaService } from '@/lib/services/codedna-service';
import {
  formatImpactReportMarkdown,
  triggerTextDownload,
} from '@/lib/services/report-export';
import {
  ChangeType,
  ImpactAnalysisResult,
  ImpactedComponent,
} from '@/lib/types/codedna';
import {
  EvidenceBadge,
  SeverityBadge,
  SkeletonBlock,
  SurfaceCard,
} from '@/components/ui/primitives';
import { CopyButton } from '@/components/ui/copy-button';
import { cn } from '@/lib/utils';

const CHANGE_TYPES: { value: ChangeType; label: string; hint: string }[] = [
  { value: 'delete', label: 'Delete', hint: 'Remove symbol entirely' },
  { value: 'rename', label: 'Rename', hint: 'Update exported identifier' },
  { value: 'change_signature', label: 'Change signature', hint: 'Modify params or return type' },
  { value: 'modify_behavior', label: 'Modify behavior', hint: 'Alter validation or side effects' },
];

export function ImpactView() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { pushToast } = useApp();

  const tParam = searchParams.get('target');
  const cParam = searchParams.get('change');
  const hasValidTarget = !tParam || IMPACT_TARGETS.some((t) => t.id === tParam);
  const hasValidChange = !cParam || CHANGE_TYPES.some((ct) => ct.value === cParam);
  const targetId =
    tParam && IMPACT_TARGETS.some((t) => t.id === tParam) ? tParam : 'validateUser';
  const changeType: ChangeType =
    cParam && CHANGE_TYPES.some((ct) => ct.value === cParam)
      ? (cParam as ChangeType)
      : 'delete';

  const [result, setResult] = useState<ImpactAnalysisResult | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState<boolean>(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selectedComponent, setSelectedComponent] = useState<ImpactedComponent | null>(null);
  const mountedRef = useRef(false);
  const requestIdRef = useRef(0);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const isStaleResult =
    !result || result.target.id !== targetId || result.changeType !== changeType;

  const runSimulation = useCallback(
    async (tId: string, cType: ChangeType, notify = false) => {
      const requestId = ++requestIdRef.current;
      setIsAnalyzing(true);
      setLoadError(null);
      try {
        const res = await codeDnaService.runImpactAnalysis(tId, cType);
        if (!mountedRef.current || requestId !== requestIdRef.current) return;
        setResult(res);
        setSelectedComponent(res.prioritizedComponents[0] ?? null);
        if (notify) {
          pushToast({
            title: `Impact simulated: ${res.target.symbolName} (${cType.replace('_', ' ')})`,
            description: `Risk score ${res.riskScore}/100 (${res.riskLevel.toUpperCase()}) · ${res.prioritizedComponents.length} impacted artifacts`,
            variant: 'info',
          });
        }
      } catch (err) {
        if (!mountedRef.current || requestId !== requestIdRef.current) return;
        const message =
          err instanceof Error ? err.message : 'Unable to complete impact traversal.';
        setLoadError(message);
        pushToast({
          title: 'Impact analysis failed',
          description: message,
          variant: 'warning',
        });
      } finally {
        if (mountedRef.current && requestId === requestIdRef.current) {
          setIsAnalyzing(false);
        }
      }
    },
    [pushToast]
  );

  useEffect(() => {
    let active = true;
    const requestId = ++requestIdRef.current;
    codeDnaService
      .runImpactAnalysis(targetId, changeType)
      .then((res) => {
        if (!active || !mountedRef.current || requestId !== requestIdRef.current) return;
        setLoadError(null);
        setResult(res);
        setSelectedComponent(res.prioritizedComponents[0] ?? null);
        setIsAnalyzing(false);
      })
      .catch((err) => {
        if (!active || !mountedRef.current || requestId !== requestIdRef.current) return;
        setLoadError(
          err instanceof Error ? err.message : 'Unable to complete impact traversal.'
        );
        setIsAnalyzing(false);
      });
    return () => {
      active = false;
    };
  }, [changeType, targetId]);

  const handleAnalyzeClick = () => {
    if (isAnalyzing) return;
    runSimulation(targetId, changeType, true);
  };

  const handleTargetChange = (nextTarget: string) => {
    if (nextTarget === targetId) return;
    setLoadError(null);
    setIsAnalyzing(true);
    router.replace(
      `/impact?target=${encodeURIComponent(nextTarget)}&change=${encodeURIComponent(changeType)}`,
      { scroll: false }
    );
  };

  const handleChangeTypeSelect = (nextChange: ChangeType) => {
    if (nextChange === changeType) return;
    setLoadError(null);
    setIsAnalyzing(true);
    router.replace(
      `/impact?target=${encodeURIComponent(targetId)}&change=${encodeURIComponent(nextChange)}`,
      { scroll: false }
    );
  };

  const currentTarget =
    IMPACT_TARGETS.find((t) => t.id === targetId) ?? IMPACT_TARGETS[0];

  const selectedEdgeRelations = useMemo(() => {
    const empty = {
      connectedIds: new Set<string>(),
      relationByNodeId: new Map<string, string>(),
    };
    if (!result || !selectedComponent) return empty;

    const connectedIds = new Set<string>([selectedComponent.id]);
    const relationByNodeId = new Map<string, string>();

    for (const edge of result.layeredGraph.edges) {
      if (edge.target === selectedComponent.id) {
        connectedIds.add(edge.source);
        relationByNodeId.set(edge.source, `→ ${edge.label}`);
      }
      if (edge.source === selectedComponent.id) {
        connectedIds.add(edge.target);
        relationByNodeId.set(edge.target, `← ${edge.label}`);
      }
    }
    return { connectedIds, relationByNodeId };
  }, [result, selectedComponent]);

  const handleDownloadJson = () => {
    if (!result || isAnalyzing || isStaleResult) return;
    const filename = `impact-${result.target.id}-${result.changeType}.json`;
    const downloaded = triggerTextDownload(
      filename,
      JSON.stringify(result, null, 2),
      'application/json;charset=utf-8'
    );
    if (!downloaded) {
      pushToast({
        title: 'Download failed',
        description: 'Could not trigger browser download for the impact report.',
        variant: 'warning',
      });
      return;
    }
    pushToast({
      title: `Downloaded ${filename}`,
      description: 'Saved structured blast-radius payload.',
      variant: 'success',
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-50">
            Change Impact Analysis
          </h1>
          <p className="text-xs text-slate-400">
            Deterministic dependency-graph traversal predicting blast radius, API routes, DB touchpoints, and required tests.
          </p>
        </div>
        {!isAnalyzing && !isStaleResult && result && (
          <div className="flex flex-wrap items-center gap-2">
            <CopyButton
              key={`${result.target.id}-${result.changeType}`}
              value={formatImpactReportMarkdown(result)}
              label="Copy Markdown report"
              size="sm"
            />
            <button
              type="button"
              onClick={handleDownloadJson}
              className="inline-flex min-h-6 items-center gap-1.5 rounded border border-slate-700/90 bg-[#0b0f16] px-2.5 py-1 font-mono text-xs text-slate-300 hover:border-cyan-500/45 hover:text-cyan-200"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Export JSON
            </button>
          </div>
        )}
      </div>

      {(!hasValidTarget || !hasValidChange) && (
        <div
          role="status"
          className="rounded-lg border border-amber-500/35 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-200"
        >
          Unrecognized query parameter (
          {[
            !hasValidTarget ? `target="${tParam}"` : null,
            !hasValidChange ? `change="${cParam}"` : null,
          ]
            .filter(Boolean)
            .join(', ')}
          ) ignored; showing simulation for{' '}
          <span className="font-mono font-semibold">{targetId}</span> ({changeType.replace('_', ' ')}).
        </div>
      )}

      {/* Controls */}
      <SurfaceCard className="p-4 space-y-4">
        <div className="grid gap-4 lg:grid-cols-12 lg:items-end">
          <div className="lg:col-span-5">
            <label
              htmlFor="impact-target-select"
              className="block font-mono text-[11px] uppercase tracking-wider text-slate-400"
            >
              Target Symbol / File
            </label>
            <select
              id="impact-target-select"
              value={targetId}
              onChange={(e) => handleTargetChange(e.target.value)}
              className="mt-1.5 w-full rounded-md border border-slate-700 bg-[#0b0f16] px-3 py-2 font-mono text-xs text-slate-100"
            >
              {IMPACT_TARGETS.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.displayLabel}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-5">
            <span className="block font-mono text-[11px] uppercase tracking-wider text-slate-400">
              Proposed Change Type
            </span>
            <div className="mt-1.5 flex flex-wrap gap-1.5" role="group" aria-label="Change type">
              {CHANGE_TYPES.map((ct) => {
                const active = changeType === ct.value;
                return (
                  <button
                    key={ct.value}
                    type="button"
                    aria-pressed={active}
                    title={ct.hint}
                    onClick={() => handleChangeTypeSelect(ct.value)}
                    className={cn(
                      'rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors',
                      active
                        ? 'border-cyan-400 bg-cyan-500/15 text-cyan-200'
                        : 'border-slate-800 bg-[#0b0f16] text-slate-300 hover:border-slate-700'
                    )}
                  >
                    {ct.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-2">
            <button
              type="button"
              onClick={handleAnalyzeClick}
              disabled={isAnalyzing}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-md bg-cyan-500 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-60"
            >
              <Play className="h-3.5 w-3.5" aria-hidden="true" />
              {isAnalyzing ? 'Traversing...' : 'Analyze impact'}
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/80 pt-3 text-xs text-slate-400">
          <span>
            <strong className="font-mono text-slate-200">{currentTarget.filePath}:{currentTarget.lineRange}</strong> — {currentTarget.description}
          </span>
          <Link
            href={`/architecture?module=${encodeURIComponent(currentTarget.moduleId)}`}
            className="font-mono text-[11px] text-cyan-400 hover:underline shrink-0"
          >
            View {currentTarget.moduleId} in graph →
          </Link>
        </div>
      </SurfaceCard>

      {loadError ? (
        <SurfaceCard className="p-6 text-center">
          <div role="alert" className="space-y-3">
            <p className="text-sm font-medium text-rose-300">Impact analysis failed</p>
            <p className="text-xs text-slate-400">{loadError}</p>
            <button
              type="button"
              onClick={() => runSimulation(targetId, changeType, false)}
              className="inline-flex items-center gap-1.5 rounded-md border border-cyan-500/40 bg-cyan-500/10 px-3 py-1.5 text-xs font-medium text-cyan-200 hover:bg-cyan-500/20"
            >
              Retry simulation
            </button>
          </div>
        </SurfaceCard>
      ) : isAnalyzing || isStaleResult || !result ? (
        <div className="space-y-4" aria-busy="true" aria-label="Simulating impact traversal">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
            <SkeletonBlock className="h-24 lg:col-span-2" />
            <SkeletonBlock className="h-24" />
            <SkeletonBlock className="h-24" />
            <SkeletonBlock className="h-24" />
            <SkeletonBlock className="h-24" />
          </div>
          <SkeletonBlock className="h-64 w-full" />
        </div>
      ) : (
        <div className="space-y-5">
          {/* Risk Summary Strip */}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
            <SurfaceCard
              className={cn(
                'p-4 lg:col-span-2',
                result.riskLevel === 'critical'
                  ? 'border-rose-500/45 bg-rose-950/15'
                  : result.riskLevel === 'high'
                    ? 'border-amber-500/45 bg-amber-950/15'
                    : 'border-indigo-500/35'
              )}
            >
              <div className="flex items-center justify-between">
                <span className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
                  Blast Radius Risk
                </span>
                <SeverityBadge severity={result.riskLevel} />
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="font-mono text-2xl font-semibold text-slate-50">
                  {result.riskScore}
                </span>
                <span className="font-mono text-xs text-slate-400">/ 100 risk score</span>
              </div>
              <p className="mt-1.5 text-[11px] text-slate-300">{result.summary}</p>
            </SurfaceCard>

            <SurfaceCard className="p-4">
              <div className="flex items-center justify-between text-slate-400">
                <span className="font-mono text-[10px] uppercase">Direct</span>
                <Activity className="h-3.5 w-3.5 text-rose-400" aria-hidden="true" />
              </div>
              <div className="mt-2 font-mono text-2xl font-semibold text-slate-100">
                {result.directDependents.length}
              </div>
              <div className="mt-1 text-[11px] text-slate-400">1-hop callers</div>
            </SurfaceCard>

            <SurfaceCard className="p-4">
              <div className="flex items-center justify-between text-slate-400">
                <span className="font-mono text-[10px] uppercase">Transitive</span>
                <GitBranch className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
              </div>
              <div className="mt-2 font-mono text-2xl font-semibold text-slate-100">
                {result.transitiveDependents.length}
              </div>
              <div className="mt-1 text-[11px] text-slate-400">2-hop dependents</div>
            </SurfaceCard>

            <SurfaceCard className="p-4">
              <div className="flex items-center justify-between text-slate-400">
                <span className="font-mono text-[10px] uppercase">APIs & DB</span>
                <Server className="h-3.5 w-3.5 text-cyan-400" aria-hidden="true" />
              </div>
              <div className="mt-2 font-mono text-2xl font-semibold text-slate-100">
                {result.affectedApis.length} / {result.databaseTouchpoints.length}
              </div>
              <div className="mt-1 text-[11px] text-slate-400">Routes / tables</div>
            </SurfaceCard>

            <SurfaceCard className="p-4">
              <div className="flex items-center justify-between text-slate-400">
                <span className="font-mono text-[10px] uppercase">Tests</span>
                <TestTube2 className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
              </div>
              <div className="mt-2 font-mono text-2xl font-semibold text-slate-100">
                {result.affectedTests.length}
              </div>
              <div className="mt-1 text-[11px] text-slate-400">Mapped suites</div>
            </SurfaceCard>
          </div>

          {/* Layered Impact Graph */}
          <SurfaceCard className="p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 pb-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-100">
                  Layered Dependency Propagation Graph
                </h2>
                <p className="text-xs text-slate-400">
                  Left-to-right blast radius from target symbol across direct callers, transitive APIs, and persistence/test boundaries.
                </p>
              </div>
              <span className="font-mono text-[11px] text-slate-400">
                {result.layeredGraph.edges.length} propagation edge
                {result.layeredGraph.edges.length === 1 ? '' : 's'} · Click any component to trace
              </span>
            </div>

            <div className="mt-4 grid gap-4 md:grid-cols-4">
              {[
                { layer: 0, title: 'Layer 0 · Target', accent: 'border-rose-500/50 bg-rose-500/10' },
                { layer: 1, title: 'Layer 1 · Direct Callers', accent: 'border-amber-500/40 bg-amber-500/10' },
                { layer: 2, title: 'Layer 2 · Transitive & APIs', accent: 'border-cyan-500/35 bg-cyan-500/10' },
                { layer: 3, title: 'Layer 3 · DB & Tests', accent: 'border-indigo-500/35 bg-indigo-500/10' },
              ].map((col) => {
                const colNodes = result.layeredGraph.nodes.filter(
                  (n) => n.layer === col.layer
                );
                return (
                  <div
                    key={col.layer}
                    className="rounded-lg border border-slate-800 bg-[#0b0f16] p-3 space-y-2.5"
                  >
                    <div className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
                      {col.title}
                    </div>
                    {colNodes.length === 0 ? (
                      <p className="text-[11px] text-slate-400">None in this layer</p>
                    ) : (
                      <div className="space-y-2">
                        {colNodes.map((node) => {
                          const matchingComp = result.prioritizedComponents.find(
                            (c) => c.id === node.id
                          );
                          const isSelected = selectedComponent?.id === node.id;
                          const isEdgeConnected =
                            Boolean(selectedComponent) &&
                            selectedEdgeRelations.connectedIds.has(node.id);
                          const edgeTag = selectedEdgeRelations.relationByNodeId.get(
                            node.id
                          );
                          const isDimmed =
                            Boolean(selectedComponent) && !isEdgeConnected;

                          if (!matchingComp) {
                            return (
                              <div
                                key={node.id}
                                className={cn(
                                  'w-full rounded-md border p-2.5 text-left transition-opacity',
                                  col.accent,
                                  isEdgeConnected && 'ring-1 ring-cyan-400/55',
                                  isDimmed && 'opacity-55'
                                )}
                              >
                                <div className="flex items-center justify-between gap-1.5">
                                  <span className="truncate font-mono text-[11px] font-semibold text-slate-100">
                                    {node.label}
                                  </span>
                                  <SeverityBadge severity={node.severity} />
                                </div>
                                <div className="mt-1 flex items-center justify-between gap-1.5 font-mono text-[10px] text-slate-300">
                                  <span className="truncate">{node.sublabel} · origin</span>
                                  {edgeTag && (
                                    <span className="shrink-0 rounded bg-cyan-500/20 px-1 py-0.5 text-[9px] text-cyan-200">
                                      {edgeTag}
                                    </span>
                                  )}
                                </div>
                              </div>
                            );
                          }
                          return (
                            <button
                              key={node.id}
                              type="button"
                              aria-pressed={isSelected}
                              onClick={() => setSelectedComponent(matchingComp)}
                              className={cn(
                                'w-full rounded-md border p-2.5 text-left transition-all',
                                col.accent,
                                isSelected
                                  ? 'ring-2 ring-cyan-400'
                                  : isEdgeConnected
                                    ? 'ring-1 ring-cyan-400/55'
                                    : isDimmed
                                      ? 'opacity-55 hover:opacity-90'
                                      : null
                              )}
                            >
                              <div className="flex items-center justify-between gap-1.5">
                                <span className="truncate font-mono text-[11px] font-semibold text-slate-100">
                                  {node.label}
                                </span>
                                <SeverityBadge severity={node.severity} />
                              </div>
                              <div className="mt-1 flex items-center justify-between gap-1.5 font-mono text-[10px] text-slate-400">
                                <span className="truncate">{node.sublabel}</span>
                                {edgeTag && (
                                  <span className="shrink-0 rounded bg-cyan-500/20 px-1 py-0.5 text-[9px] text-cyan-200">
                                    {edgeTag}
                                  </span>
                                )}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </SurfaceCard>

          {/* Prioritized Affected Components + Trace Path & Recommendations */}
          <div className="grid gap-4 lg:grid-cols-12">
            {/* Prioritized List */}
            <SurfaceCard className="p-5 lg:col-span-7 space-y-3">
              <div className="flex items-center justify-between border-b border-slate-800/80 pb-3">
                <h2 className="text-sm font-semibold text-slate-100">
                  Prioritized Affected Components ({result.prioritizedComponents.length})
                </h2>
                <span className="font-mono text-[11px] text-slate-400">
                  Sorted by severity
                </span>
              </div>

              {result.prioritizedComponents.length === 0 ? (
                <p className="rounded-md border border-slate-800 bg-[#0b0f16] p-4 text-xs text-slate-400">
                  No downstream impacted artifacts detected for this change configuration.
                </p>
              ) : (
                <ul className="space-y-2.5">
                  {result.prioritizedComponents.map((comp) => {
                    const selected = selectedComponent?.id === comp.id;
                    const CatIcon =
                      comp.category === 'api'
                        ? Server
                        : comp.category === 'database'
                          ? Database
                          : comp.category === 'test'
                            ? TestTube2
                            : FileCode2;

                    return (
                      <li key={comp.id}>
                        <button
                          type="button"
                          aria-pressed={selected}
                          onClick={() => setSelectedComponent(comp)}
                          className={cn(
                            'w-full rounded-lg border p-3 text-left transition-colors',
                            selected
                              ? 'border-cyan-400 bg-cyan-500/10'
                              : 'border-slate-800 bg-[#0b0f16] hover:border-slate-700'
                          )}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-2 font-mono text-xs font-semibold text-slate-100">
                              <CatIcon className="h-3.5 w-3.5 text-cyan-400" aria-hidden="true" />
                              {comp.name}
                            </span>
                            <div className="flex items-center gap-1.5">
                              <EvidenceBadge type={comp.evidenceType} compact />
                              <SeverityBadge severity={comp.severity} />
                            </div>
                          </div>
                          <p className="mt-1.5 text-xs text-slate-300">
                            {comp.whyAffected}
                          </p>
                          <div className="mt-2 flex items-center justify-between gap-2 font-mono text-[10px] text-slate-400">
                            <span className="[overflow-wrap:anywhere]">
                              {comp.filePath}
                              {comp.lineRange ? `:${comp.lineRange}` : ''}
                            </span>
                            <span className="shrink-0 text-cyan-300">
                              Hop {comp.hopDistance} · Click to inspect trace
                            </span>
                          </div>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </SurfaceCard>

            {/* Right Pane: Trace Inspector + Recommendations */}
            <div className="space-y-4 lg:col-span-5">
              {/* Trace Path Inspector */}
              <SurfaceCard className="p-5">
                <div className="flex items-center gap-2 border-b border-slate-800/80 pb-3">
                  <Route className="h-4 w-4 text-cyan-400" aria-hidden="true" />
                  <h2 className="text-sm font-semibold text-slate-100">
                    Impact Trace Path
                  </h2>
                </div>

                {selectedComponent ? (
                  <div className="mt-3 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs font-semibold text-cyan-200">
                        {selectedComponent.name}
                      </span>
                      <SeverityBadge severity={selectedComponent.severity} />
                    </div>
                    <p className="text-xs text-slate-300">
                      {selectedComponent.whyAffected}
                    </p>
                    <ol className="space-y-1.5 rounded-md border border-slate-800 bg-[#0b0f16] p-3">
                      {selectedComponent.tracePath.map((step, idx) => (
                        <li
                          key={`${step}-${idx}`}
                          className="flex items-center gap-2 font-mono text-[11px] text-slate-200"
                        >
                          <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-cyan-500/20 text-[10px] text-cyan-300">
                            {idx + 1}
                          </span>
                          <span className="[overflow-wrap:anywhere]">{step}</span>
                        </li>
                      ))}
                    </ol>
                    <Link
                      href={`/architecture?module=${encodeURIComponent(selectedComponent.moduleId)}`}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-cyan-400 hover:underline"
                    >
                      Open {selectedComponent.moduleId} in Architecture Explorer
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  </div>
                ) : (
                  <p className="mt-3 text-xs text-slate-400">
                    Select any affected component to inspect the dependency path from {result.target.symbolName}.
                  </p>
                )}
              </SurfaceCard>

              {/* Recommendations */}
              <SurfaceCard className="p-5">
                <div className="flex items-center gap-2 border-b border-slate-800/80 pb-3">
                  <ShieldAlert className="h-4 w-4 text-amber-400" aria-hidden="true" />
                  <h2 className="text-sm font-semibold text-slate-100">
                    Migration & Verification Plan
                  </h2>
                </div>

                {result.recommendations.length === 0 ? (
                  <p className="mt-3 text-xs text-slate-400">
                    No additional migration actions required for this change configuration.
                  </p>
                ) : (
                  <ul className="mt-3 space-y-2.5">
                    {result.recommendations.map((rec) => (
                      <li
                        key={`${rec.priority}-${rec.title}`}
                        className="rounded-md border border-slate-800 bg-[#0b0f16] p-3"
                      >
                        <div className="flex items-center gap-2">
                          <span
                            className={cn(
                              'rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold',
                              rec.priority === 'P0'
                                ? 'bg-rose-500/15 text-rose-300'
                                : rec.priority === 'P1'
                                  ? 'bg-amber-500/15 text-amber-300'
                                  : 'bg-indigo-500/15 text-indigo-300'
                            )}
                          >
                            {rec.priority}
                          </span>
                          <span className="text-xs font-semibold text-slate-100">
                            {rec.title}
                          </span>
                        </div>
                        <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
                          {rec.detail}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}

                <div className="mt-3 flex items-center gap-1.5 text-[11px] text-slate-400">
                  <AlertTriangle className="h-3.5 w-3.5 text-amber-400 shrink-0" aria-hidden="true" />
                  <span>
                    Verify affected tests locally; blast radius is derived deterministically from seeded AST edges.
                  </span>
                </div>
              </SurfaceCard>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
