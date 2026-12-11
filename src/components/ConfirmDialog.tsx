import { useEffect, useId, useRef, useState } from 'react';
import { gsap, MOTION_QUERIES, useGSAP } from '../utils/gsap';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  danger?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  danger = false,
  onCancel,
  onConfirm,
}: ConfirmDialogProps) {
  const titleId = useId();
  const descId = useId();
  const [rendered, setRendered] = useState(open);
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);

  if (open && !rendered) {
    setRendered(true);
  }

  useGSAP(
    () => {
      if (!rendered) return;
      const overlay = overlayRef.current;
      const panel = panelRef.current;
      if (!overlay || !panel) return;

      const mm = gsap.matchMedia();
      mm.add(MOTION_QUERIES, (context) => {
        const reduceMotion = Boolean(context.conditions?.reduceMotion);

        if (open) {
          if (reduceMotion) {
            gsap.set(overlay, { opacity: 1 });
            gsap.set(panel, { opacity: 1, scale: 1, y: 0, clearProps: 'transform' });
            return;
          }

          const tl = gsap.timeline();
          tl.fromTo(overlay, { opacity: 0 }, { opacity: 1, duration: 0.2, ease: 'power2.out' }, 0)
            .fromTo(
              panel,
              { opacity: 0, y: 20, scale: 0.93 },
              {
                opacity: 1,
                y: 0,
                scale: 1,
                duration: 0.28,
                ease: 'power3.out',
                clearProps: 'transform',
              },
              0,
            );
          return;
        }

        if (reduceMotion) {
          setRendered(false);
          return;
        }

        const tl = gsap.timeline({
          onComplete: () => setRendered(false),
        });
        tl.to(panel, { opacity: 0, y: 14, scale: 0.94, duration: 0.2, ease: 'power2.in' }, 0).to(
          overlay,
          { opacity: 0, duration: 0.18, ease: 'power2.in' },
          0,
        );
      });

      return () => mm.revert();
    },
    { dependencies: [open, rendered] },
  );

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onCancel]);

  if (!rendered) return null;

  return (
    <div
      ref={overlayRef}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B111E]/75 px-5"
      onClick={(e) => {
        if (e.target === e.currentTarget && open) onCancel();
      }}
    >
      <div
        ref={panelRef}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descId}
        className="glass-sheet w-full max-w-[360px] rounded-[24px] p-5"
      >
        <h2 id={titleId} className="text-base font-semibold text-[#F5EFE0]">
          {title}
        </h2>
        <p id={descId} className="mt-2 text-sm leading-relaxed text-[#F5EFE0]/78">
          {description}
        </p>

        <div className="mt-5 grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            className="min-h-[46px] rounded-2xl border border-white/20 bg-white/8 px-4 text-sm font-medium text-[#F5EFE0] hover:bg-white/14"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={`min-h-[46px] rounded-2xl px-4 text-sm font-semibold ${
              danger
                ? 'bg-[#F4A292] text-[#1F2A44] hover:bg-[#f7b5a8]'
                : 'bg-[#F5EFE0] text-[#1F2A44] hover:bg-[#fffaf0]'
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
