'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowRight,
  Box,
  Cpu,
  Database,
  FileCode2,
  GitCommitHorizontal,
  Info,
  Layers,
  Network,
  Server,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Zap,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useApp } from '@/components/providers/app-context';
import { codeDnaService } from '@/lib/services/codedna-service';
import { getModuleConnectionCount } from '@/lib/services/graph-utils';
import {
  CommitRecord,
  GraphEdge,
  ModuleRecord,
  RepositoryMeta,
  WatchlistItem,
} from '@/lib/types/codedna';
import {
  DemoBadge,
  EvidenceBadge,
  HealthBadge,
  SeverityBadge,
  SkeletonBlock,
  SurfaceCard,
} from '@/components/ui/primitives';
import { cn, formatShortDate } from '@/lib/utils';

interface OverviewPayload {
  repository: RepositoryMeta;
  modules: ModuleRecord[];
  edges: GraphEdge[];
  recentCommits: CommitRecord[];
  branchCommitCount: number;
  branchMilestoneCount: number;
  watchlist: WatchlistItem[];
}

export function OverviewView() {
  const { branch } = useApp();
  const [data, setData] = useState<OverviewPayload | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [showConfidenceDetails, setShowConfidenceDetails] = useState(false);
  const mountedRef = useRef(false);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const retryLoad = useCallback(() => {
    setLoadError(null);
    codeDnaService
      .getRepositoryOverview(branch)
      .then((res) => {
        if (mountedRef.current) {
          setLoadError(null);
          setData(res);
        }
      })
      .catch(() => {
        if (mountedRef.current) {
          setLoadError('Failed to load repository overview snapshot.');
        }
      });
  }, [branch]);

  useEffect(() => {
    let active = true;
    codeDnaService
      .getRepositoryOverview(branch)
      .then((res) => {
        if (active && mountedRef.current) {
          setLoadError(null);
          setData(res);
        }
      })
      .catch(() => {
        if (active && mountedRef.current) {
          setLoadError('Failed to load repository overview snapshot.');
        }
      });
    return () => {
      active = false;
    };
  }, [branch]);

  const languageChartData = useMemo(() => {
    if (!data) return [];
    return data.repository.languages.map((entry) => ({
      ...entry,
      fill: entry.color,
    }));
  }, [data]);

  const topConnectedModules = useMemo(() => {
    if (!data) return [];
    return data.modules
      .map((m) => ({
        module: m,
        counts: getModuleConnectionCount(m.id, data.edges),
      }))
      .filter((item) => item.counts.total > 0)
      .sort((a, b) => b.counts.total - a.counts.total)
      .slice(0, 6);
  }, [data]);

  const maxConnections = topConnectedModules[0]?.counts.total ?? 1;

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
      <div className="space-y-6" aria-busy="true" aria-label="Loading overview">
        <SkeletonBlock className="h-32 w-full" />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <SkeletonBlock className="h-28" />
          <SkeletonBlock className="h-28" />
          <SkeletonBlock className="h-28" />
          <SkeletonBlock className="h-28" />
        </div>
        <div className="grid gap-4 lg:grid-cols-12">
          <SkeletonBlock className="h-72 lg:col-span-7" />
          <SkeletonBlock className="h-72 lg:col-span-5" />
        </div>
      </div>
    );
  }

  const { repository, recentCommits, watchlist } = data;
  const activeBranchMeta =
    repository.branches.find((b) => b.name === branch) ?? repository.branches[0];

  return (
    <div className="space-y-6">
      {/* Compact Hero */}
      <SurfaceCard className="relative overflow-hidden border-slate-800 bg-gradient-to-br from-[#101621] via-[#0e131b] to-[#0b0f16] p-5 lg:p-6">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div className="max-w-3xl space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <DemoBadge />
              <span className="rounded border border-slate-800 bg-slate-900/90 px-2 py-0.5 font-mono text-[11px] text-slate-300">
                {repository.slug}@{branch} · {activeBranchMeta.commitSha}
              </span>
            </div>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-50 sm:text-3xl">
              Architecture, remembered.
            </h1>
            <p className="text-sm leading-relaxed text-slate-300">
              {repository.stats.healthScore}/100 health across{' '}
              <span className="font-mono text-slate-100">{repository.stats.modules} modules</span>,{' '}
              <span className="font-mono text-slate-100">{repository.stats.apis} APIs</span>, and{' '}
              <span className="font-mono text-slate-100">{repository.stats.databaseTables} database tables</span>.{' '}
              {activeBranchMeta.summary}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <Link
              href="/architecture"
              className="inline-flex items-center gap-2 rounded-md bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-cyan-400"
            >
              <Network className="h-4 w-4" aria-hidden="true" />
              Explore architecture
            </Link>
            <Link
              href="/impact"
              className="inline-flex items-center gap-2 rounded-md border border-slate-700 bg-[#141b26] px-3.5 py-2 text-xs font-medium text-slate-200 transition-colors hover:border-slate-600 hover:bg-slate-800"
            >
              Simulate change impact
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </SurfaceCard>

      {/* Four Key Insight Cards */}
      <section aria-label="Repository metrics">
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Link
            href="/architecture"
            className="group block rounded-lg border border-slate-800/90 bg-[#0f141c] p-4 transition-colors hover:border-cyan-500/40"
          >
            <div className="flex items-center justify-between">
              <span className="font-mono text-[11px] uppercase tracking-wider text-slate-400">
                Indexed Files
              </span>
              <FileCode2 className="h-4 w-4 text-cyan-400" aria-hidden="true" />
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="font-mono text-2xl font-semibold text-slate-50">
                {repository.stats.files}
              </span>
              <span className="text-xs text-slate-400">
                across {repository.stats.functions.toLocaleString()} functions
              </span>
            </div>
            <div className="mt-2 flex items-center gap-1 text-[11px] text-cyan-400 opacity-85 group-hover:opacity-100">
              <span>Inspect modules & files</span>
              <ArrowRight className="h-3 w-3" aria-hidden="true" />
            </div>
          </Link>

          <Link
            href="/architecture"
            className="group block rounded-lg border border-slate-800/90 bg-[#0f141c] p-4 transition-colors hover:border-cyan-500/40"
          >
            <div className="flex items-center justify-between">
              <span className="font-mono text-[11px] uppercase tracking-wider text-slate-400">
                Modules & Boundaries
              </span>
              <Box className="h-4 w-4 text-cyan-400" aria-hidden="true" />
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="font-mono text-2xl font-semibold text-slate-50">
                {repository.stats.modules}
              </span>
              <span className="text-xs text-slate-400">
                {repository.stats.apis} APIs · {repository.stats.databaseTables} DB tables
              </span>
            </div>
            <div className="mt-2 flex items-center gap-1 text-[11px] text-cyan-400 opacity-85 group-hover:opacity-100">
              <span>Open dependency graph</span>
              <ArrowRight className="h-3 w-3" aria-hidden="true" />
            </div>
          </Link>

          <Link
            href="/timeline"
            className="group block rounded-lg border border-slate-800/90 bg-[#0f141c] p-4 transition-colors hover:border-indigo-500/40"
          >
            <div className="flex items-center justify-between">
              <span className="font-mono text-[11px] uppercase tracking-wider text-slate-400">
                Commits Analyzed
              </span>
              <GitCommitHorizontal className="h-4 w-4 text-indigo-400" aria-hidden="true" />
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="font-mono text-2xl font-semibold text-slate-50">
                {repository.stats.commitsAnalyzed}
              </span>
              <span className="text-xs text-slate-400">
                {data.branchMilestoneCount} auth milestone
                {data.branchMilestoneCount === 1 ? '' : 's'} in branch
              </span>
            </div>
            <div className="mt-2 flex items-center gap-1 text-[11px] text-indigo-300 opacity-85 group-hover:opacity-100">
              <span>View temporal timeline</span>
              <ArrowRight className="h-3 w-3" aria-hidden="true" />
            </div>
          </Link>

          <SurfaceCard className="p-4">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[11px] uppercase tracking-wider text-slate-400">
                Arch Confidence
              </span>
              <button
                type="button"
                onClick={() => setShowConfidenceDetails((prev) => !prev)}
                aria-expanded={showConfidenceDetails}
                aria-label="Toggle confidence score breakdown"
                className="inline-flex items-center gap-1 rounded border border-slate-700/80 bg-slate-900 px-1.5 py-0.5 text-[10px] text-slate-300 hover:border-cyan-500/40 hover:text-cyan-300"
              >
                <Info className="h-3 w-3" aria-hidden="true" />
                Why {repository.stats.confidenceScore}%?
              </button>
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="font-mono text-2xl font-semibold text-emerald-300">
                {repository.stats.confidenceScore}%
              </span>
              <span className="text-xs text-slate-400">deterministic score</span>
            </div>
            <p className="mt-2 text-[11px] text-slate-400">
              Weighted from AST imports, Git history, ADRs, and test links.
            </p>
          </SurfaceCard>
        </div>

        {showConfidenceDetails && (
          <SurfaceCard elevated className="mt-3 p-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-2">
              <h2 className="text-xs font-semibold text-slate-100">
                Architecture Confidence Calculation ({repository.stats.confidenceScore}%)
              </h2>
              <button
                type="button"
                onClick={() => setShowConfidenceDetails(false)}
                className="text-xs text-slate-400 hover:text-slate-200"
              >
                Close
              </button>
            </div>
            <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {repository.stats.confidenceBreakdown.map((item) => (
                <div
                  key={item.label}
                  className="rounded border border-slate-800 bg-[#0b0f16] p-3"
                >
                  <div className="flex items-center justify-between text-xs font-medium text-slate-200">
                    <span>{item.label}</span>
                    <span className="font-mono text-cyan-300">{item.weight}</span>
                  </div>
                  <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
                    {item.detail}
                  </p>
                </div>
              ))}
            </div>
          </SurfaceCard>
        )}
      </section>

      {/* Health Score + Language Distribution */}
      <div className="grid gap-4 lg:grid-cols-12">
        {/* Architecture Health */}
        <SurfaceCard className="p-5 lg:col-span-7">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-800/80 pb-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-100">
                Architecture Health Score
              </h2>
              <p className="text-xs text-slate-400">
                Transparent 4-factor composite across coupling, cycles, tests, and decision records.
              </p>
            </div>
            <div className="flex items-baseline gap-1.5 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5">
              <ShieldCheck className="h-4 w-4 text-emerald-400 self-center" aria-hidden="true" />
              <span className="font-mono text-xl font-semibold text-emerald-300">
                {repository.stats.healthScore}
              </span>
              <span className="font-mono text-xs text-slate-400">/ 100</span>
            </div>
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {repository.healthFactors.map((factor) => {
              const pct = Math.round((factor.score / factor.maxScore) * 100);
              return (
                <Link
                  key={factor.id}
                  href={factor.targetHref}
                  className="group rounded-md border border-slate-800/90 bg-[#0b0f16] p-3.5 transition-colors hover:border-slate-700"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-slate-200 group-hover:text-cyan-300">
                      {factor.label}
                    </span>
                    <HealthBadge status={factor.status} />
                  </div>
                  <div className="mt-2 flex items-center gap-2">
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-800">
                      <div
                        className={cn(
                          'h-full rounded-full',
                          factor.status === 'healthy'
                            ? 'bg-emerald-400'
                            : factor.status === 'attention'
                              ? 'bg-amber-400'
                              : 'bg-rose-400'
                        )}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <span className="font-mono text-[11px] text-slate-300">
                      {factor.score}/{factor.maxScore}
                    </span>
                  </div>
                  <p className="mt-2 text-[11px] leading-relaxed text-slate-400">
                    {factor.summary}
                  </p>
                </Link>
              );
            })}
          </div>
        </SurfaceCard>

        {/* Language Distribution */}
        <SurfaceCard className="p-5 lg:col-span-5">
          <div className="flex items-start justify-between gap-2 border-b border-slate-800/80 pb-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-100">
                Language Distribution
              </h2>
              <p className="text-xs text-slate-400">
                {repository.stats.files} indexed files across core TypeScript services, Python ML/analytics, and SQL DDL.
              </p>
            </div>
            <Layers className="h-4 w-4 text-slate-400 shrink-0" aria-hidden="true" />
          </div>

          <div className="mt-4 h-[160px] w-full" aria-hidden="true">
            <ResponsiveContainer
              width="100%"
              height={160}
              minWidth={0}
              minHeight={160}
              initialDimension={{ width: 420, height: 160 }}
            >
              <BarChart
                data={languageChartData}
                layout="vertical"
                margin={{ top: 4, right: 18, left: 10, bottom: 4 }}
              >
                <XAxis
                  type="number"
                  domain={[0, 100]}
                  tick={{ fill: '#94a3b8', fontSize: 11 }}
                  tickFormatter={(v) => `${v}%`}
                  axisLine={{ stroke: '#1e293b' }}
                  tickLine={false}
                />
                <YAxis
                  type="category"
                  dataKey="language"
                  width={78}
                  tick={{ fill: '#e2e8f0', fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: 'rgba(148, 163, 184, 0.08)' }}
                  contentStyle={{
                    backgroundColor: '#0c1118',
                    borderColor: 'rgba(148, 163, 184, 0.25)',
                    borderRadius: '8px',
                    fontSize: '12px',
                    color: '#f1f5f9',
                  }}
                  itemStyle={{ color: '#f1f5f9' }}
                  labelStyle={{ color: '#e2e8f0', fontWeight: 600 }}
                  formatter={(value, _name, props) => {
                    const files = (props?.payload as { files?: number } | undefined)?.files ?? 0;
                    return [`${value ?? 0}% (${files} files)`, 'Share'];
                  }}
                />
                <Bar dataKey="percentage" radius={[0, 4, 4, 0]} barSize={20} />
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="mt-3 grid grid-cols-3 gap-2 border-t border-slate-800/80 pt-3">
            {repository.languages.map((lang) => (
              <Link
                key={lang.language}
                href={`/architecture?language=${encodeURIComponent(lang.language)}`}
                className="rounded border border-slate-800 bg-[#0b0f16] p-2 hover:border-slate-700"
              >
                <div className="flex items-center gap-1.5 text-xs font-medium text-slate-200">
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: lang.color }}
                    aria-hidden="true"
                  />
                  {lang.language}
                </div>
                <div className="mt-1 font-mono text-xs text-slate-400">
                  {lang.percentage}% · {lang.files} files
                </div>
              </Link>
            ))}
          </div>
        </SurfaceCard>
      </div>

      {/* Compact Code-Native Checkout Request Flow Visual */}
      <SurfaceCard className="p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 pb-3.5">
          <div>
            <h2 className="text-sm font-semibold text-slate-100">
              Runtime Request Flow · Checkout Path
            </h2>
            <p className="text-xs text-slate-400">
              Click any node to inspect its dependencies in Architecture Explorer.
            </p>
          </div>
          <Link
            href="/architecture?flow=checkout"
            className="inline-flex items-center gap-1.5 rounded border border-cyan-500/30 bg-cyan-500/10 px-2.5 py-1 font-mono text-[11px] font-medium text-cyan-300 hover:bg-cyan-500/20"
          >
            <Zap className="h-3 w-3" aria-hidden="true" />
            Trace flow in graph
          </Link>
        </div>

        <div className="mt-4 flex flex-col items-stretch gap-2.5 overflow-x-auto pb-1 lg:flex-row lg:items-center">
          {[
            {
              label: 'apps/api',
              sub: 'POST /api/v1/checkout',
              role: 'Gateway + JWT verify',
              icon: Server,
              accent: 'border-cyan-500/35 bg-cyan-500/10 text-cyan-300',
              href: '/architecture?flow=checkout&module=apps%2Fapi',
            },
            {
              label: 'modules/checkout',
              sub: 'CheckoutOrchestrator',
              role: 'Cart lock + Python fraud',
              icon: Cpu,
              accent: 'border-cyan-500/35 bg-cyan-500/10 text-cyan-300',
              href: '/architecture?flow=checkout&module=modules%2Fcheckout',
            },
            {
              label: 'infrastructure/cache',
              sub: 'RedisCacheClient',
              role: '15m session TTL (ADR-001)',
              icon: Sparkles,
              accent: 'border-indigo-500/35 bg-indigo-500/10 text-indigo-300',
              href: '/architecture?flow=checkout&module=infrastructure%2Fcache',
            },
            {
              label: 'modules/orders + DB',
              sub: 'PostgresPool.transaction',
              role: 'orders + inventory_levels',
              icon: Database,
              accent: 'border-slate-700 bg-slate-800/70 text-slate-200',
              href: '/architecture?flow=checkout&module=modules%2Forders',
            },
            {
              label: 'modules/payments',
              sub: 'StripeGatewayAdapter',
              role: 'Idempotent capture',
              icon: ShieldAlert,
              accent: 'border-amber-500/35 bg-amber-500/10 text-amber-300',
              href: '/architecture?flow=checkout&module=modules%2Fpayments',
            },
          ].map((stage, idx, arr) => {
            const Icon = stage.icon;
            return (
              <React.Fragment key={stage.label}>
                <Link
                  href={stage.href}
                  className="flex min-w-[180px] flex-1 items-start gap-2.5 rounded-lg border border-slate-800 bg-[#0b0f16] p-3 transition-colors hover:border-cyan-500/45"
                >
                  <span
                    className={cn(
                      'mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded border',
                      stage.accent
                    )}
                  >
                    <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <div className="truncate font-mono text-xs font-semibold text-slate-100">
                      {stage.label}
                    </div>
                    <div className="truncate font-mono text-[11px] text-cyan-300">
                      {stage.sub}
                    </div>
                    <div className="truncate text-[11px] text-slate-400">
                      {stage.role}
                    </div>
                  </div>
                </Link>
                {idx < arr.length - 1 && (
                  <div className="flex items-center justify-center text-cyan-500/70">
                    <ArrowRight
                      className="h-4 w-4 rotate-90 lg:rotate-0"
                      aria-hidden="true"
                    />
                  </div>
                )}
              </React.Fragment>
            );
          })}
        </div>
      </SurfaceCard>

      {/* Bottom 3-Column Section: Most Connected Modules, Recent Changes, Watchlist */}
      <div className="grid gap-4 lg:grid-cols-12">
        {/* Most Connected Modules */}
        <SurfaceCard className="p-5 lg:col-span-4">
          <div className="flex items-center justify-between border-b border-slate-800/80 pb-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-100">
                Most Connected Modules
              </h2>
              <p className="text-xs text-slate-400">By incoming + outgoing edges</p>
            </div>
            <Link
              href="/architecture"
              className="text-xs font-medium text-cyan-400 hover:underline"
            >
              Graph
            </Link>
          </div>

          <ul className="mt-3 space-y-2.5">
            {topConnectedModules.map(({ module, counts }) => {
              const widthPct = Math.round((counts.total / maxConnections) * 100);
              return (
                <li key={module.id}>
                  <Link
                    href={`/architecture?module=${encodeURIComponent(module.id)}`}
                    className="block rounded-md border border-slate-800/80 bg-[#0b0f16] p-2.5 transition-colors hover:border-cyan-500/40"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate font-mono text-xs font-medium text-slate-100">
                        {module.name}
                      </span>
                      <span className="font-mono text-[11px] text-cyan-300">
                        {counts.total} edges
                      </span>
                    </div>
                    <div className="mt-1.5 flex items-center gap-2">
                      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-800">
                        <div
                          className="h-full rounded-full bg-cyan-400"
                          style={{ width: `${widthPct}%` }}
                        />
                      </div>
                      <span className="font-mono text-[10px] text-slate-400">
                        {counts.incoming} in · {counts.outgoing} out
                      </span>
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        </SurfaceCard>

        {/* Recent Architecture Changes */}
        <SurfaceCard className="p-5 lg:col-span-4">
          <div className="flex items-center justify-between border-b border-slate-800/80 pb-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-100">
                Recent Architecture Changes
              </h2>
              <p className="text-xs text-slate-400">Seeded Git commits & milestones</p>
            </div>
            <Link
              href="/timeline"
              className="text-xs font-medium text-indigo-300 hover:underline"
            >
              Timeline
            </Link>
          </div>

          <ul className="mt-3 space-y-2.5">
            {recentCommits.map((commit) => (
              <li key={commit.sha}>
                <Link
                  href={`/timeline?commit=${commit.shortSha}`}
                  className="block rounded-md border border-slate-800/80 bg-[#0b0f16] p-2.5 transition-colors hover:border-indigo-500/45"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] text-indigo-300">
                      {commit.shortSha}
                      {commit.tag ? ` · ${commit.tag}` : ''}
                    </span>
                    <span className="font-mono text-[10px] text-slate-400">
                      {formatShortDate(commit.date)}
                    </span>
                  </div>
                  <p className="mt-1 line-clamp-1 text-xs font-medium text-slate-100">
                    {commit.title}
                  </p>
                  <div className="mt-1 flex items-center justify-between text-[11px] text-slate-400">
                    <span>{commit.author}</span>
                    <span className="font-mono text-[10px]">
                      {commit.affectedModules.slice(0, 2).join(', ')}
                    </span>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </SurfaceCard>

        {/* Watchlist */}
        <SurfaceCard className="p-5 lg:col-span-4">
          <div className="flex items-center justify-between border-b border-slate-800/80 pb-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-100">
                Architecture Watchlist
              </h2>
              <p className="text-xs text-slate-400">Cycles, churn, ownership & ADR gaps</p>
            </div>
            <AlertTriangle className="h-4 w-4 text-amber-400" aria-hidden="true" />
          </div>

          <ul className="mt-3 space-y-2.5">
            {watchlist.map((item) => (
              <li key={item.id}>
                <Link
                  href={item.href}
                  className="block rounded-md border border-slate-800/80 bg-[#0b0f16] p-2.5 transition-colors hover:border-amber-500/40"
                >
                  <div className="flex items-center justify-between gap-2">
                    <SeverityBadge severity={item.severity} />
                    <span className="font-mono text-[10px] text-slate-400">
                      {item.metric}
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs font-medium text-slate-100">
                    {item.title}
                  </p>
                  <p className="mt-1 line-clamp-2 text-[11px] text-slate-400">
                    {item.summary}
                  </p>
                  <div className="mt-2">
                    <EvidenceBadge type={item.evidenceType} compact />
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </SurfaceCard>
      </div>
    </div>
  );
}
