import { useRef, useState } from 'react';
import { AlertCircle, CheckCircle2 } from 'lucide-react';
import { gsap, MOTION_QUERIES, useGSAP } from '../utils/gsap';

export interface ToastMessage {
  id: number;
  text: string;
  tone?: 'success' | 'error';
}

interface ToastProps {
  toast: ToastMessage | null;
}

export function Toast({ toast }: ToastProps) {
  const [renderedToast, setRenderedToast] = useState<ToastMessage | null>(toast);
  const pillRef = useRef<HTMLDivElement | null>(null);

  if (toast && toast.id !== renderedToast?.id) {
    setRenderedToast(toast);
  }

  useGSAP(
    () => {
      if (!renderedToast || !pillRef.current) return;
      const el = pillRef.current;

      const mm = gsap.matchMedia();
      mm.add(MOTION_QUERIES, (context) => {
        const reduceMotion = Boolean(context.conditions?.reduceMotion);

        if (toast) {
          if (reduceMotion) {
            gsap.set(el, { opacity: 1, y: 0, scale: 1 });
            return;
          }
          gsap.fromTo(
            el,
            { opacity: 0, y: -18, scale: 0.93 },
            {
              opacity: 1,
              y: 0,
              scale: 1,
              duration: 0.3,
              ease: 'back.out(1.7)',
              clearProps: 'transform,opacity',
            },
          );
          return;
        }

        if (reduceMotion) {
          setRenderedToast(null);
          return;
        }

        gsap.to(el, {
          opacity: 0,
          y: -14,
          scale: 0.94,
          duration: 0.22,
          ease: 'power2.in',
          onComplete: () => setRenderedToast(null),
        });
      });

      return () => mm.revert();
    },
    { dependencies: [toast?.id ?? null, renderedToast?.id ?? null] },
  );

  if (!renderedToast) return null;

  const isError = renderedToast.tone === 'error';

  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 top-4 z-50 mx-auto flex max-w-[430px] justify-center px-4"
    >
      <div
        ref={pillRef}
        className={`glass-panel inline-flex items-center gap-2.5 rounded-full px-4 py-2.5 text-xs font-medium text-[#F5EFE0] shadow-xl ${
          isError ? 'border-[#F4A292]/50' : 'border-[#9FD49B]/45'
        }`}
      >
        {isError ? (
          <AlertCircle className="h-4 w-4 shrink-0 text-[#F4A292]" aria-hidden="true" />
        ) : (
          <CheckCircle2 className="h-4 w-4 shrink-0 text-[#9FD49B]" aria-hidden="true" />
        )}
        <span>{renderedToast.text}</span>
      </div>
    </div>
  );
}
