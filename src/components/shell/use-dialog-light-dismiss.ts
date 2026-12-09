'use client';

import { RefObject, useEffect } from 'react';

/**
 * Synchronizes a modal `<dialog>` element's open state, optional initial focus target,
 * `close` event sync, and pointer outside-click light-dismiss fallback for browsers
 * without native `closedby="any"` support.
 */
export function useDialogLightDismiss(
  dialogRef: RefObject<HTMLDialogElement | null>,
  open: boolean,
  onOpenChange: (open: boolean) => void,
  initialFocusRef?: RefObject<HTMLElement | null>
) {
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open) {
      if (!dialog.open) {
        dialog.showModal();
      }
      if (initialFocusRef) {
        const raf = window.requestAnimationFrame(() => {
          initialFocusRef.current?.focus();
        });
        return () => window.cancelAnimationFrame(raf);
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [dialogRef, initialFocusRef, open]);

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
      pressedOutside = e.button === 0 && isOutside(e);
    };
    const onUp = (e: PointerEvent) => {
      if (e.button === 0 && pressedOutside && isOutside(e)) {
        onOpenChange(false);
      }
      pressedOutside = false;
    };
    const onClose = () => {
      onOpenChange(false);
    };

    dialog.addEventListener('pointerdown', onDown);
    dialog.addEventListener('pointerup', onUp);
    dialog.addEventListener('close', onClose);
    return () => {
      dialog.removeEventListener('pointerdown', onDown);
      dialog.removeEventListener('pointerup', onUp);
      dialog.removeEventListener('close', onClose);
    };
  }, [dialogRef, onOpenChange]);
}
