import { useRef } from 'react';
import { formatRupiah } from '../utils/currency';
import { gsap, MOTION_QUERIES, useGSAP } from '../utils/gsap';

interface AnimatedRupiahProps {
  value: number;
  className?: string;
  prefix?: string;
}

/**
 * Animasi count-up / transisi angka Rupiah berbasis GSAP (tanpa React re-render per frame).
 * Menghormati prefers-reduced-motion melalui gsap.matchMedia().
 */
export function AnimatedRupiah({ value, className = '', prefix = '' }: AnimatedRupiahProps) {
  const spanRef = useRef<HTMLSpanElement | null>(null);
  const previousValueRef = useRef<number | null>(null);

  useGSAP(
    () => {
      const el = spanRef.current;
      if (!el) return;

      const mm = gsap.matchMedia();
      mm.add(
        MOTION_QUERIES,
        (context) => {
          const reduceMotion = Boolean(context.conditions?.reduceMotion);
          const start = previousValueRef.current ?? 0;

          if (reduceMotion || start === value) {
            el.textContent = `${prefix}${formatRupiah(value)}`;
            previousValueRef.current = value;
            return;
          }

          const counter = { current: start };
          gsap.to(counter, {
            current: value,
            duration: 0.55,
            ease: 'power2.out',
            overwrite: true,
            onUpdate: () => {
              el.textContent = `${prefix}${formatRupiah(Math.round(counter.current))}`;
            },
            onComplete: () => {
              el.textContent = `${prefix}${formatRupiah(value)}`;
              previousValueRef.current = value;
            },
          });
        },
      );

      return () => {
        previousValueRef.current = value;
        mm.revert();
      };
    },
    { dependencies: [value, prefix] },
  );

  return (
    <span ref={spanRef} className={`tabular-nums ${className}`}>
      {prefix}
      {formatRupiah(value)}
    </span>
  );
}
