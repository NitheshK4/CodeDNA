'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  Background,
  BackgroundVariant,
  Edge,
  MarkerType,
  MiniMap,
  OnNodesChange,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
} from '@xyflow/react';
import {
  Activity,
  AlertTriangle,
  ArrowLeftRight,
  ArrowRight,
  Filter,
  GitCommitHorizontal,
  GitCompare,
  Layers,
  Map as MapIcon,
  Maximize2,
  MessageSquareCode,
  RefreshCw,
  RotateCcw,
  Route,
  Scale,
  X,
  Zap,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { IMPACT_TARGETS } from '@/lib/data/impact-graph';
import { codeDnaService } from '@/lib/services/codedna-service';
import {
  computeGraphMetrics,
  detectCircularDependencies,
  findDependencyPath,
} from '@/lib/services/graph-utils';
import {
  CommitRecord,
  DecisionRecord,
  EdgeType,
  GraphEdge,
  HealthStatus,
  Language,
  ModuleRecord,
} from '@/lib/types/codedna';
import {
  ModuleFlowNode,
  ModuleNode,
} from '@/components/architecture/module-node';
import {
  HealthBadge,
  SkeletonBlock,
  SurfaceCard,
} from '@/components/ui/primitives';
import { CopyButton } from '@/components/ui/copy-button';
import { cn, formatShortDate } from '@/lib/utils';

const nodeTypes = {
  moduleNode: ModuleNode,
};

const EDGE_COLORS: Record<EdgeType, string> = {
  imports: '#22d3ee',
  calls: '#818cf8',
  api: '#34d399',
  database: '#f59e0b',
};

const CORE_MODULE_IDS = new Set([
  'apps/api',
  'modules/auth',
  'modules/users',
  'modules/checkout',
  'modules/orders',
  'modules/payments',
  'modules/cart',
  'modules/fraud',
  'modules/catalog',
  'modules/inventory',
  'infrastructure/cache',
  'infrastructure/database',
  'packages/shared-errors',
  'analytics/reconciliation',
  'tests',
]);

const FIT_VIEW_OPTIONS = { padding: 0.16 };
const PRO_OPTIONS = { hideAttribution: true };

// Deterministic alternative "Force-clustered" positions covering all 31 repository modules
const FORCE_POSITIONS: Record<string, { x: number; y: number }> = {
  'tests/load': { x: -130, y: 260 },
  'packages/validation': { x: 140, y: -50 },
  'packages/shared-errors': { x: 140, y: 90 },
  'apps/api': { x: 140, y: 260 },
  'modules/cart': { x: 140, y: 420 },
  tests: { x: 140, y: 560 },
  'apps/worker': { x: 140, y: 700 },
  'apps/admin-api': { x: 140, y: 840 },
  'packages/config': { x: 430, y: -190 },
  'infrastructure/secrets': { x: 430, y: -60 },
  'modules/auth': { x: 430, y: 70 },
  'modules/users': { x: 430, y: 210 },
  'modules/checkout': { x: 460, y: 370 },
  'modules/fraud': { x: 460, y: 540 },
  'modules/pricing': { x: 460, y: 690 },
  'modules/webhooks': { x: 460, y: 840 },
  'modules/notifications': { x: 460, y: 980 },
  'infrastructure/observability': { x: 750, y: -70 },
  'infrastructure/cache': { x: 750, y: 70 },
  'modules/orders': { x: 760, y: 250 },
  'modules/payments': { x: 760, y: 430 },
  'modules/shipping': { x: 760, y: 590 },
  'packages/events': { x: 760, y: 740 },
  'modules/catalog': { x: 1040, y: 80 },
  'infrastructure/database': { x: 1050, y: 230 },
  'modules/inventory': { x: 1040, y: 380 },
  'analytics/reconciliation': { x: 1040, y: 520 },
  'scripts/migrations': { x: 1050, y: 660 },
  'analytics/feature-store': { x: 1040, y: 800 },
  'analytics/ltv-pipeline': { x: 1040, y: 940 },
  'analytics/anomaly-detector': { x: 1040, y: 1080 },
};

interface ExplorerPayload {
  modules: ModuleRecord[];
  edges: GraphEdge[];
  commits: CommitRecord[];
  decisions: DecisionRecord[];
}

function ArchitectureExplorerInner() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { zoomIn, zoomOut, fitView } = useReactFlow();

  const [data, setData] = useState<ExplorerPayload | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [riskFilter, setRiskFilter] = useState<'All' | HealthStatus>('All');
  const [visibleEdgeTypes, setVisibleEdgeTypes] = useState<Record<EdgeType, boolean>>({
    imports: true,
    calls: true,
    api: true,
    database: true,
  });
  const [layoutMode, setLayoutMode] = useState<'hierarchical' | 'force'>('hierarchical');
  const [dragOverrides, setDragOverrides] = useState<Record<string, { x: number; y: number }>>({});
  const [depthLimit, setDepthLimit] = useState<number>(3); // 1, 2, or 3 (All)
  const [showMinimap, setShowMinimap] = useState(true);
  const [pathFrom, setPathFrom] = useState<string>('apps/api');
  const [pathTo, setPathTo] = useState<string>('modules/payments');
  const [pathTracingEnabled, setPathTracingEnabled] = useState<boolean>(false);
  const [showFiltersMobile, setShowFiltersMobile] = useState(false);
  const pendingFitRef = useRef<boolean>(false);
  const mountedRef = useRef(false);

  const showAllModules = searchParams.get('scope') === 'all';
  const circularOnly = searchParams.get('circular') === 'true';
  const checkoutFlowActive = !circularOnly && searchParams.get('flow') === 'checkout';
  const langParam = searchParams.get('language');
  const languageFilter: 'All' | Language =
    langParam === 'TypeScript' || langParam === 'Python' || langParam === 'SQL'
      ? langParam
      : 'All';
  const modParam = searchParams.get('module');
  const selectedModuleId =
    modParam ?? (circularOnly ? 'modules/orders' : 'modules/checkout');

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const retryLoad = useCallback(() => {
    setLoadError(null);
    codeDnaService
      .getArchitectureGraph()
      .then((res) => {
        if (mountedRef.current) {
          setLoadError(null);
          setData(res);
        }
      })
      .catch(() => {
        if (mountedRef.current) {
          setLoadError('Failed to load architecture dependency graph.');
        }
      });
  }, []);

  useEffect(() => {
    let active = true;
    codeDnaService
      .getArchitectureGraph()
      .then((res) => {
        if (active && mountedRef.current) {
          setLoadError(null);
          setData(res);
        }
      })
      .catch(() => {
        if (active && mountedRef.current) {
          setLoadError('Failed to load architecture dependency graph.');
        }
      });
    return () => {
      active = false;
    };
  }, []);

  const updateUrlParam = useCallback(
    (updates: Record<string, string | null>) => {
      const next = new URLSearchParams(searchParams.toString());
      Object.entries(updates).forEach(([key, val]) => {
        if (val === null || val === '') next.delete(key);
        else next.set(key, val);
      });
      const qs = next.toString();
      router.replace(qs ? `/architecture?${qs}` : '/architecture', { scroll: false });
    },
    [router, searchParams]
  );

  // Core graph modules by default; expand to all 31 repository modules when toggled, searching, or filtering
  const visibleModules = useMemo(() => {
    if (!data) return [];
    const hasExplicitScope =
      showAllModules ||
      Boolean(searchTerm.trim()) ||
      languageFilter !== 'All' ||
      riskFilter !== 'All';
    const base = hasExplicitScope
      ? data.modules
      : data.modules.filter(
          (m) =>
            CORE_MODULE_IDS.has(m.id) ||
            m.id === selectedModuleId ||
            m.id === 'infrastructure/secrets'
        );
    return base.filter((m) => {
      if (
        searchTerm.trim() &&
        !m.name.toLowerCase().includes(searchTerm.trim().toLowerCase()) &&
        !m.description.toLowerCase().includes(searchTerm.trim().toLowerCase())
      ) {
        return false;
      }
      if (languageFilter !== 'All' && m.language !== languageFilter) return false;
      if (riskFilter !== 'All' && m.health !== riskFilter) return false;
      return true;
    });
  }, [data, languageFilter, riskFilter, searchTerm, selectedModuleId, showAllModules]);

  const visibleModuleSet = useMemo(
    () => new Set(visibleModules.map((m) => m.id)),
    [visibleModules]
  );

  const edgeTypeCounts = useMemo(() => {
    const counts: Record<EdgeType, number> = {
      imports: 0,
      calls: 0,
      api: 0,
      database: 0,
    };
    if (!data) return counts;
    for (const edge of data.edges) {
      if (visibleModuleSet.has(edge.source) && visibleModuleSet.has(edge.target)) {
        counts[edge.type] += 1;
      }
    }
    return counts;
  }, [data, visibleModuleSet]);

  const graphMetrics = useMemo(() => {
    if (!data) return {};
    return computeGraphMetrics(data.modules, data.edges);
  }, [data]);

  const activeEdges = useMemo(() => {
    if (!data) return [];
    return data.edges.filter(
      (e) =>
        visibleEdgeTypes[e.type] &&
        visibleModuleSet.has(e.source) &&
        visibleModuleSet.has(e.target)
    );
  }, [data, visibleEdgeTypes, visibleModuleSet]);

  const resetExplorer = useCallback(() => {
    setSearchTerm('');
    setRiskFilter('All');
    setVisibleEdgeTypes({
      imports: true,
      calls: true,
      api: true,
      database: true,
    });
    setLayoutMode('hierarchical');
    setDragOverrides({});
    setDepthLimit(3);
    setPathFrom('apps/api');
    setPathTo('modules/payments');
    setPathTracingEnabled(false);
    pendingFitRef.current = true;
    updateUrlParam({
      scope: null,
      circular: null,
      flow: null,
      language: null,
      module: 'modules/checkout',
    });
  }, [updateUrlParam]);

  const hasCustomGraphState =
    showAllModules ||
    Boolean(searchTerm.trim()) ||
    riskFilter !== 'All' ||
    languageFilter !== 'All' ||
    layoutMode !== 'hierarchical' ||
    Object.keys(dragOverrides).length > 0 ||
    circularOnly ||
    checkoutFlowActive ||
    depthLimit < 3 ||
    pathTracingEnabled ||
    Object.values(visibleEdgeTypes).some((enabled) => !enabled);

  // Depth-from-selected-node BFS set
  const withinDepthSet = useMemo(() => {
    if (depthLimit >= 3) {
      return null; // All visible
    }
    const anchorId =
      selectedModuleId && visibleModuleSet.has(selectedModuleId)
        ? selectedModuleId
        : visibleModules[0]?.id;
    if (!anchorId) {
      return new Set<string>();
    }
    const visited = new Set<string>([anchorId]);
    let frontier = [anchorId];
    for (let step = 0; step < depthLimit; step += 1) {
      const nextFrontier: string[] = [];
      for (const node of frontier) {
        for (const edge of activeEdges) {
          if (edge.source === node && !visited.has(edge.target)) {
            visited.add(edge.target);
            nextFrontier.push(edge.target);
          }
          if (edge.target === node && !visited.has(edge.source)) {
            visited.add(edge.source);
            nextFrontier.push(edge.source);
          }
        }
      }
      frontier = nextFrontier;
    }
    return visited;
  }, [activeEdges, depthLimit, selectedModuleId, visibleModuleSet, visibleModules]);

  const effectivePathFrom = visibleModuleSet.has(pathFrom)
    ? pathFrom
    : visibleModules[0]?.id ?? '';
  const effectivePathTo = visibleModuleSet.has(pathTo)
    ? pathTo
    : visibleModules[visibleModules.length > 1 ? 1 : 0]?.id ?? '';

  const pathResult = useMemo(() => {
    if (!pathTracingEnabled || !data || !effectivePathFrom || !effectivePathTo) {
      return null;
    }
    return findDependencyPath(
      effectivePathFrom,
      effectivePathTo,
      visibleModules,
      activeEdges
    );
  }, [activeEdges, data, effectivePathFrom, effectivePathTo, pathTracingEnabled, visibleModules]);

  const pathNodeSet = useMemo(
    () => new Set(pathResult?.nodeIds ?? []),
    [pathResult]
  );
  const pathEdgeSet = useMemo(
    () => new Set(pathResult?.edgeIds ?? []),
    [pathResult]
  );

  const cycleAnalysis = useMemo(
    () => detectCircularDependencies(visibleModules, activeEdges),
    [activeEdges, visibleModules]
  );

  const flowNodes: ModuleFlowNode[] = useMemo(() => {
    return visibleModules.map((m) => {
      const basePos =
        layoutMode === 'force'
          ? FORCE_POSITIONS[m.id] ?? m.position
          : m.position;
      const pos = dragOverrides[m.id] ?? basePos;
      const inCycle = cycleAnalysis.cycleModuleIds.has(m.id);
      const inFlow = activeEdges.some(
        (e) => e.inCheckoutFlow && (e.source === m.id || e.target === m.id)
      );
      const inPath = pathTracingEnabled && pathNodeSet.has(m.id);

      let dimmed = false;
      if (withinDepthSet && !withinDepthSet.has(m.id)) dimmed = true;
      if (circularOnly && !inCycle) dimmed = true;
      if (checkoutFlowActive && !inFlow) dimmed = true;
      if (pathTracingEnabled && pathResult?.found && !inPath) dimmed = true;

      return {
        id: m.id,
        type: 'moduleNode',
        position: pos,
        selected: m.id === selectedModuleId,
        data: {
          module: m,
          selected: m.id === selectedModuleId,
          dimmed,
          highlighted: inPath,
          inCycle: circularOnly && inCycle,
          inFlow: checkoutFlowActive && inFlow,
        },
      };
    });
  }, [
    activeEdges,
    checkoutFlowActive,
    circularOnly,
    cycleAnalysis.cycleModuleIds,
    dragOverrides,
    layoutMode,
    pathNodeSet,
    pathResult?.found,
    pathTracingEnabled,
    selectedModuleId,
    visibleModules,
    withinDepthSet,
  ]);

  useEffect(() => {
    if (!pendingFitRef.current) return;
    pendingFitRef.current = false;
    const raf = window.requestAnimationFrame(() => {
      fitView({ padding: 0.16, duration: 250 });
    });
    return () => window.cancelAnimationFrame(raf);
  }, [fitView, flowNodes, layoutMode]);

  const handleNodesChange: OnNodesChange<ModuleFlowNode> = useCallback(
    (changes) => {
      const positionChanges = changes.getByType('position');
      if (positionChanges.length > 0) {
        setDragOverrides((prev) => {
          const next = { ...prev };
          for (const change of positionChanges) {
            if (change.position) {
              next[change.id] = change.position;
            }
          }
          return next;
        });
      }
      for (const change of changes.getByType('select')) {
        if (change.selected && change.id !== selectedModuleId) {
          updateUrlParam({ module: change.id });
        }
      }
    },
    [selectedModuleId, updateUrlParam]
  );

  const flowEdges: Edge[] = useMemo(() => {
    return activeEdges.map((e) => {
      const isHighlightedCycle =
        circularOnly && cycleAnalysis.cycleEdgeIds.has(e.id);
      const isHighlightedFlow = checkoutFlowActive && Boolean(e.inCheckoutFlow);
      const isHighlightedPath = pathTracingEnabled && pathEdgeSet.has(e.id);

      const hasFocusMode =
        circularOnly ||
        checkoutFlowActive ||
        (pathTracingEnabled && Boolean(pathResult?.found)) ||
        Boolean(withinDepthSet);

      const matchesDepth =
        !withinDepthSet ||
        (withinDepthSet.has(e.source) && withinDepthSet.has(e.target));

      const emphasized =
        matchesDepth &&
        (isHighlightedCycle ||
          isHighlightedFlow ||
          isHighlightedPath ||
          (!circularOnly && !checkoutFlowActive && !pathTracingEnabled));

      const strokeColor = isHighlightedCycle
        ? '#fb7185'
        : isHighlightedFlow || isHighlightedPath
          ? '#22d3ee'
          : EDGE_COLORS[e.type];

      return {
        id: e.id,
        source: e.source,
        target: e.target,
        label: emphasized ? e.label : undefined,
        animated: matchesDepth && (isHighlightedCycle || isHighlightedFlow || isHighlightedPath),
        markerEnd: {
          type: MarkerType.ArrowClosed,
          color: strokeColor,
          width: 16,
          height: 16,
        },
        style: {
          stroke: strokeColor,
          strokeWidth:
            isHighlightedCycle || isHighlightedFlow || isHighlightedPath ? 2.4 : 1.5,
          opacity: hasFocusMode && !emphasized ? 0.16 : 0.88,
        },
        labelStyle: {
          fill: '#cbd5e1',
          fontSize: 10,
          fontFamily: 'var(--font-geist-mono)',
        },
        labelBgStyle: {
          fill: '#0d121a',
          fillOpacity: 0.9,
        },
      };
    });
  }, [
    activeEdges,
    checkoutFlowActive,
    circularOnly,
    cycleAnalysis.cycleEdgeIds,
    pathEdgeSet,
    pathResult?.found,
    pathTracingEnabled,
    withinDepthSet,
  ]);

  const selectedModule = useMemo(
    () => data?.modules.find((m) => m.id === selectedModuleId) ?? null,
    [data, selectedModuleId]
  );

  const selectedRelations = useMemo(() => {
    if (!data || !selectedModule) return { outgoing: [], incoming: [] };
    return {
      outgoing: data.edges.filter((e) => e.source === selectedModule.id),
      incoming: data.edges.filter((e) => e.target === selectedModule.id),
    };
  }, [data, selectedModule]);

  const selectedCommits = useMemo(() => {
    if (!data || !selectedModule) return [];
    return data.commits.filter((c) => c.affectedModules.includes(selectedModule.id));
  }, [data, selectedModule]);

  const selectedDecisions = useMemo(() => {
    if (!data || !selectedModule) return [];
    return data.decisions.filter((d) => d.relatedModules.includes(selectedModule.id));
  }, [data, selectedModule]);

  const matchingImpactTarget = useMemo(() => {
    if (!selectedModule) return null;
    return IMPACT_TARGETS.find((t) => t.moduleId === selectedModule.id) ?? null;
  }, [selectedModule]);

  const hasValidModuleParam =
    !modParam || !data || data.modules.some((m) => m.id === modParam);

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
      <div className="space-y-4" aria-busy="true" aria-label="Loading architecture explorer">
        <SkeletonBlock className="h-14 w-full" />
        <div className="grid gap-4 lg:grid-cols-12">
          <SkeletonBlock className="h-[580px] lg:col-span-3" />
          <SkeletonBlock className="h-[580px] lg:col-span-6" />
          <SkeletonBlock className="h-[580px] lg:col-span-3" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Header + Quick Presets */}
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-50">
            Architecture Explorer
          </h1>
          <p className="text-xs text-slate-400">
            Interactive dependency graph across {visibleModules.length} visible architectural modules ({data.modules.length} total in repository).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowFiltersMobile((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-[#11161f] px-3 py-1.5 text-xs font-medium text-slate-200 xl:hidden"
          >
            <Filter className="h-3.5 w-3.5 text-cyan-400" aria-hidden="true" />
            Filters
          </button>

          <button
            type="button"
            aria-pressed={showAllModules}
            onClick={() => {
              pendingFitRef.current = true;
              updateUrlParam({ scope: showAllModules ? null : 'all' });
            }}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium transition-colors',
              showAllModules
                ? 'border-indigo-500/60 bg-indigo-500/15 text-indigo-200'
                : 'border-slate-700 bg-[#11161f] text-slate-300 hover:border-indigo-500/40 hover:text-indigo-200'
            )}
          >
            <Layers className="h-3.5 w-3.5" aria-hidden="true" />
            {showAllModules ? `All ${data.modules.length} modules` : 'Show all 31 modules'}
          </button>

          <button
            type="button"
            aria-pressed={circularOnly}
            onClick={() => {
              const next = !circularOnly;
              if (next) {
                setPathTracingEnabled(false);
                updateUrlParam({ circular: 'true', flow: null, module: 'modules/orders' });
              } else {
                updateUrlParam({ circular: null });
              }
            }}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium transition-colors',
              circularOnly
                ? 'border-rose-500/60 bg-rose-500/15 text-rose-200'
                : 'border-slate-700 bg-[#11161f] text-slate-300 hover:border-rose-500/40 hover:text-rose-200'
            )}
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Show circular dependencies ({cycleAnalysis.cycles.length})
          </button>

          <button
            type="button"
            aria-pressed={checkoutFlowActive}
            onClick={() => {
              const next = !checkoutFlowActive;
              if (next) {
                setPathTracingEnabled(false);
                updateUrlParam({ flow: 'checkout', circular: null, module: 'modules/checkout' });
              } else {
                updateUrlParam({ flow: null });
              }
            }}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium transition-colors',
              checkoutFlowActive
                ? 'border-cyan-500/60 bg-cyan-500/15 text-cyan-200'
                : 'border-slate-700 bg-[#11161f] text-slate-300 hover:border-cyan-500/40 hover:text-cyan-200'
            )}
          >
            <Zap className="h-3.5 w-3.5" aria-hidden="true" />
            Trace request flow
          </button>
        </div>
      </div>

      {/* Main 3-Pane Explorer */}
      {!hasValidModuleParam && (
        <div
          role="status"
          className="rounded-lg border border-amber-500/35 bg-amber-500/10 px-4 py-2 text-xs text-amber-200"
        >
          Module <span className="font-mono font-semibold">{modParam}</span> was not found in the repository graph; select any node below to inspect it.
        </div>
      )}

      <div className="grid gap-4 xl:grid-cols-12">
        {/* Left Filter Rail */}
        <SurfaceCard
          className={cn(
            'p-4 xl:col-span-3 space-y-5',
            showFiltersMobile ? 'block' : 'hidden xl:block'
          )}
        >
          <div>
            <label
              htmlFor="arch-module-search"
              className="block font-mono text-[11px] uppercase tracking-wider text-slate-400"
            >
              Filter Module
            </label>
            <input
              id="arch-module-search"
              type="search"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              onKeyDown={(e) => {
                if (e.nativeEvent.isComposing || e.key === 'Process') return;
                if (e.key === 'Enter' && visibleModules.length > 0) {
                  updateUrlParam({ module: visibleModules[0].id });
                }
              }}
              placeholder="e.g. auth, checkout, redis..."
              className="mt-1.5 w-full rounded-md border border-slate-800 bg-[#0b0f16] px-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-400"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label
                htmlFor="arch-lang-filter"
                className="block font-mono text-[11px] uppercase tracking-wider text-slate-400"
              >
                Language
              </label>
              <select
                id="arch-lang-filter"
                value={languageFilter}
                onChange={(e) => {
                  const val = e.target.value as 'All' | Language;
                  updateUrlParam({ language: val === 'All' ? null : val });
                }}
                className="mt-1.5 w-full rounded-md border border-slate-800 bg-[#0b0f16] px-2 py-1.5 text-xs text-slate-200"
              >
                <option value="All">All languages</option>
                <option value="TypeScript">TypeScript</option>
                <option value="Python">Python</option>
                <option value="SQL">SQL</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="arch-risk-filter"
                className="block font-mono text-[11px] uppercase tracking-wider text-slate-400"
              >
                Health / Risk
              </label>
              <select
                id="arch-risk-filter"
                value={riskFilter}
                onChange={(e) => setRiskFilter(e.target.value as 'All' | HealthStatus)}
                className="mt-1.5 w-full rounded-md border border-slate-800 bg-[#0b0f16] px-2 py-1.5 text-xs text-slate-200"
              >
                <option value="All">All states</option>
                <option value="at_risk">At risk</option>
                <option value="attention">Attention</option>
                <option value="healthy">Healthy</option>
              </select>
            </div>
          </div>

          {/* Edge Types */}
          <div>
            <span className="block font-mono text-[11px] uppercase tracking-wider text-slate-400">
              Edge Relationships
            </span>
            <div className="mt-2 grid grid-cols-2 gap-2">
              {(['imports', 'calls', 'api', 'database'] as EdgeType[]).map((edgeType) => (
                <label
                  key={edgeType}
                  className="flex cursor-pointer items-center gap-2 rounded border border-slate-800 bg-[#0b0f16] px-2 py-1.5 text-xs text-slate-200 hover:border-slate-700"
                >
                  <input
                    type="checkbox"
                    checked={visibleEdgeTypes[edgeType]}
                    onChange={(e) =>
                      setVisibleEdgeTypes((prev) => ({
                        ...prev,
                        [edgeType]: e.target.checked,
                      }))
                    }
                    className="h-3.5 w-3.5 rounded accent-cyan-400"
                  />
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: EDGE_COLORS[edgeType] }}
                    aria-hidden="true"
                  />
                  <span className="capitalize">{edgeType}</span>
                  <span className="ml-auto font-mono text-[10px] text-slate-400">
                    {edgeTypeCounts[edgeType]}
                  </span>
                </label>
              ))}
            </div>
          </div>

          {/* Depth Slider */}
          <div>
            <div className="flex items-center justify-between">
              <label
                htmlFor="arch-depth-slider"
                className="font-mono text-[11px] uppercase tracking-wider text-slate-400"
              >
                Neighborhood Depth
              </label>
              <span className="font-mono text-xs text-cyan-300">
                {depthLimit >= 3 ? 'All hops' : `${depthLimit} hop${depthLimit === 1 ? '' : 's'}`}
              </span>
            </div>
            <input
              id="arch-depth-slider"
              type="range"
              min={1}
              max={3}
              step={1}
              value={depthLimit}
              onChange={(e) => setDepthLimit(Number(e.target.value))}
              className="mt-2 w-full accent-cyan-400"
            />
          </div>

          {/* Path Tracer */}
          <div className="rounded-lg border border-slate-800 bg-[#0b0f16] p-3 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider text-indigo-300">
                <Route className="h-3.5 w-3.5" aria-hidden="true" />
                Path Tracer
              </span>
              {pathTracingEnabled && (
                <button
                  type="button"
                  onClick={() => setPathTracingEnabled(false)}
                  className="text-[11px] text-slate-400 hover:text-slate-200"
                >
                  Clear
                </button>
              )}
            </div>

            <div className="space-y-2">
              <div className="flex items-end gap-1.5">
                <div className="min-w-0 flex-1">
                  <label htmlFor="path-from" className="text-[11px] text-slate-400">
                    From module
                  </label>
                  <select
                    id="path-from"
                    value={effectivePathFrom}
                    onChange={(e) => setPathFrom(e.target.value)}
                    disabled={visibleModules.length === 0}
                    className="mt-0.5 w-full rounded border border-slate-800 bg-[#11161f] px-2 py-1 font-mono text-[11px] text-slate-200 disabled:opacity-50"
                  >
                    {visibleModules.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                </div>
                <button
                  type="button"
                  aria-label="Swap source and target modules"
                  disabled={visibleModules.length < 2}
                  onClick={() => {
                    setPathFrom(effectivePathTo);
                    setPathTo(effectivePathFrom);
                  }}
                  className="mb-0.5 rounded border border-slate-800 bg-[#11161f] p-1.5 text-indigo-300 hover:border-indigo-500/50 hover:text-indigo-200 disabled:opacity-40"
                >
                  <ArrowLeftRight className="h-3 w-3" aria-hidden="true" />
                </button>
              </div>
              <div>
                <label htmlFor="path-to" className="text-[11px] text-slate-400">
                  To module
                </label>
                <select
                  id="path-to"
                  value={effectivePathTo}
                  onChange={(e) => setPathTo(e.target.value)}
                  disabled={visibleModules.length === 0}
                  className="mt-0.5 w-full rounded border border-slate-800 bg-[#11161f] px-2 py-1 font-mono text-[11px] text-slate-200 disabled:opacity-50"
                >
                  {visibleModules.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                disabled={visibleModules.length === 0}
                onClick={() => {
                  setPathFrom(effectivePathFrom);
                  setPathTo(effectivePathTo);
                  updateUrlParam({ circular: null, flow: null });
                  setPathTracingEnabled(true);
                }}
                className="w-full rounded border border-indigo-500/40 bg-indigo-500/15 py-1.5 text-xs font-medium text-indigo-200 hover:bg-indigo-500/25 disabled:opacity-50"
              >
                Highlight dependency chain
              </button>
            </div>

            {pathTracingEnabled && pathResult && (
              <p className="rounded border border-slate-800 bg-[#11161f] p-2 text-[11px] leading-relaxed text-slate-300">
                {pathResult.explanation}
              </p>
            )}
          </div>
        </SurfaceCard>

        {/* Center React Flow Canvas */}
        <SurfaceCard className="relative flex h-[620px] flex-col overflow-hidden xl:col-span-6">
          {/* Graph Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 bg-[#0c1118] px-3 py-2">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => zoomIn()}
                aria-label="Zoom in"
                className="rounded border border-slate-800 bg-[#111722] p-1.5 text-slate-300 hover:border-slate-700 hover:text-cyan-300"
              >
                <ZoomIn className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => zoomOut()}
                aria-label="Zoom out"
                className="rounded border border-slate-800 bg-[#111722] p-1.5 text-slate-300 hover:border-slate-700 hover:text-cyan-300"
              >
                <ZoomOut className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => fitView({ padding: 0.16, duration: 250 })}
                aria-label="Fit graph to view"
                className="inline-flex items-center gap-1 rounded border border-slate-800 bg-[#111722] px-2 py-1 text-[11px] text-slate-300 hover:border-slate-700 hover:text-cyan-300"
              >
                <Maximize2 className="h-3 w-3" aria-hidden="true" />
                Fit
              </button>
              {hasCustomGraphState && (
                <button
                  type="button"
                  onClick={resetExplorer}
                  aria-label="Reset graph filters and view"
                  className="inline-flex items-center gap-1 rounded border border-slate-800 bg-[#111722] px-2 py-1 text-[11px] text-slate-300 hover:border-cyan-500/45 hover:text-cyan-200"
                >
                  <RotateCcw className="h-3 w-3" aria-hidden="true" />
                  Reset
                </button>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              <div
                className="inline-flex rounded-md border border-slate-800 bg-[#090c11] p-0.5"
                role="group"
                aria-label="Graph layout mode"
              >
                <button
                  type="button"
                  onClick={() => {
                    setLayoutMode('hierarchical');
                    setDragOverrides({});
                    pendingFitRef.current = true;
                  }}
                  className={cn(
                    'rounded px-2 py-1 text-[11px] font-medium',
                    layoutMode === 'hierarchical'
                      ? 'bg-cyan-500/15 text-cyan-200'
                      : 'text-slate-400 hover:text-slate-200'
                  )}
                >
                  Hierarchical
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setLayoutMode('force');
                    setDragOverrides({});
                    pendingFitRef.current = true;
                  }}
                  className={cn(
                    'rounded px-2 py-1 text-[11px] font-medium',
                    layoutMode === 'force'
                      ? 'bg-cyan-500/15 text-cyan-200'
                      : 'text-slate-400 hover:text-slate-200'
                  )}
                >
                  Clustered
                </button>
              </div>

              <button
                type="button"
                aria-pressed={showMinimap}
                onClick={() => setShowMinimap((m) => !m)}
                aria-label="Toggle minimap"
                className={cn(
                  'inline-flex items-center gap-1 rounded border px-2 py-1 text-[11px]',
                  showMinimap
                    ? 'border-cyan-500/40 bg-cyan-500/10 text-cyan-200'
                    : 'border-slate-800 bg-[#111722] text-slate-400'
                )}
              >
                <MapIcon className="h-3 w-3" aria-hidden="true" />
                Map
              </button>
            </div>
          </div>

          {/* React Flow Canvas */}
          <div className="relative flex-1 bg-[#080b10]">
            <ReactFlow
              nodes={flowNodes}
              edges={flowEdges}
              nodeTypes={nodeTypes}
              nodesConnectable={false}
              onNodesChange={handleNodesChange}
              fitView
              fitViewOptions={FIT_VIEW_OPTIONS}
              minZoom={0.35}
              maxZoom={1.7}
              proOptions={PRO_OPTIONS}
            >
              <Background
                variant={BackgroundVariant.Dots}
                gap={20}
                size={1}
                color="#1e293b"
              />
              {showMinimap && visibleModules.length > 0 && (
                <MiniMap
                  nodeColor={(node) => {
                    const mod = (node.data as ModuleFlowNode['data'])?.module;
                    if (!mod) return '#334155';
                    if (mod.health === 'at_risk') return '#f43f5e';
                    if (mod.health === 'attention') return '#f59e0b';
                    return '#22d3ee';
                  }}
                  maskColor="rgba(9, 12, 17, 0.7)"
                />
              )}
            </ReactFlow>

            {visibleModules.length === 0 && (
              <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2.5 bg-[#080b10]/85 p-6 text-center backdrop-blur-[1px]">
                <p className="text-sm font-medium text-slate-200">
                  No repository modules match the active filters.
                </p>
                <p className="text-xs text-slate-400">
                  Adjust the search term, language, or health filter to display graph nodes.
                </p>
                <button
                  type="button"
                  onClick={resetExplorer}
                  className="inline-flex items-center gap-1.5 rounded-md border border-cyan-500/45 bg-cyan-500/15 px-3 py-1.5 text-xs font-medium text-cyan-200 hover:bg-cyan-500/25"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  Reset graph filters
                </button>
              </div>
            )}

            {/* Legend */}
            <div className="pointer-events-none absolute bottom-3 left-3 flex flex-wrap items-center gap-3 rounded-md border border-slate-800/90 bg-[#0b0f16]/90 px-2.5 py-1.5 text-[10px] text-slate-300 backdrop-blur-sm">
              {(['imports', 'calls', 'api', 'database'] as EdgeType[]).map((t) => (
                <span key={t} className="inline-flex items-center gap-1 capitalize">
                  <span
                    className="h-0.5 w-3 rounded-full"
                    style={{ backgroundColor: EDGE_COLORS[t] }}
                  />
                  {t}
                </span>
              ))}
              <span className="inline-flex items-center gap-1 text-rose-300">
                <span className="h-0.5 w-3 rounded-full bg-rose-400" />
                cycle
              </span>
            </div>
          </div>
        </SurfaceCard>

        {/* Right Node Inspector */}
        <SurfaceCard className="p-4 xl:col-span-3 flex flex-col max-h-[620px] overflow-y-auto">
          {selectedModule ? (
            <div className="space-y-4">
              <div className="border-b border-slate-800/80 pb-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <span className="font-mono text-[10px] uppercase tracking-wider text-cyan-400">
                      {selectedModule.layer} layer · {selectedModule.language}
                    </span>
                    <div className="mt-0.5 flex items-center gap-2">
                      <h2 className="truncate font-mono text-sm font-semibold text-slate-50">
                        {selectedModule.name}
                      </h2>
                      <CopyButton
                        key={selectedModule.id}
                        value={selectedModule.path}
                        ariaLabel={`Copy path ${selectedModule.path}`}
                      />
                    </div>
                  </div>
                  <HealthBadge status={selectedModule.health} />
                </div>
                <p className="mt-2 text-xs leading-relaxed text-slate-300">
                  {selectedModule.description}
                </p>

                {selectedModule.riskReason && (
                  <div className="mt-2.5 flex items-start gap-2 rounded border border-amber-500/35 bg-amber-500/10 p-2 text-[11px] text-amber-200">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" aria-hidden="true" />
                    <span>{selectedModule.riskReason}</span>
                  </div>
                )}
              </div>

              {/* Metadata, Ownership & Coupling */}
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="rounded border border-slate-800 bg-[#0b0f16] p-2">
                  <div className="text-[10px] text-slate-400">Owner</div>
                  <div
                    className={cn(
                      'mt-0.5 font-medium',
                      selectedModule.owner ? 'text-slate-100' : 'text-rose-300'
                    )}
                  >
                    {selectedModule.owner ?? 'Unassigned (Risk)'}
                  </div>
                </div>
                <div className="rounded border border-slate-800 bg-[#0b0f16] p-2">
                  <div className="text-[10px] text-slate-400">Scale & Churn</div>
                  <div className="mt-0.5 font-mono text-slate-100">
                    {selectedModule.fileCount}f · {selectedModule.commitCount90d}c/90d
                  </div>
                </div>
                {graphMetrics[selectedModule.id] && (
                  <>
                    <div className="rounded border border-slate-800 bg-[#0b0f16] p-2">
                      <div className="text-[10px] text-slate-400">Fan-in / Fan-out</div>
                      <div className="mt-0.5 font-mono text-slate-100">
                        {graphMetrics[selectedModule.id].fanIn} in · {graphMetrics[selectedModule.id].fanOut} out
                      </div>
                    </div>
                    <div className="rounded border border-slate-800 bg-[#0b0f16] p-2">
                      <div className="text-[10px] text-slate-400">Instability (I)</div>
                      <div className="mt-0.5 font-mono text-cyan-300">
                        {graphMetrics[selectedModule.id].instability.toFixed(2)}
                      </div>
                    </div>
                  </>
                )}
              </div>

              {/* Imports / Outgoing & Dependents / Incoming */}
              <div className="space-y-2.5">
                <div>
                  <h3 className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
                    Outgoing Dependencies ({selectedRelations.outgoing.length})
                  </h3>
                  {selectedRelations.outgoing.length === 0 ? (
                    <p className="mt-1 text-[11px] text-slate-400">Leaf node — no outgoing edges.</p>
                  ) : (
                    <ul className="mt-1.5 space-y-1">
                      {selectedRelations.outgoing.map((edge) => (
                        <li key={edge.id}>
                          <button
                            type="button"
                            onClick={() => {
                              updateUrlParam({ module: edge.target });
                            }}
                            className="flex w-full items-center justify-between rounded border border-slate-800 bg-[#0b0f16] px-2 py-1 text-left text-[11px] hover:border-cyan-500/40"
                          >
                            <span className="truncate font-mono text-slate-200">
                              → {edge.target}
                            </span>
                            <span className="ml-2 shrink-0 font-mono text-[10px] text-slate-400">
                              {edge.type}
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div>
                  <h3 className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
                    Incoming Dependents ({selectedRelations.incoming.length})
                  </h3>
                  {selectedRelations.incoming.length === 0 ? (
                    <p className="mt-1 text-[11px] text-slate-400">Top-level entrypoint — no incoming callers.</p>
                  ) : (
                    <ul className="mt-1.5 space-y-1">
                      {selectedRelations.incoming.map((edge) => (
                        <li key={edge.id}>
                          <button
                            type="button"
                            onClick={() => {
                              updateUrlParam({ module: edge.source });
                            }}
                            className="flex w-full items-center justify-between rounded border border-slate-800 bg-[#0b0f16] px-2 py-1 text-left text-[11px] hover:border-cyan-500/40"
                          >
                            <span className="truncate font-mono text-slate-200">
                              ← {edge.source}
                            </span>
                            <span className="ml-2 shrink-0 font-mono text-[10px] text-slate-400">
                              {edge.type}
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>

              {/* Public APIs & Tables */}
              <div>
                <h3 className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
                  Public APIs & Symbols
                </h3>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {selectedModule.publicApis.map((api) => (
                    <span
                      key={api}
                      className="rounded border border-slate-800 bg-[#0b0f16] px-1.5 py-0.5 font-mono text-[10px] text-cyan-300"
                    >
                      {api}
                    </span>
                  ))}
                </div>
              </div>

              {selectedModule.databaseTables.length > 0 && (
                <div>
                  <h3 className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
                    Database Tables
                  </h3>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {selectedModule.databaseTables.map((tbl) => (
                      <span
                        key={tbl}
                        className="rounded border border-amber-500/25 bg-amber-500/10 px-1.5 py-0.5 font-mono text-[10px] text-amber-200"
                      >
                        {tbl}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Tests */}
              {selectedModule.testSuites.length > 0 && (
                <div>
                  <h3 className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
                    Mapped Tests
                  </h3>
                  <ul className="mt-1 space-y-1">
                    {selectedModule.testSuites.map((t) => (
                      <li
                        key={t}
                        className="truncate font-mono text-[11px] text-emerald-300/90"
                      >
                        ✓ {t}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Recent Commits & ADRs */}
              {selectedCommits.length > 0 && (
                <div>
                  <h3 className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
                    Recent Commits
                  </h3>
                  <ul className="mt-1.5 space-y-1.5">
                    {selectedCommits.slice(0, 3).map((c) => (
                      <li key={c.sha}>
                        <Link
                          href={`/timeline?commit=${c.shortSha}`}
                          className="block rounded border border-slate-800 bg-[#0b0f16] p-2 hover:border-indigo-500/40"
                        >
                          <div className="flex items-center justify-between font-mono text-[10px] text-indigo-300">
                            <span className="inline-flex items-center gap-1">
                              <GitCommitHorizontal className="h-3 w-3" aria-hidden="true" />
                              {c.shortSha}
                            </span>
                            <span>{formatShortDate(c.date)}</span>
                          </div>
                          <div className="mt-0.5 line-clamp-1 text-[11px] text-slate-200">
                            {c.title}
                          </div>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {selectedDecisions.length > 0 && (
                <div>
                  <h3 className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
                    Linked ADRs
                  </h3>
                  <ul className="mt-1.5 space-y-1">
                    {selectedDecisions.map((d) => (
                      <li key={d.id}>
                        <Link
                          href={`/decisions?decision=${d.id}`}
                          className="flex items-center justify-between rounded border border-slate-800 bg-[#0b0f16] px-2 py-1.5 text-[11px] text-slate-200 hover:border-cyan-500/40"
                        >
                          <span className="inline-flex items-center gap-1.5 truncate">
                            <Scale className="h-3 w-3 text-cyan-400 shrink-0" aria-hidden="true" />
                            <span className="truncate">{d.code}: {d.title}</span>
                          </span>
                          <ArrowRight className="h-3 w-3 shrink-0 text-slate-500" aria-hidden="true" />
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Actions */}
              <div className="border-t border-slate-800 pt-3 flex flex-wrap gap-2">
                <Link
                  href={
                    matchingImpactTarget
                      ? `/impact?target=${encodeURIComponent(matchingImpactTarget.id)}`
                      : '/impact'
                  }
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-md bg-cyan-500/15 px-3 py-1.5 text-xs font-medium text-cyan-200 ring-1 ring-cyan-500/35 hover:bg-cyan-500/25"
                >
                  <Activity className="h-3.5 w-3.5" aria-hidden="true" />
                  Analyze impact
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    const nextTarget =
                      effectivePathTo !== selectedModule.id
                        ? effectivePathTo
                        : selectedRelations.outgoing.find((e) =>
                            visibleModuleSet.has(e.target)
                          )?.target ??
                          selectedRelations.incoming.find((e) =>
                            visibleModuleSet.has(e.source)
                          )?.source ??
                          visibleModules.find((m) => m.id !== selectedModule.id)?.id ??
                          effectivePathTo;
                    updateUrlParam({ circular: null, flow: null });
                    setPathFrom(selectedModule.id);
                    if (nextTarget) setPathTo(nextTarget);
                    setPathTracingEnabled(true);
                  }}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-[#111722] px-2.5 py-1.5 text-xs text-slate-300 hover:border-slate-600"
                >
                  <GitCompare className="h-3.5 w-3.5" aria-hidden="true" />
                  Trace from
                </button>
                <Link
                  href={`/ask?q=${encodeURIComponent(`Tell me about ${selectedModule.name}`)}`}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-md border border-slate-800 bg-[#0b0f16] px-2.5 py-1.5 text-xs text-slate-300 hover:border-cyan-500/40 hover:text-cyan-200"
                >
                  <MessageSquareCode className="h-3.5 w-3.5 text-cyan-400" aria-hidden="true" />
                  Ask Codebase about {selectedModule.name}
                </Link>
              </div>
            </div>
          ) : (
            <div className="flex h-full flex-col items-center justify-center text-center text-xs text-slate-400">
              <Layers className="h-8 w-8 text-slate-600" aria-hidden="true" />
              <p className="mt-2">Click any module node on the canvas to inspect its dependencies, owners, commits, and ADRs.</p>
            </div>
          )}
        </SurfaceCard>
      </div>

      {/* Active Mode Banner */}
      {(circularOnly || checkoutFlowActive) && (
        <div className="flex items-center justify-between gap-3 rounded-lg border border-slate-800 bg-[#101620] px-4 py-2.5 text-xs">
          <div className="flex items-center gap-2 text-slate-200">
            {circularOnly ? (
              <>
                <RefreshCw className="h-4 w-4 text-rose-400" aria-hidden="true" />
                <span>
                  <strong className="text-rose-300">Circular dependency mode:</strong>{' '}
                  {cycleAnalysis.cycles.length === 0 ? (
                    'No strongly connected dependency cycles match the active graph filters.'
                  ) : (
                    <>
                      Highlighting {cycleAnalysis.cycles.length} detected cycle
                      {cycleAnalysis.cycles.length === 1 ? '' : 's'}:{' '}
                      {cycleAnalysis.cycles.map((scc, idx) => (
                        <React.Fragment key={scc.join('->')}>
                          {idx > 0 ? '; ' : ''}
                          <code className="font-mono text-rose-200">
                            {scc.join(' ↔ ')}
                          </code>
                        </React.Fragment>
                      ))}
                      .
                    </>
                  )}
                </span>
              </>
            ) : (
              <>
                <Zap className="h-4 w-4 text-cyan-400" aria-hidden="true" />
                <span>
                  <strong className="text-cyan-300">Checkout request flow preset:</strong>{' '}
                  Tracing <code className="font-mono text-cyan-200">POST /api/v1/checkout</code> through Redis, auth, fraud scoring, orders, Postgres, and Stripe.
                </span>
              </>
            )}
          </div>
          <button
            type="button"
            onClick={() => {
              updateUrlParam({ circular: null, flow: null });
            }}
            className="inline-flex items-center gap-1 rounded border border-slate-700 px-2 py-1 text-[11px] text-slate-300 hover:text-white"
          >
            <X className="h-3 w-3" aria-hidden="true" />
            Reset highlight
          </button>
        </div>
      )}
    </div>
  );
}

export function ArchitectureExplorer() {
  return (
    <ReactFlowProvider>
      <ArchitectureExplorerInner />
    </ReactFlowProvider>
  );
}
