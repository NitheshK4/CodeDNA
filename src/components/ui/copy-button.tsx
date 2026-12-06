'use client';

import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, Check, Copy } from 'lucide-react';
import { cn } from '@/lib/utils';

let lastAnnouncedCopyMessage = '';

function legacyCopyText(text: string): boolean {
  const previousFocus = document.activeElement as HTMLElement | null;
  const field = Object.assign(document.createElement('textarea'), {
    value: text,
  });
  field.setAttribute('readonly', '');
  field.style.cssText = 'position:fixed;inset-block-start:0;opacity:0';
  document.body.append(field);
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
  const [status, setStatus] = useState<'idle' | 'copied' | 'failed'>('idle');
  const [liveMessage, setLiveMessage] = useState('');
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const announce = (ok: boolean) => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
    }

    let message = ok ? 'Copied' : 'Copy failed';
    if (message === lastAnnouncedCopyMessage) {
      message += '\u00A0';
    }
    lastAnnouncedCopyMessage = message;

    setStatus(ok ? 'copied' : 'failed');
    setLiveMessage('');
    window.requestAnimationFrame(() => {
      setLiveMessage(message);
    });

    timerRef.current = window.setTimeout(() => {
      setStatus('idle');
      setLiveMessage('');
      timerRef.current = null;
    }, 2000);
  };

  const handleCopy = async () => {
    const text = value.trim();
    if (!text) return;

    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        announce(true);
        return;
      }
      announce(legacyCopyText(text));
    } catch {
      announce(legacyCopyText(text));
    }
  };

  const buttonText =
    status === 'copied'
      ? 'Copied'
      : status === 'failed'
        ? 'Copy failed'
        : label;

  return (
    <span className="relative inline-flex items-center gap-1.5">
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

      {/* Sibling live region outside the button so screen readers announce feedback cleanly */}
      <span
        role="status"
        className={cn(
          'pointer-events-none text-[10px] font-mono transition-opacity motion-reduce:transition-none',
          label ? 'visually-hidden' : liveMessage ? 'opacity-100' : 'opacity-0',
          status === 'failed' ? 'text-rose-300' : 'text-emerald-300'
        )}
      >
        {liveMessage}
      </span>
    </span>
  );
}
