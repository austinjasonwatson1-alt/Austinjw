'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { cx } from './cx';

export interface TourStep {
  /** data-tour value of the element to highlight. */
  target: string;
  title: string;
  text: string;
}

/**
 * A short guided tour for people who open the link alone. Highlights one element at a time,
 * with Back / Next and Esc to close. Steps whose element isn't on the page are skipped.
 */
export default function Tour({ steps, open, onClose }: { steps: TourStep[]; open: boolean; onClose: () => void }) {
  const [i, setI] = useState(0);
  const [box, setBox] = useState<DOMRect | null>(null);
  const card = useRef<HTMLDivElement>(null);

  const el = useCallback((n: number) => document.querySelector<HTMLElement>(`[data-tour="${steps[n]?.target}"]`), [steps]);

  useEffect(() => {
    if (open) setI(0);
  }, [open]);

  // Scroll the step's element into view, then measure it for the highlight ring.
  useLayoutEffect(() => {
    if (!open) return;
    const target = el(i);
    if (!target) {
      if (i < steps.length - 1) setI(i + 1);
      else onClose();
      return;
    }
    target.scrollIntoView({ behavior: 'smooth', block: 'center' });
    const measure = () => setBox(target.getBoundingClientRect());
    const t = setTimeout(measure, 380);
    window.addEventListener('scroll', measure, { passive: true });
    window.addEventListener('resize', measure);
    card.current?.focus();
    return () => {
      clearTimeout(t);
      window.removeEventListener('scroll', measure);
      window.removeEventListener('resize', measure);
    };
  }, [open, i, el, steps.length, onClose]);

  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight') setI((n) => Math.min(n + 1, steps.length - 1));
      if (e.key === 'ArrowLeft') setI((n) => Math.max(n - 1, 0));
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [open, onClose, steps.length]);

  if (!open) return null;
  const s = steps[i];
  const last = i === steps.length - 1;
  return (
    <>
      {box && (
        <div
          className={cx('tourRing')}
          aria-hidden="true"
          style={{ top: box.top - 6, left: box.left - 6, width: box.width + 12, height: Math.min(box.height + 12, window.innerHeight - 24) }}
        />
      )}
      <div className={cx('tourCard')} role="dialog" aria-modal="false" aria-labelledby="tour-title" tabIndex={-1} ref={card}>
        <small>
          Step {i + 1} of {steps.length}
        </small>
        <h2 id="tour-title">{s.title}</h2>
        <p>{s.text}</p>
        <div className={cx('btns')}>
          <button type="button" className={cx('go')} onClick={() => (last ? onClose() : setI(i + 1))}>
            {last ? 'Done' : 'Next'}
          </button>
          {i > 0 && (
            <button type="button" className={cx('ghost')} onClick={() => setI(i - 1)}>
              Back
            </button>
          )}
          <button type="button" className={cx('linkish')} onClick={onClose}>
            Close tour
          </button>
        </div>
      </div>
    </>
  );
}
