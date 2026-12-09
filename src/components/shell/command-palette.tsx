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
import { useDialogLightDismiss } from '@/components/shell/use-dialog-light-dismiss';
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
  const optionRefs = useRef<(HTMLLIElement | null)[]>([]);
  const [wasOpen, setWasOpen] = useState(commandPaletteOpen);
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);

  if (wasOpen !== commandPaletteOpen) {
    setWasOpen(commandPaletteOpen);
    if (commandPaletteOpen) {
      setQuery('');
      setSelectedIndex(0);
    }
  }

  const index = useMemo(() => codeDnaService.getGlobalSearchIndex(), []);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      // Show pages first plus key seeded anchors
      return index.slice(0, 12);
    }
    const tokens = q.split(/\s+/).filter(Boolean);
    const scored: { item: SearchHit; score: number }[] = [];
    for (const item of index) {
      const titleLower = item.title.toLowerCase();
      const subtitleLower = item.subtitle.toLowerCase();
      const rawHaystack = `${titleLower} ${subtitleLower} ${item.keywords.toLowerCase()}`;
      const normalizedHaystack = rawHaystack.replace(/[-_/]/g, ' ');
      const matchesAll = tokens.every(
        (tok) => rawHaystack.includes(tok) || normalizedHaystack.includes(tok)
      );
      if (!matchesAll) continue;

      let score = 1;
      if (titleLower === q) score += 12;
      else if (titleLower.startsWith(q)) score += 8;
      else if (titleLower.includes(q)) score += 5;
      else if (tokens.every((tok) => titleLower.includes(tok))) score += 3;
      if (item.kind === 'symbol' || item.kind === 'page') score += 1;
      scored.push({ item, score });
    }
    return scored
      .sort((a, b) => b.score - a.score)
      .slice(0, 14)
      .map((entry) => entry.item);
  }, [index, query]);

  const activeIndex =
    results.length === 0 ? -1 : Math.min(selectedIndex, results.length - 1);

  useDialogLightDismiss(dialogRef, commandPaletteOpen, setCommandPaletteOpen, inputRef);

  useEffect(() => {
    if (!commandPaletteOpen || activeIndex < 0) return;
    optionRefs.current[activeIndex]?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex, commandPaletteOpen]);

  const navigateToHit = (hit: SearchHit) => {
    setCommandPaletteOpen(false);
    router.push(hit.href);
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing || event.key === 'Process') {
      return;
    }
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
    if (event.key === 'Home') {
      event.preventDefault();
      setSelectedIndex(0);
      return;
    }
    if (event.key === 'End') {
      event.preventDefault();
      setSelectedIndex(Math.max(0, results.length - 1));
      return;
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      const chosen = activeIndex >= 0 ? results[activeIndex] : undefined;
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
      className="m-auto mt-8 max-h-[calc(100dvh-4rem)] w-[min(660px,calc(100vw-2rem))] overflow-hidden rounded-xl border border-slate-700/80 bg-[#0e131b] p-0 text-slate-100 shadow-2xl sm:mt-16"
    >
      <div className="flex max-h-[calc(100dvh-4rem)] flex-col">
        <div className="flex items-center gap-3 border-b border-slate-800 px-4 py-3 focus-within:border-cyan-500/60">
          <Search className="h-4 w-4 shrink-0 text-cyan-400" aria-hidden="true" />
          <h2 id="command-palette-title" className="visually-hidden">
            Command palette search
          </h2>
          <label htmlFor="command-palette-input" className="visually-hidden">
            Search pages, modules, files, symbols, ADRs, or commits
          </label>
          <input
            ref={inputRef}
            id="command-palette-input"
            type="text"
            role="combobox"
            aria-autocomplete="list"
            aria-expanded={commandPaletteOpen}
            aria-controls="command-palette-results"
            aria-activedescendant={
              activeIndex >= 0 ? `palette-opt-${results[activeIndex].id}` : undefined
            }
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIndex(0);
            }}
            onKeyDown={handleKeyDown}
            placeholder="Jump to route, module, symbol (validateUser, AuthService, redis)..."
            className="w-full bg-transparent text-sm text-slate-100 placeholder:text-slate-400 focus:outline-none"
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

        <div className="min-h-0 flex-1 overflow-y-auto p-2">
          {results.length === 0 ? (
            <div className="px-4 py-8 text-center text-sm text-slate-400">
              No seeded modules, symbols, ADRs, or commits matched &ldquo;{query}&rdquo;.
            </div>
          ) : (
            <ul
              id="command-palette-results"
              className="space-y-0.5"
              role="listbox"
              aria-label="Search results"
            >
              {results.map((hit, idx) => {
                const Icon = KIND_ICON[hit.kind];
                const isSelected = idx === activeIndex;
                return (
                  <li
                    key={hit.id}
                    id={`palette-opt-${hit.id}`}
                    ref={(el) => {
                      optionRefs.current[idx] = el;
                    }}
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => navigateToHit(hit)}
                    onMouseEnter={() => setSelectedIndex(idx)}
                    className={cn(
                      'flex w-full cursor-pointer items-center justify-between gap-3 rounded-lg px-3 py-2 text-left transition-colors motion-reduce:transition-none',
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
                    <span className="shrink-0 rounded border border-slate-700/80 bg-slate-900 px-1.5 py-0.5 font-mono text-[10px] uppercase text-slate-300">
                      {KIND_LABEL[hit.kind]}
                    </span>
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
          <span className="font-mono text-slate-400">Demo index · acme/commerce-api</span>
        </div>
      </div>
    </dialog>
  );
}
