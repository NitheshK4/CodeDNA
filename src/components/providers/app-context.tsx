'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { DEMO_REPOSITORY } from '@/lib/data/repository';
import { codeDnaService } from '@/lib/services/codedna-service';

export interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  variant?: 'info' | 'success' | 'warning';
}

interface AppContextValue {
  repositorySlug: string;
  branch: string;
  setBranch: (branch: string) => void;
  sidebarCollapsed: boolean;
  toggleSidebarCollapsed: () => void;
  mobileNavOpen: boolean;
  setMobileNavOpen: (open: boolean) => void;
  commandPaletteOpen: boolean;
  setCommandPaletteOpen: (open: boolean) => void;
  settingsOpen: boolean;
  setSettingsOpen: (open: boolean) => void;
  lastIndexedAt: string;
  isReindexing: boolean;
  reindexProgress: number;
  triggerReindex: () => Promise<void>;
  showDemoBanners: boolean;
  setShowDemoBanners: (show: boolean) => void;
  demoResetVersion: number;
  resetDemoState: () => void;
  toasts: ToastMessage[];
  pushToast: (toast: Omit<ToastMessage, 'id'>) => void;
  dismissToast: (id: string) => void;
  pauseToastTimer: (id: string) => void;
  resumeToastTimer: (id: string) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

const STORAGE_KEYS = {
  sidebarCollapsed: 'codedna:sidebar-collapsed',
  branch: 'codedna:active-branch',
  showDemoBanners: 'codedna:show-demo-banners',
};

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [branch, setBranchState] = useState<string>(DEMO_REPOSITORY.defaultBranch);
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(false);
  const [mobileNavOpen, setMobileNavOpen] = useState<boolean>(false);
  const [commandPaletteOpen, setCommandPaletteOpenState] = useState<boolean>(false);
  const [settingsOpen, setSettingsOpenState] = useState<boolean>(false);
  const [lastIndexedAt, setLastIndexedAt] = useState<string>(
    DEMO_REPOSITORY.lastIndexedAt
  );
  const [isReindexing, setIsReindexing] = useState<boolean>(false);
  const [reindexProgress, setReindexProgress] = useState<number>(0);
  const [showDemoBanners, setShowDemoBannersState] = useState<boolean>(true);
  const [demoResetVersion, setDemoResetVersion] = useState<number>(0);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const mountedRef = useRef<boolean>(true);
  const isReindexingRef = useRef<boolean>(false);
  const reindexTimersRef = useRef<number[]>([]);
  const toastTimersRef = useRef<Map<string, number>>(new Map());
  const activeToastIdsRef = useRef<Set<string>>(new Set());

  // Restore persisted UI preferences after hydration before first paint where possible
  useEffect(() => {
    mountedRef.current = true;
    let cancelled = false;

    queueMicrotask(() => {
      if (cancelled) return;
      try {
        const savedCollapsed = window.localStorage.getItem(STORAGE_KEYS.sidebarCollapsed);
        if (savedCollapsed !== null) {
          setSidebarCollapsed(savedCollapsed === 'true');
        }
        const savedBranch = window.localStorage.getItem(STORAGE_KEYS.branch);
        if (savedBranch) {
          const branchMeta = DEMO_REPOSITORY.branches.find(
            (b) => b.name === savedBranch
          );
          if (branchMeta) {
            setBranchState(branchMeta.name);
            setLastIndexedAt(branchMeta.lastIndexedAt);
          }
        }
        const savedBanner = window.localStorage.getItem(STORAGE_KEYS.showDemoBanners);
        if (savedBanner !== null) {
          setShowDemoBannersState(savedBanner === 'true');
        }
      } catch {
        // Ignore storage failures in restricted environments
      }
    });

    const toastTimers = toastTimersRef.current;
    const reindexTimers = reindexTimersRef.current;

    return () => {
      cancelled = true;
      mountedRef.current = false;
      for (const timer of toastTimers.values()) {
        window.clearTimeout(timer);
      }
      toastTimers.clear();
      for (const timer of reindexTimers) {
        window.clearTimeout(timer);
      }
      reindexTimers.length = 0;
    };
  }, []);

