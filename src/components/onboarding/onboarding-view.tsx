'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  CheckCircle2,
  Circle,
  Clock,
  Compass,
  GraduationCap,
  Layers,
  Rocket,
  RotateCcw,
} from 'lucide-react';
import { useApp } from '@/components/providers/app-context';
import { codeDnaService } from '@/lib/services/codedna-service';
import { ModuleRecord, OnboardingStep } from '@/lib/types/codedna';
import { HealthBadge, SkeletonBlock, SurfaceCard } from '@/components/ui/primitives';
import { cn } from '@/lib/utils';

const ONBOARDING_STORAGE_KEY = 'codedna:onboarding-completed';

export function OnboardingView() {
  const { pushToast } = useApp();
  const [steps, setSteps] = useState<OnboardingStep[]>([]);
  const [modules, setModules] = useState<ModuleRecord[]>([]);
  const [completedIds, setCompletedIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    codeDnaService.getOnboardingData().then((res) => {
      if (!active) return;
      try {
        const saved = window.localStorage.getItem(ONBOARDING_STORAGE_KEY);
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed)) setCompletedIds(parsed);
        }
      } catch {
        // ignore
      }
      setSteps(res.steps);
      setModules(res.modules);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  const toggleStep = (stepId: string, title: string) => {
    setCompletedIds((prev) => {
      const isRemoving = prev.includes(stepId);
      const next = isRemoving
        ? prev.filter((id) => id !== stepId)
        : [...prev, stepId];
      try {
        window.localStorage.setItem(ONBOARDING_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      if (!isRemoving) {
        pushToast({
          title: `Completed: ${title}`,
          description: `${next.length} of ${steps.length} onboarding steps complete.`,
          variant: 'success',
        });
      }
      return next;
    });
  };

  const resetProgress = () => {
    setCompletedIds([]);
    try {
      window.localStorage.removeItem(ONBOARDING_STORAGE_KEY);
    } catch {
      // ignore
    }
    pushToast({
      title: 'Onboarding progress reset',
      variant: 'info',
    });
  };

  const totalMinutes = useMemo(
    () => steps.reduce((acc, s) => acc + s.estimatedMinutes, 0),
    [steps]
  );

  const remainingMinutes = useMemo(
    () =>
      steps
        .filter((s) => !completedIds.includes(s.id))
        .reduce((acc, s) => acc + s.estimatedMinutes, 0),
    [completedIds, steps]
  );

  const progressPct =
    steps.length > 0 ? Math.round((completedIds.length / steps.length) * 100) : 0;
  const allCompleted = steps.length > 0 && completedIds.length === steps.length;

  const groupedModules = useMemo(() => {
    const groups: Record<string, ModuleRecord[]> = {
      api: [],
      domain: [],
      infrastructure: [],
      analytics: [],
      packages: [],
      tests: [],
    };
    for (const m of modules) {
      groups[m.layer]?.push(m);
    }
    return groups;
  }, [modules]);

  if (loading) {
    return (
      <div className="space-y-4" aria-busy="true" aria-label="Loading developer onboarding">
        <SkeletonBlock className="h-32 w-full" />
        <SkeletonBlock className="h-44 w-full" />
        <SkeletonBlock className="h-44 w-full" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header & Progress */}
      <SurfaceCard className="p-5">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <GraduationCap className="h-5 w-5 text-cyan-400" aria-hidden="true" />
              <h1 className="text-xl font-semibold tracking-tight text-slate-50">
                Developer Onboarding · acme/commerce-api
              </h1>
            </div>
            <p className="text-xs text-slate-400">
              A 5-step curated walkthrough of system boundaries, checkout flow, auth evolution, known cycles, and safe change simulation (~{totalMinutes} min total).
            </p>
          </div>

          <div className="flex items-center gap-4">
            <div className="text-right">
              <div className="font-mono text-sm font-semibold text-cyan-300">
                {completedIds.length} / {steps.length} complete ({progressPct}%)
              </div>
              <div className="font-mono text-[11px] text-slate-400">
                {remainingMinutes === 0
                  ? 'All reading complete'
                  : `~${remainingMinutes} min remaining`}
              </div>
            </div>
            {completedIds.length > 0 && (
              <button
                type="button"
                onClick={resetProgress}
                className="inline-flex items-center gap-1 rounded border border-slate-700 bg-[#0b0f16] px-2.5 py-1.5 text-xs text-slate-300 hover:border-slate-600"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                Reset
              </button>
            )}
          </div>
        </div>

        <div className="mt-4 h-2 w-full overflow-hidden rounded-full bg-slate-800">
          <div
            className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-indigo-400 transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </SurfaceCard>

      {/* Celebratory / Ready Callout */}
      <SurfaceCard
        className={cn(
          'p-5 transition-colors',
          allCompleted
            ? 'border-emerald-500/45 bg-emerald-950/15'
            : 'border-slate-800 bg-[#0e131b]'
        )}
      >
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3">
            <span
              className={cn(
                'flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border',
                allCompleted
                  ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-300'
                  : 'border-cyan-500/35 bg-cyan-500/10 text-cyan-300'
              )}
            >
              <Rocket className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-sm font-semibold text-slate-100">
                {allCompleted
                  ? 'Ready for your first task!'
                  : 'Goal: Ready for your first task'}
              </h2>
              <p className="mt-0.5 text-xs text-slate-400">
                {allCompleted
                  ? 'You have completed all 5 acme/commerce-api architecture steps. Run an Impact Analysis check before opening your first PR.'
                  : 'Complete the 5 steps below to build a working mental model of acme/commerce-api before touching production code.'}
              </p>
            </div>
          </div>

          <Link
            href="/impact?target=validateUser&change=change_signature"
            className="inline-flex shrink-0 items-center gap-1.5 rounded-md bg-cyan-500 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400"
          >
            Simulate a change
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>
      </SurfaceCard>

      {/* 5-Step Learning Path */}
      <div className="space-y-4">
        {steps.map((step) => {
          const done = completedIds.includes(step.id);
          return (
            <SurfaceCard
              key={step.id}
              className={cn(
                'p-5 transition-colors',
                done && 'border-emerald-500/30 bg-[#0d1516]'
              )}
            >
              <div className="flex flex-col justify-between gap-4 lg:flex-row">
                <div className="space-y-3 flex-1">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span
                      className={cn(
                        'rounded border px-2 py-0.5 font-mono text-[11px] font-semibold',
                        done
                          ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                          : 'border-cyan-500/35 bg-cyan-500/10 text-cyan-300'
                      )}
                    >
                      Step {step.stepNumber}
                    </span>
                    <span className="inline-flex items-center gap-1 font-mono text-[11px] text-slate-400">
                      <Clock className="h-3 w-3" aria-hidden="true" />
                      {step.estimatedMinutes} min
                    </span>
                  </div>

                  <h2 className="text-base font-semibold text-slate-50">
                    {step.title}
                  </h2>
                  <p className="text-xs leading-relaxed text-slate-300">
                    {step.summary}
                  </p>

                  <ul className="space-y-1 text-xs text-slate-300 list-disc list-inside">
                    {step.objectives.map((obj, idx) => (
                      <li key={idx}>{obj}</li>
                    ))}
                  </ul>

                  <div className="rounded-md border border-slate-800 bg-[#0b0f16] px-3 py-2 text-xs text-slate-300">
                    <strong className="text-cyan-300">Key takeaway:</strong>{' '}
                    {step.keyTakeaway}
                  </div>
                </div>

                {/* Curated Artifact Links & Completion Button */}
                <div className="flex w-full flex-col justify-between gap-3 lg:w-80 shrink-0">
                  <div className="space-y-2">
                    <span className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
                      Linked Artifacts
                    </span>
                    {step.artifacts.map((art) => (
                      <Link
                        key={art.label}
                        href={art.href}
                        className="flex items-center justify-between gap-2 rounded-md border border-slate-800 bg-[#0b0f16] p-2.5 transition-colors hover:border-cyan-500/40"
                      >
                        <div className="min-w-0">
                          <div className="truncate text-xs font-medium text-cyan-200">
                            {art.label}
                          </div>
                          <div className="truncate text-[11px] text-slate-400">
                            {art.detail}
                          </div>
                        </div>
                        <Compass className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                      </Link>
                    ))}
                  </div>

                  <button
                    type="button"
                    aria-pressed={done}
                    onClick={() => toggleStep(step.id, step.title)}
                    className={cn(
                      'inline-flex w-full items-center justify-center gap-2 rounded-md border px-3 py-2 text-xs font-semibold transition-colors',
                      done
                        ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25'
                        : 'border-slate-700 bg-[#141b26] text-slate-100 hover:border-cyan-500/50'
                    )}
                  >
                    {done ? (
                      <>
                        <CheckCircle2 className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                        Completed
                      </>
                    ) : (
                      <>
                        <Circle className="h-4 w-4 text-slate-400" aria-hidden="true" />
                        Mark step complete
                      </>
                    )}
                  </button>
                </div>
              </div>
            </SurfaceCard>
          );
        })}
      </div>

      {/* Current Module Map */}
      <SurfaceCard className="p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 pb-3">
          <div className="flex items-center gap-2">
            <Layers className="h-4 w-4 text-cyan-400" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-slate-100">
              Current Module Map ({modules.length} modules)
            </h2>
          </div>
          <Link
            href="/architecture"
            className="text-xs font-medium text-cyan-400 hover:underline"
          >
            Open interactive graph →
          </Link>
        </div>

        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
          {Object.entries(groupedModules).map(([layer, items]) => (
            <div
              key={layer}
              className="rounded-lg border border-slate-800 bg-[#0b0f16] p-3.5 space-y-2"
            >
              <div className="flex items-center justify-between">
                <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-cyan-300">
                  {layer} ({items.length})
                </span>
              </div>
              <ul className="space-y-1.5">
                {items.map((m) => (
                  <li key={m.id}>
                    <Link
                      href={`/architecture?module=${encodeURIComponent(m.id)}`}
                      className="flex items-center justify-between gap-2 rounded border border-slate-800/70 bg-[#10151f] px-2 py-1 text-[11px] hover:border-cyan-500/40"
                    >
                      <span className="truncate font-mono text-slate-200">
                        {m.name}
                      </span>
                      <HealthBadge status={m.health} />
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </SurfaceCard>
    </div>
  );
}
