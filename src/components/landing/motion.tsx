import React, { useEffect, useRef, useState } from 'react';

export const usePrefersReducedMotion = () => {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReduced(mq.matches);
    const on = () => setReduced(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return reduced;
};

/** True once the element has been on screen (fires once). */
export function useInView<T extends Element>(threshold = 0.35) {
  const ref = useRef<T | null>(null);
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || inView) return;
    const io = new IntersectionObserver(([e]) => e.isIntersecting && setInView(true), { threshold });
    io.observe(el);
    return () => io.disconnect();
  }, [threshold, inView]);
  return { ref, inView };
}

/** Counts up to `value` when scrolled into view. Final value is always rendered for SR/reduced motion. */
export const CountUp: React.FC<{ value: number; format?: (n: number) => string; duration?: number; className?: string }> = ({
  value,
  format = (n) => Math.round(n).toLocaleString('en-PH'),
  duration = 1200,
  className,
}) => {
  const { ref, inView } = useInView<HTMLSpanElement>(0.6);
  const reduced = usePrefersReducedMotion();
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!inView) return;
    if (reduced) return setN(value);
    let raf = 0;
    const t0 = performance.now();
    const tick = (t: number) => {
      const p = Math.min(1, (t - t0) / duration);
      setN(value * (1 - Math.pow(1 - p, 3)));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [inView, reduced, value, duration]);
  return (
    <span ref={ref} className={className}>
      <span aria-hidden="true">{format(n)}</span>
      <span className="sr-only">{format(value)}</span>
    </span>
  );
};

/** Cycles through words in place; width is reserved by the longest word to avoid layout shift. */
export const RotatingWord: React.FC<{ words: string[]; interval?: number; className?: string }> = ({ words, interval = 2400, className }) => {
  const [i, setI] = useState(0);
  const reduced = usePrefersReducedMotion();
  useEffect(() => {
    if (reduced) return;
    const id = window.setInterval(() => setI((x) => (x + 1) % words.length), interval);
    return () => window.clearInterval(id);
  }, [reduced, words.length, interval]);
  const longest = words.reduce((a, b) => (b.length > a.length ? b : a), '');
  return (
    <span className={`relative grid justify-items-center sm:inline-grid sm:justify-items-start sm:text-left ${className ?? ''}`}>
      <span className="invisible col-start-1 row-start-1" aria-hidden="true">
        {longest}
      </span>
      <span key={i} className="lp-word-in col-start-1 row-start-1" aria-live="off">
        {words[i]}
      </span>
      <span className="sr-only">{words.join(', ')}</span>
    </span>
  );
};