  const dismissToast = useCallback((id: string) => {
    activeToastIdsRef.current.delete(id);
    const activeTimer = toastTimersRef.current.get(id);
    if (activeTimer !== undefined) {
      window.clearTimeout(activeTimer);
      toastTimersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const scheduleToastDismiss = useCallback(
    (id: string, delayMs = 4200) => {
      if (!activeToastIdsRef.current.has(id)) return;
      const existing = toastTimersRef.current.get(id);
      if (existing !== undefined) {
        window.clearTimeout(existing);
      }
      const timer = window.setTimeout(() => {
        if (mountedRef.current) {
          dismissToast(id);
        }
      }, delayMs);
      toastTimersRef.current.set(id, timer);
    },
    [dismissToast]
  );

  const pauseToastTimer = useCallback((id: string) => {
    const existing = toastTimersRef.current.get(id);
    if (existing !== undefined) {
      window.clearTimeout(existing);
      toastTimersRef.current.delete(id);
    }
  }, []);

  const resumeToastTimer = useCallback(
    (id: string) => {
      if (!activeToastIdsRef.current.has(id)) return;
      scheduleToastDismiss(id, 2800);
    },
    [scheduleToastDismiss]
  );

  const pushToast = useCallback(
    (toast: Omit<ToastMessage, 'id'>) => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      activeToastIdsRef.current.add(id);
      setToasts((prev) => {
        const next = [...prev, { ...toast, id }];
        if (next.length > 4) {
          const evicted = next.slice(0, next.length - 4);
          for (const item of evicted) {
            activeToastIdsRef.current.delete(item.id);
            const timer = toastTimersRef.current.get(item.id);
            if (timer !== undefined) {
              window.clearTimeout(timer);
              toastTimersRef.current.delete(item.id);
            }
          }
          return next.slice(-4);
        }
        return next;
      });
      scheduleToastDismiss(id, 4200);
    },
    [scheduleToastDismiss]
  );

  const setCommandPaletteOpen = useCallback((open: boolean) => {
    if (open) {
      setSettingsOpenState(false);
      setMobileNavOpen(false);
    }
    setCommandPaletteOpenState(open);
  }, []);

  const setSettingsOpen = useCallback((open: boolean) => {
    if (open) {
      setCommandPaletteOpenState(false);
      setMobileNavOpen(false);
    }
    setSettingsOpenState(open);
  }, []);

  const toggleSidebarCollapsed = useCallback(() => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(STORAGE_KEYS.sidebarCollapsed, String(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const setBranch = useCallback(
    (nextBranch: string) => {
      const branchMeta = DEMO_REPOSITORY.branches.find(
        (b) => b.name === nextBranch
      );
      if (!branchMeta) return;

      setBranchState(branchMeta.name);
      setLastIndexedAt(branchMeta.lastIndexedAt);
      try {
        window.localStorage.setItem(STORAGE_KEYS.branch, branchMeta.name);
      } catch {
        // ignore
      }
      pushToast({
        title: `Switched demo branch to ${branchMeta.name}`,
        description: `Snapshot ${branchMeta.commitSha} — ${branchMeta.summary}`,
        variant: 'info',
      });
    },
    [pushToast]
  );

  const setShowDemoBanners = useCallback((show: boolean) => {
    setShowDemoBannersState(show);
    try {
      window.localStorage.setItem(STORAGE_KEYS.showDemoBanners, String(show));
    } catch {
      // ignore
    }
  }, []);

  const resetDemoState = useCallback(() => {
    try {
      window.localStorage.removeItem('codedna:onboarding-completed');
      window.localStorage.removeItem('codedna:recent-queries');
      window.localStorage.setItem(STORAGE_KEYS.showDemoBanners, 'true');
    } catch {
      // ignore
    }
    setShowDemoBannersState(true);
    setDemoResetVersion((v) => v + 1);
    pushToast({
      title: 'Local demo preferences reset',
      description: 'Cleared saved onboarding progress and query history.',
      variant: 'info',
    });
    setSettingsOpenState(false);
  }, [pushToast]);

  const triggerReindex = useCallback(async () => {
    if (isReindexingRef.current) return;
    isReindexingRef.current = true;
    setIsReindexing(true);
    setReindexProgress(25);

    const activeBranch = branch;
    const stepTimer1 = window.setTimeout(() => {
      if (mountedRef.current) setReindexProgress(62);
    }, 180);
    const stepTimer2 = window.setTimeout(() => {
      if (mountedRef.current) setReindexProgress(88);
    }, 420);
    reindexTimersRef.current.push(stepTimer1, stepTimer2);

    try {
      const res = await codeDnaService.reindexRepository(
        DEMO_REPOSITORY.id,
        activeBranch
      );
      if (!mountedRef.current) return;
      setReindexProgress(100);
      setLastIndexedAt(res.indexedAt);
      pushToast({
        title: 'Simulated re-index complete',
        description: `Processed ${res.filesProcessed} files across ${res.modulesMapped} modules on ${activeBranch} (${res.durationSec}s demo run).`,
        variant: 'success',
      });
    } finally {
      window.clearTimeout(stepTimer1);
      window.clearTimeout(stepTimer2);
      if (mountedRef.current) {
        const doneTimer = window.setTimeout(() => {
          isReindexingRef.current = false;
          if (mountedRef.current) {
            setIsReindexing(false);
            setReindexProgress(0);
          }
        }, 220);
        reindexTimersRef.current.push(doneTimer);
      } else {
        isReindexingRef.current = false;
      }
    }
  }, [branch, pushToast]);

  // Global Cmd/Ctrl + K keyboard shortcut
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (
        event.repeat ||
        event.altKey ||
        event.shiftKey ||
        event.isComposing ||
        !(event.metaKey || event.ctrlKey) ||
        event.key.toLowerCase() !== 'k'
      ) {
        return;
      }

      const target = event.target as HTMLElement | null;
      const isEditable =
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement ||
        Boolean(target?.isContentEditable);

      // Preserve Ctrl+K text editing inside inputs when Meta (Cmd) is not held
      if (isEditable && !event.metaKey) {
        return;
      }

      event.preventDefault();
      setCommandPaletteOpenState((prev) => {
        const next = !prev;
        if (next) {
          setSettingsOpenState(false);
          setMobileNavOpen(false);
        }
        return next;
      });
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const contextValue = useMemo<AppContextValue>(
    () => ({
      repositorySlug: DEMO_REPOSITORY.slug,
      branch,
      setBranch,
      sidebarCollapsed,
      toggleSidebarCollapsed,
      mobileNavOpen,
      setMobileNavOpen,
      commandPaletteOpen,
      setCommandPaletteOpen,
      settingsOpen,
      setSettingsOpen,
      lastIndexedAt,
      isReindexing,
      reindexProgress,
      triggerReindex,
      showDemoBanners,
      setShowDemoBanners,
      demoResetVersion,
      resetDemoState,
      toasts,
      pushToast,
      dismissToast,
      pauseToastTimer,
      resumeToastTimer,
    }),
    [
      branch,
      setBranch,
      sidebarCollapsed,
      toggleSidebarCollapsed,
      mobileNavOpen,
      commandPaletteOpen,
      setCommandPaletteOpen,
      settingsOpen,
      setSettingsOpen,
      lastIndexedAt,
      isReindexing,
      reindexProgress,
      triggerReindex,
      showDemoBanners,
      setShowDemoBanners,
      demoResetVersion,
      resetDemoState,
      toasts,
      pushToast,
      dismissToast,
      pauseToastTimer,
      resumeToastTimer,
    ]
  );

  return (
    <AppContext.Provider value={contextValue}>
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useApp must be used inside AppProvider');
  }
  return ctx;
}
