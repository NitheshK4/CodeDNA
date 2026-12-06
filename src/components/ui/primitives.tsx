import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FileCheck2,
  HelpCircle,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import { EvidenceType, HealthStatus, RiskSeverity } from '@/lib/types/codedna';
import { cn } from '@/lib/utils';

export function SurfaceCard({
  children,
  className,
  elevated = false,
}: {
  children: React.ReactNode;
  className?: string;
  elevated?: boolean;
}) {
  return (
    <div
      className={cn(
        'rounded-lg border border-slate-800/90',
        elevated ? 'bg-[#141a24]' : 'bg-[#0f141c]',
        className
      )}
    >
      {children}
    </div>
  );
}

export function EvidenceBadge({
  type,
  compact = false,
}: {
  type: EvidenceType;
  compact?: boolean;
}) {
  if (type === 'documented') {
    return (
      <span
        className="inline-flex items-center gap-1.5 rounded border border-cyan-500/30 bg-cyan-500/10 px-2 py-0.5 text-[11px] font-medium text-cyan-300"
        title="Backed directly by a commit message, ADR, or explicit source code/test artifact."
      >
        <FileCheck2 className="h-3 w-3 shrink-0" aria-hidden="true" />
        {compact ? 'Documented' : 'Documented evidence'}
      </span>
    );
  }
  if (type === 'inferred') {
    return (
      <span
        className="inline-flex items-center gap-1.5 rounded border border-indigo-500/30 bg-indigo-500/10 px-2 py-0.5 text-[11px] font-medium text-indigo-300"
        title="Derived from static AST imports, call graph edges, or commit churn patterns."
      >
        <Sparkles className="h-3 w-3 shrink-0" aria-hidden="true" />
        {compact ? 'Inferred' : 'Inferred from code/history'}
      </span>
    );
  }
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[11px] font-medium text-amber-300"
      title="No explicit documentation or record exists in the seeded repository history."
    >
      <HelpCircle className="h-3 w-3 shrink-0" aria-hidden="true" />
      {compact ? 'Not found' : 'Not found in repository history'}
    </span>
  );
}

export function HealthBadge({ status }: { status: HealthStatus }) {
  if (status === 'healthy') {
    return (
      <span className="inline-flex items-center gap-1 rounded border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 text-[11px] font-medium text-emerald-300">
        <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
        Healthy
      </span>
    );
  }
  if (status === 'attention') {
    return (
      <span className="inline-flex items-center gap-1 rounded border border-amber-500/30 bg-amber-500/10 px-1.5 py-0.5 text-[11px] font-medium text-amber-300">
        <AlertTriangle className="h-3 w-3" aria-hidden="true" />
        Attention
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded border border-rose-500/30 bg-rose-500/10 px-1.5 py-0.5 text-[11px] font-medium text-rose-300">
      <ShieldAlert className="h-3 w-3" aria-hidden="true" />
      At risk
    </span>
  );
}

export function SeverityBadge({ severity }: { severity: RiskSeverity }) {
  const styles: Record<RiskSeverity, string> = {
    critical: 'border-rose-500/40 bg-rose-500/15 text-rose-300',
    high: 'border-amber-500/40 bg-amber-500/15 text-amber-300',
    medium: 'border-indigo-500/35 bg-indigo-500/10 text-indigo-300',
    low: 'border-slate-700 bg-slate-800/60 text-slate-300',
  };
  return (
    <span
      className={cn(
        'inline-flex items-center rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider',
        styles[severity]
      )}
    >
      {severity}
    </span>
  );
}

export function DemoBadge({ compact = false }: { compact?: boolean }) {
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded border border-cyan-500/25 bg-cyan-950/50 px-2 py-0.5 font-mono text-[11px] font-medium text-cyan-300"
      title="Seeded local demo snapshot — no external GitHub, LLM, Neo4j, or Qdrant connection active."
    >
      <span className="h-1.5 w-1.5 rounded-full bg-cyan-400" aria-hidden="true" />
      {compact ? 'Demo' : 'Demo repository'}
    </span>
  );
}

export function SkeletonBlock({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        'animate-pulse motion-reduce:animate-none rounded-md bg-slate-800/60',
        className
      )}
      aria-hidden="true"
    />
  );
}
