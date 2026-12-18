import { useEffect, useRef, useState } from 'react';

const reduced = () => typeof document !== 'undefined' && document.documentElement.classList.contains('reduce-motion');

/**
 * A number that counts up to its value when it first shows (and eases between values after).
 * Screen readers get the final value straight away; the moving digits are hidden from them.
 */
export function CountUp({ value, from = 0, ms = 750, decimals = 0, prefix = '', suffix = '' }: { value: number; from?: number; ms?: number; decimals?: number; prefix?: string; suffix?: string }) {
  const [shown, setShown] = useState(reduced() ? value : from);
  const cur = useRef(shown);
  useEffect(() => {
    if (reduced()) {
      cur.current = value;
      setShown(value);
      return;
    }
    const start = performance.now();
    const a = cur.current;
    let raf = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / ms);
      const e = 1 - (1 - t) ** 3;
      cur.current = a + (value - a) * e;
      setShown(cur.current);
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, ms]);
  const f = 10 ** decimals;
  const text = (n: number) => `${prefix}${(Math.floor(n * f + 1e-9) / f).toFixed(decimals)}${suffix}`;
  return (
    <>
      <span aria-hidden="true">{text(shown)}</span>
      <span className="sr-only">{text(value)}</span>
    </>
  );
}
