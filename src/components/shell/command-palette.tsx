'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Box,
  Compass,
  FileCode2,
  GitCommitHorizontal,
  Scale,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { useApp } from '@/components/providers/app-context';
import { codeDnaService, SearchHit } from '@/lib/services/codedna-service';
import { cn } from '@/lib/utils';

const KIND_ICON: Record<SearchHit['kind'], React.ComponentType<{ className?: string }>> = {
  page: Compass,
  module: Box,
  file: FileCode2,
  symbol: Sparkles,
  decision: Scale,
  commit: GitCommitHorizontal,
};

const KIND_LABEL: Record<SearchHit['kind'], string> = {
  page: 'Route',
  module: 'Module',
  file: 'File',
  symbol: 'Symbol',
  decision: 'ADR',
  commit: 'Commit',
};

export function CommandPalette() {
  const { commandPaletteOpen, setCommandPaletteOpen } = useApp();
  const router = useRouter();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);

  const index = useMemo(() => codeDnaService.getGlobalSearchIndex(), []);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      // Show pages first plus key seeded anchors
      return index.slice(0, 12);
    }
    return index
      .filter(
        (item) =>
          item.title.toLowerCase().includes(q) ||
          item.subtitle.toLowerCase().includes(q) ||
          item.keywords.toLowerCase().includes(q)
      )
      .slice(0, 14);
  }, [index, query]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (commandPaletteOpen) {
      if (!dialog.open) {
        dialog.showModal();
      }
      const raf = window.requestAnimationFrame(() => {
        setQuery('');
        setSelectedIndex(0);
        inputRef.current?.focus();
      });
      return () => window.cancelAnimationFrame(raf);
    } else if (dialog.open) {
      dialog.close();
    }
  }, [commandPaletteOpen]);

  // Fallback light-dismiss for browsers without <dialog closedby="any">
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
      if (pressedOutside && isOutside(e)) {
        setCommandPaletteOpen(false);
      }
    };
    const onClose = () => {
      setCommandPaletteOpen(false);
    };

    dialog.addEventListener('pointerdown', onDown);
    dialog.addEventListener('pointerup', onUp);
    dialog.addEventListener('close', onClose);
    return () => {
      dialog.removeEventListener('pointerdown', onDown);
      dialog.removeEventListener('pointerup', onUp);
      dialog.removeEventListener('close', onClose);
    };
  }, [setCommandPaletteOpen]);

  const navigateToHit = (hit: SearchHit) => {
    setCommandPaletteOpen(false);
    router.push(hit.href);
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setSelectedIndex((prev) =>
        results.length === 0 ? 0 : (prev + 1) % results.length
      );
      return;
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      setSelectedIndex((prev) =>
        results.length === 0 ? 0 : (prev - 1 + results.length) % results.length
      );
      return;
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      if (event.nativeEvent.isComposing || event.keyCode === 229) {
        return;
      }
      const chosen = results[selectedIndex];
      if (chosen) {
        navigateToHit(chosen);
      }
    }
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="command-palette-title"
      {...({ closedby: 'any' } as Record<string, string>)}
      className="m-auto mt-16 w-[min(660px,calc(100vw-2rem))] rounded-xl border border-slate-700/80 bg-[#0e131b] p-0 text-slate-100 shadow-2xl"
    >
      <div className="flex flex-col">
        <div className="flex items-center gap-3 border-b border-slate-800 px-4 py-3">
          <Search className="h-4 w-4 shrink-0 text-cyan-400" aria-hidden="true" />
          <h1 id="command-palette-title" className="visually-hidden">
            Command palette search
          </h1>
          <label htmlFor="command-palette-input" className="visually-hidden">
            Search pages, modules, files, symbols, ADRs, or commits
          </label>
          <input
            ref={inputRef}
            id="command-palette-input"
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIndex(0);
            }}
            onKeyDown={handleKeyDown}
            placeholder="Jump to route, module, symbol (validateUser, AuthService, redis)..."
            className="w-full bg-transparent text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none"
            autoComplete="off"
          />
          <button
            type="button"
            onClick={() => setCommandPaletteOpen(false)}
            aria-label="Close command palette"
            className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="max-h-[380px] overflow-y-auto p-2">
          {results.length === 0 ? (
            <div className="px-4 py-8 text-center text-sm text-slate-400">
              No seeded modules, symbols, ADRs, or commits matched &ldquo;{query}&rdquo;.
            </div>
          ) : (
            <ul className="space-y-0.5" role="listbox" aria-label="Search results">
              {results.map((hit, idx) => {
                const Icon = KIND_ICON[hit.kind];
                const isSelected = idx === selectedIndex;
                return (
                  <li key={hit.id} role="option" aria-selected={isSelected}>
                    <button
                      type="button"
                      onClick={() => navigateToHit(hit)}
                      onMouseEnter={() => setSelectedIndex(idx)}
                      className={cn(
                        'flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left transition-colors',
                        isSelected
                          ? 'bg-cyan-500/12 text-slate-50 ring-1 ring-cyan-500/35'
                          : 'text-slate-300 hover:bg-slate-800/60'
                      )}
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span
                          className={cn(
                            'flex h-7 w-7 shrink-0 items-center justify-center rounded border',
                            hit.kind === 'symbol'
                              ? 'border-cyan-500/30 bg-cyan-500/10 text-cyan-300'
                              : hit.kind === 'commit' || hit.kind === 'decision'
                                ? 'border-indigo-500/30 bg-indigo-500/10 text-indigo-300'
                                : 'border-slate-700/80 bg-slate-800/70 text-slate-300'
                          )}
                        >
                          <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                        </span>
                        <div className="min-w-0">
                          <div className="truncate font-mono text-xs font-medium text-slate-100">
                            {hit.title}
                          </div>
                          <div className="truncate text-xs text-slate-400">
                            {hit.subtitle}
                          </div>
                        </div>
                      </div>
                      <span className="shrink-0 rounded border border-slate-700/80 bg-slate-900 px-1.5 py-0.5 font-mono text-[10px] uppercase text-slate-400">
                        {KIND_LABEL[hit.kind]}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 bg-[#0b0f16] px-4 py-2 text-[11px] text-slate-400">
          <div className="flex items-center gap-3">
            <span>
              <kbd className="rounded border border-slate-700 bg-slate-900 px-1 py-0.5 font-mono text-[10px]">
                ↑↓
              </kbd>{' '}
              navigate
            </span>
            <span>
              <kbd className="rounded border border-slate-700 bg-slate-900 px-1 py-0.5 font-mono text-[10px]">
                Enter
              </kbd>{' '}
              open
            </span>
            <span>
              <kbd className="rounded border border-slate-700 bg-slate-900 px-1 py-0.5 font-mono text-[10px]">
                Esc
              </kbd>{' '}
              dismiss
            </span>
          </div>
          <span className="font-mono text-slate-500">Demo index · acme/commerce-api</span>
        </div>
      </div>
    </dialog>
  );
}
