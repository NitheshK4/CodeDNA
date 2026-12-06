'use client';

import React, { useEffect, useRef } from 'react';
import { Database, RotateCcw, Server, ShieldCheck, X } from 'lucide-react';
import { useApp } from '@/components/providers/app-context';
import { CopyButton } from '@/components/ui/copy-button';
import { DEMO_REPOSITORY } from '@/lib/data/repository';

export function SettingsDialog() {
  const {
    settingsOpen,
    setSettingsOpen,
    showDemoBanners,
    setShowDemoBanners,
    pushToast,
  } = useApp();
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (settingsOpen) {
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [settingsOpen]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    let pressedOutside = false;
    const isOutside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return (
        e.clientX < r.left ||
        e.clientX > r.right ||
        e.clientY < r.top ||
        e.clientY > r.bottom
      );
    };
    const onDown = (e: PointerEvent) => {
      pressedOutside = isOutside(e);
    };
    const onUp = (e: PointerEvent) => {
      if (pressedOutside && isOutside(e)) setSettingsOpen(false);
    };
    const onClose = () => setSettingsOpen(false);

    dialog.addEventListener('pointerdown', onDown);
    dialog.addEventListener('pointerup', onUp);
    dialog.addEventListener('close', onClose);
    return () => {
      dialog.removeEventListener('pointerdown', onDown);
      dialog.removeEventListener('pointerup', onUp);
      dialog.removeEventListener('close', onClose);
    };
  }, [setSettingsOpen]);

  const handleResetDemoState = () => {
    try {
      window.localStorage.removeItem('codedna:onboarding-completed');
      window.localStorage.removeItem('codedna:recent-queries');
      window.localStorage.setItem('codedna:show-demo-banners', 'true');
      setShowDemoBanners(true);
    } catch {
      // ignore
    }
    pushToast({
      title: 'Local demo preferences reset',
      description: 'Cleared saved onboarding progress and query history.',
      variant: 'info',
    });
    setSettingsOpen(false);
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="settings-dialog-title"
      {...({ closedby: 'any' } as Record<string, string>)}
      className="m-auto w-[min(560px,calc(100vw-2rem))] rounded-xl border border-slate-700/80 bg-[#0f141c] p-0 text-slate-100 shadow-2xl"
    >
      <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
        <div>
          <h1 id="settings-dialog-title" className="text-base font-semibold text-slate-100">
            Workspace & Demo Configuration
          </h1>
          <p className="text-xs text-slate-400">
            Active dataset: {DEMO_REPOSITORY.slug} (Demo repository)
          </p>
        </div>
        <button
          type="button"
          onClick={() => setSettingsOpen(false)}
          aria-label="Close settings"
          className="inline-flex min-h-6 min-w-6 items-center justify-center rounded p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <div className="space-y-5 p-5 text-sm">
        <div className="rounded-lg border border-cyan-500/25 bg-cyan-950/20 p-3.5">
          <div className="flex items-start gap-2.5">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-cyan-400" aria-hidden="true" />
            <div className="space-y-1 text-xs text-slate-300">
              <p className="font-medium text-cyan-200">Deterministic Local Demo Mode</p>
              <p className="text-slate-400">
                All graph views, timeline diffs, Ask Codebase answers, and impact traversals run against seeded TypeScript fixtures. No external GitHub token, LLM API, Neo4j, or Qdrant instance is connected.
              </p>
            </div>
          </div>
        </div>

        <div className="space-y-2.5">
          <h2 className="font-mono text-xs font-semibold uppercase tracking-wider text-slate-400">
            Adapter Boundary (Future Backend)
          </h2>
          <div className="grid gap-2 sm:grid-cols-2">
            <div className="rounded border border-slate-800 bg-[#0b0f16] p-2.5 text-xs">
              <div className="flex items-center justify-between gap-2 font-mono text-slate-200">
                <span className="flex items-center gap-1.5">
                  <Server className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                  GET /api/health
                </span>
                <CopyButton
                  value="/api/health"
                  ariaLabel="Copy health endpoint path"
                />
              </div>
              <p className="mt-1 text-slate-500">Status: Live Next.js demo route</p>
            </div>
            <div className="rounded border border-slate-800 bg-[#0b0f16] p-2.5 text-xs">
              <div className="flex items-center justify-between gap-2 font-mono text-slate-200">
                <span className="flex items-center gap-1.5">
                  <Database className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                  GET /api/graph · POST /api/ask
                </span>
                <CopyButton
                  value="/api/graph"
                  ariaLabel="Copy graph endpoint path"
                />
              </div>
              <p className="mt-1 text-slate-500">Status: Live Next.js demo routes</p>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between rounded-lg border border-slate-800 bg-[#0b0f16] p-3.5">
          <div>
            <label htmlFor="toggle-demo-banner" className="text-sm font-medium text-slate-200">
              Show Demo Repository Notice
            </label>
            <p className="text-xs text-slate-400">
              Keep the dataset provenance bar visible in the workspace header.
            </p>
          </div>
          <input
            id="toggle-demo-banner"
            type="checkbox"
            checked={showDemoBanners}
            onChange={(e) => setShowDemoBanners(e.target.checked)}
            className="h-4 w-4 rounded border-slate-600 bg-slate-900 accent-cyan-400"
          />
        </div>
      </div>

      <div className="flex items-center justify-between border-t border-slate-800 bg-[#0b0f16] px-5 py-3">
        <button
          type="button"
          onClick={handleResetDemoState}
          className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-300 hover:border-slate-600 hover:text-slate-100"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          Reset local demo progress
        </button>
        <button
          type="button"
          onClick={() => setSettingsOpen(false)}
          className="rounded-md bg-cyan-500 px-3.5 py-1.5 text-xs font-semibold text-slate-950 hover:bg-cyan-400"
        >
          Done
        </button>
      </div>
    </dialog>
  );
}
