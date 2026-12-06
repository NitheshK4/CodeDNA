'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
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
  const [commandPaletteOpen, setCommandPaletteOpen] = useState<boolean>(false);
  const [settingsOpen, setSettingsOpen] = useState<boolean>(false);
  const [lastIndexedAt, setLastIndexedAt] = useState<string>(
    DEMO_REPOSITORY.lastIndexedAt
  );
  const [isReindexing, setIsReindexing] = useState<boolean>(false);
  const [reindexProgress, setReindexProgress] = useState<number>(0);
  const [showDemoBanners, setShowDemoBannersState] = useState<boolean>(true);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const toastTimersRef = useRef<Map<string, number>>(new Map());

  // Restore persisted UI preferences safely after hydration
  useEffect(() => {
    const raf = window.requestAnimationFrame(() => {
      try {
        const savedCollapsed = window.localStorage.getItem(STORAGE_KEYS.sidebarCollapsed);
        if (savedCollapsed !== null) {
          setSidebarCollapsed(savedCollapsed === 'true');
        }
        const savedBranch = window.localStorage.getItem(STORAGE_KEYS.branch);
        if (
          savedBranch &&
          DEMO_REPOSITORY.branches.some((b) => b.name === savedBranch)
        ) {
          setBranchState(savedBranch);
        }
        const savedBanner = window.localStorage.getItem(STORAGE_KEYS.showDemoBanners);
        if (savedBanner !== null) {
          setShowDemoBannersState(savedBanner === 'true');
        }
      } catch {
        // Ignore storage failures in restricted environments
      }
    });
    return () => window.cancelAnimationFrame(raf);
  }, []);

  const dismissToast = useCallback((id: string) => {
    const activeTimer = toastTimersRef.current.get(id);
    if (activeTimer !== undefined) {
      window.clearTimeout(activeTimer);
      toastTimersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const scheduleToastDismiss = useCallback(
    (id: string, delayMs = 4200) => {
      const existing = toastTimersRef.current.get(id);
      if (existing !== undefined) {
        window.clearTimeout(existing);
      }
      const timer = window.setTimeout(() => {
        dismissToast(id);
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
      scheduleToastDismiss(id, 2800);
    },
    [scheduleToastDismiss]
  );

  const pushToast = useCallback(
    (toast: Omit<ToastMessage, 'id'>) => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-3), { ...toast, id }]);
      scheduleToastDismiss(id, 4200);
    },
    [scheduleToastDismiss]
  );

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
      setBranchState(nextBranch);
      try {
        window.localStorage.setItem(STORAGE_KEYS.branch, nextBranch);
      } catch {
        // ignore
      }
      const branchMeta = DEMO_REPOSITORY.branches.find(
        (b) => b.name === nextBranch
      );
      pushToast({
        title: `Switched demo branch to ${nextBranch}`,
        description: branchMeta
          ? `Snapshot ${branchMeta.commitSha} — ${branchMeta.summary}`
          : undefined,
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

  const triggerReindex = useCallback(async () => {
    if (isReindexing) return;
    setIsReindexing(true);
    setReindexProgress(25);
    const stepTimer1 = window.setTimeout(() => setReindexProgress(62), 180);
    const stepTimer2 = window.setTimeout(() => setReindexProgress(88), 420);
    try {
      const res = await codeDnaService.reindexRepository(
        DEMO_REPOSITORY.id,
        branch
      );
      setReindexProgress(100);
      setLastIndexedAt(res.indexedAt);
      pushToast({
        title: 'Simulated re-index complete',
        description: `Processed ${res.filesProcessed} files across ${res.modulesMapped} modules on ${branch} (${res.durationSec}s demo run).`,
        variant: 'success',
      });
    } finally {
      window.clearTimeout(stepTimer1);
      window.clearTimeout(stepTimer2);
      window.setTimeout(() => {
        setIsReindexing(false);
        setReindexProgress(0);
      }, 220);
    }
  }, [branch, isReindexing, pushToast]);

  // Global Cmd/Ctrl + K keyboard shortcut
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setCommandPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <AppContext.Provider
      value={{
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
        toasts,
        pushToast,
        dismissToast,
        pauseToastTimer,
        resumeToastTimer,
      }}
    >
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
