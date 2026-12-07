'use client';

import React, { memo } from 'react';
import { Handle, Node, NodeProps, Position } from '@xyflow/react';
import {
  AlertTriangle,
  Box,
  Cpu,
  Database,
  FlaskConical,
  Layers,
  Server,
  ShieldAlert,
} from 'lucide-react';
import { ModuleRecord } from '@/lib/types/codedna';
import { cn } from '@/lib/utils';

export type ModuleNodeData = {
  module: ModuleRecord;
  selected: boolean;
  dimmed: boolean;
  highlighted: boolean;
  inCycle: boolean;
  inFlow: boolean;
};

export type ModuleFlowNode = Node<ModuleNodeData, 'moduleNode'>;

const LAYER_ICON: Record<ModuleRecord['layer'], React.ComponentType<{ className?: string }>> = {
  api: Server,
  domain: Cpu,
  infrastructure: Database,
  packages: Layers,
  analytics: Box,
  tests: FlaskConical,
};

function ModuleNodeComponent({ data }: NodeProps<ModuleFlowNode>) {
  const { module, selected, dimmed, highlighted, inCycle, inFlow } = data;
  const Icon = LAYER_ICON[module.layer] ?? Box;

  const langBadgeClass =
    module.language === 'TypeScript'
      ? 'border-cyan-500/35 bg-cyan-500/10 text-cyan-300'
      : module.language === 'Python'
        ? 'border-indigo-500/35 bg-indigo-500/10 text-indigo-300'
        : 'border-amber-500/35 bg-amber-500/10 text-amber-300';

  return (
    <div
      className={cn(
        'min-w-[205px] max-w-[225px] rounded-lg border bg-[#11161f] px-3 py-2.5 shadow-lg transition-all motion-reduce:transition-none',
        dimmed && 'opacity-30',
        selected && inCycle
          ? 'border-rose-400 ring-2 ring-cyan-400/50'
          : selected
            ? 'border-cyan-400 ring-2 ring-cyan-400/35'
            : inCycle
              ? 'border-rose-500/75 ring-1 ring-rose-500/30'
              : inFlow || highlighted
                ? 'border-cyan-500/65 ring-1 ring-cyan-500/25'
                : 'border-slate-700/80 hover:border-slate-500'
      )}
      title={`${module.name} — ${module.description}`}
    >
      <Handle
        type="target"
        position={Position.Left}
        isConnectable={false}
        className="!h-2 !w-2 !border-slate-900 !bg-cyan-400"
      />
      <Handle
        type="source"
        position={Position.Right}
        isConnectable={false}
        className="!h-2 !w-2 !border-slate-900 !bg-indigo-400"
      />

      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded border border-slate-700/80 bg-[#0a0e15] text-cyan-300">
            <Icon className="h-3.5 w-3.5" aria-hidden="true" />
          </span>
          <span className="truncate font-mono text-xs font-semibold text-slate-100">
            {module.name}
          </span>
        </div>

        {module.health === 'at_risk' ? (
          <ShieldAlert
            className="h-3.5 w-3.5 shrink-0 text-rose-400"
            role="img"
            aria-label="At risk module"
          />
        ) : module.health === 'attention' ? (
          <AlertTriangle
            className="h-3.5 w-3.5 shrink-0 text-amber-400"
            role="img"
            aria-label="Module needs attention"
          />
        ) : null}
      </div>

      <div className="mt-2 flex items-center justify-between gap-2">
        <span
          className={cn(
            'rounded border px-1.5 py-0.5 font-mono text-[10px] font-medium',
            langBadgeClass
          )}
        >
          {module.language}
        </span>
        <span className="font-mono text-[10px] text-slate-400">
          {module.fileCount}f · {module.functionCount}fn
        </span>
      </div>

      {!module.owner && (
        <div className="mt-1.5 rounded bg-rose-500/10 px-1.5 py-0.5 font-mono text-[10px] text-rose-300">
          Unowned module
        </div>
      )}
    </div>
  );
}

export const ModuleNode = memo(ModuleNodeComponent);
