import { useEffect, useRef, useState } from 'react';
import { cn } from '@/lib/cn';

/** Three radiating foil rings (Direction D). Place inside a `relative` element with a border-radius; renders nothing visible in A/B/C. */
export function Waves({ soft, className }: { soft?: boolean; className?: string }) {
  const c = cn('d-wave', soft && 'is-soft', className);
  return (
    <>
      <span aria-hidden className={c} />
      <span aria-hidden className={cn(c, 'w2')} />
      <span aria-hidden className={cn(c, 'w3')} />
    </>
  );
}

/** Counts up to `value` once when it scrolls into view. Respects reduced motion. */
export function CountUp({ value, format = (n) => String(n), duration = 1100 }: { value: number; format?: (n: number) => string; duration?: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const reduce = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const [n, setN] = useState(reduce ? value : 0);
  useEffect(() => {
    if (reduce || !ref.current) { setN(value); return; }
    let raf = 0;
    const run = () => {
      const t0 = performance.now();
      const step = (t: number) => {
        const p = Math.min(1, (t - t0) / duration);
        setN(Math.round(value * (1 - Math.pow(1 - p, 3))));
        if (p < 1) raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
    };
    const io = typeof IntersectionObserver !== 'undefined'
      ? new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { io?.disconnect(); run(); } })
      : null;
    if (io) io.observe(ref.current); else run();
    return () => { io?.disconnect(); cancelAnimationFrame(raf); };
  }, [value, duration, reduce]);
  return <span ref={ref}>{format(n)}</span>;
}
