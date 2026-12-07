'use client';

import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, Check, Copy } from 'lucide-react';
import { cn } from '@/lib/utils';

let lastAnnouncedCopyMessage = '';

function legacyCopyText(text: string): boolean {
  const previousFocus = document.activeElement as HTMLElement | null;
  const host = previousFocus?.closest('dialog') ?? document.body;
  const field = Object.assign(document.createElement('textarea'), {
    value: text,
  });
  field.setAttribute('readonly', '');
  field.style.cssText = 'position:fixed;inset-block-start:0;opacity:0;pointer-events:none';
  host.append(field);
  field.select();
  try {
    return document.execCommand('copy');
  } catch {
    return false;
  } finally {
    field.remove();
    previousFocus?.focus?.({ preventScroll: true });
  }
}

export interface CopyButtonProps {
  /** Exact text written to clipboard on activation. */
  value: string;
  /** Visible button label. When omitted, renders an icon-only button named via ariaLabel. */
  label?: string;
  /** Accessible name for icon-only buttons (should describe what is copied). */
  ariaLabel?: string;
  className?: string;
  size?: 'xs' | 'sm';
}

export function CopyButton({
  value,
  label,
  ariaLabel,
  className,
  size = 'xs',
}: CopyButtonProps) {
  const [trackedValue, setTrackedValue] = useState(value);
  const [status, setStatus] = useState<'idle' | 'copied' | 'failed'>('idle');
  const [liveMessage, setLiveMessage] = useState('');
  const timerRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);
  const mountedRef = useRef(true);

  if (trackedValue !== value) {
    setTrackedValue(value);
    setStatus('idle');
    setLiveMessage('');
  }

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, [value]);

  const announce = (ok: boolean) => {
    if (!mountedRef.current) return;
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
    }
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
    }

    let message = ok ? 'Copied' : 'Copy failed';
    if (message === lastAnnouncedCopyMessage) {
      message += '\u00A0';
    }
    lastAnnouncedCopyMessage = message;

    setStatus(ok ? 'copied' : 'failed');
    setLiveMessage('');
    rafRef.current = window.requestAnimationFrame(() => {
      rafRef.current = null;
      if (mountedRef.current) {
        setLiveMessage(message);
      }
    });

    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      if (mountedRef.current) {
        setStatus('idle');
        setLiveMessage('');
      }
    }, 2000);
  };

  const handleCopy = async () => {
    if (value.trim().length === 0) return;

    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(value);
        announce(true);
        return;
      }
      announce(legacyCopyText(value));
    } catch {
      announce(legacyCopyText(value));
    }
  };

  const buttonText = label
    ? status === 'copied'
      ? 'Copied'
      : status === 'failed'
        ? 'Copy failed'
        : label
    : undefined;

  return (
    <span className="relative inline-flex items-center">
      <button
        type="button"
        onClick={handleCopy}
        aria-label={label ? undefined : ariaLabel ?? 'Copy to clipboard'}
        data-copied={status === 'copied' ? '' : undefined}
        data-failed={status === 'failed' ? '' : undefined}
        className={cn(
          'inline-flex min-h-6 min-w-6 items-center justify-center gap-1.5 rounded border font-mono transition-colors motion-reduce:transition-none',
          size === 'xs' ? 'px-1.5 py-0.5 text-[10px]' : 'px-2.5 py-1 text-xs',
          status === 'copied'
            ? 'border-emerald-500/45 bg-emerald-500/15 text-emerald-300'
            : status === 'failed'
              ? 'border-rose-500/45 bg-rose-500/15 text-rose-300'
              : 'border-slate-700/90 bg-[#0b0f16] text-slate-300 hover:border-cyan-500/45 hover:text-cyan-200',
          className
        )}
      >
        {status === 'copied' ? (
          <Check className="h-3 w-3 shrink-0" aria-hidden="true" />
        ) : status === 'failed' ? (
          <AlertCircle className="h-3 w-3 shrink-0" aria-hidden="true" />
        ) : (
          <Copy className="h-3 w-3 shrink-0" aria-hidden="true" />
        )}
        {buttonText ? <span>{buttonText}</span> : null}
      </button>

      {/* Sibling live region outside the button; floating pill for icon-only buttons prevents layout shift */}
      <span
        role="status"
        className={cn(
          'pointer-events-none font-mono text-[10px] transition-opacity motion-reduce:transition-none',
          label
            ? 'visually-hidden'
            : cn(
                'absolute bottom-full left-1/2 z-20 mb-1 -translate-x-1/2 whitespace-nowrap rounded border px-1.5 py-0.5 shadow-md',
                status === 'failed'
                  ? 'border-rose-500/40 bg-[#120b0f] text-rose-300'
                  : 'border-emerald-500/40 bg-[#0a1412] text-emerald-300',
                liveMessage ? 'opacity-100' : 'opacity-0'
              )
        )}
      >
        {liveMessage}
      </span>
    </span>
  );
}
