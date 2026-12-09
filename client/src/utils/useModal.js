import { useEffect } from 'react';

/**
 * Shared modal behavior: Escape key to close + lock body scroll while open.
 * @param {boolean} open - whether the modal is currently shown
 * @param {() => void} onClose - called when Escape is pressed
 */
export function useModalBehavior(open, onClose) {
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);
}