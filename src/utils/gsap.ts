import gsap from 'gsap';
import { useGSAP } from '@gsap/react';

gsap.registerPlugin(useGSAP);

export { gsap, useGSAP };

/**
 * Selalu sertakan kedua kondisi agar callback matchMedia tetap berjalan di perangkat normal
 * sekaligus otomatis menonaktifkan gerak saat prefers-reduced-motion aktif.
 */
export const MOTION_QUERIES = {
  reduceMotion: '(prefers-reduced-motion: reduce)',
  motionOk: '(prefers-reduced-motion: no-preference)',
} as const;

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return true;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Micro-interaction ringan (transform-only) untuk chip atau tombol terpilih.
 */
export function pulseElement(target: HTMLElement | null): void {
  if (!target || prefersReducedMotion()) return;
  gsap.fromTo(
    target,
    { scale: 0.94 },
    {
      scale: 1,
      duration: 0.24,
      ease: 'back.out(2.2)',
      overwrite: 'auto',
      clearProps: 'transform',
    },
  );
}
