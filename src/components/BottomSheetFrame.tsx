import { useCallback, useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { gsap, MOTION_QUERIES, prefersReducedMotion, useGSAP } from '../utils/gsap';

interface BottomSheetFrameProps {
  open: boolean;
  labelledBy: string;
  onClose: () => void;
  children: ReactNode;
  maxHeightClass?: string;
}

const DISMISS_DISTANCE_PX = 96;
const DISMISS_VELOCITY_PX_PER_MS = 0.55;

/**
 * Kerangka Bottom Sheet bertenaga GSAP:
 * - Menahan unmount saat `open` berubah false agar slide-down berjalan di semua jalur tutup (X, simpan, backdrop, Escape, drag)
 * - Slide-up/down mulus (transform + opacity)
 * - Drag-to-close pada handle atas (touch-action: none, aman dari gesture terputus)
 * - Hormati prefers-reduced-motion
 */
export function BottomSheetFrame({
  open,
  labelledBy,
  onClose,
  children,
  maxHeightClass = 'max-h-[90dvh]',
}: BottomSheetFrameProps) {
  const [rendered, setRendered] = useState(open);
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const sheetRef = useRef<HTMLDivElement | null>(null);

  const dragStateRef = useRef<{
    active: boolean;
    pointerId: number | null;
    startY: number;
    lastY: number;
    lastTime: number;
    currentOffset: number;
  }>({
    active: false,
    pointerId: null,
    startY: 0,
    lastY: 0,
    lastTime: 0,
    currentOffset: 0,
  });

  if (open && !rendered) {
    setRendered(true);
  }

  useGSAP(
    () => {
      if (!rendered) return;
      const overlay = overlayRef.current;
      const sheet = sheetRef.current;
      if (!overlay || !sheet) return;

      const mm = gsap.matchMedia();
      mm.add(MOTION_QUERIES, (context) => {
        const reduceMotion = Boolean(context.conditions?.reduceMotion);

        if (open) {
          if (reduceMotion) {
            gsap.set(overlay, { opacity: 1 });
            gsap.set(sheet, { yPercent: 0, y: 0, opacity: 1, clearProps: 'transform' });
            return;
          }

          const tl = gsap.timeline();
          tl.fromTo(overlay, { opacity: 0 }, { opacity: 1, duration: 0.24, ease: 'power2.out' }, 0)
            .fromTo(
              sheet,
              { yPercent: 100, y: 0, opacity: 0.9 },
              {
                yPercent: 0,
                y: 0,
                opacity: 1,
                duration: 0.38,
                ease: 'power3.out',
                clearProps: 'transform',
              },
              0,
            );
          return;
        }

        // Animasi keluar saat open berubah false
        if (reduceMotion) {
          setRendered(false);
          return;
        }

        const tl = gsap.timeline({
          onComplete: () => setRendered(false),
        });
        tl.to(sheet, { yPercent: 100, opacity: 0.85, duration: 0.26, ease: 'power3.in' }, 0).to(
          overlay,
          { opacity: 0, duration: 0.22, ease: 'power2.in' },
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
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const resetDrag = useCallback(() => {
    dragStateRef.current.active = false;
    dragStateRef.current.pointerId = null;
    dragStateRef.current.currentOffset = 0;

    const sheet = sheetRef.current;
    if (!sheet) return;

    if (prefersReducedMotion()) {
      gsap.set(sheet, { y: 0, clearProps: 'transform' });
    } else {
      gsap.to(sheet, {
        y: 0,
        duration: 0.26,
        ease: 'power3.out',
        clearProps: 'transform',
      });
    }
  }, []);

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (!open) return;
    dragStateRef.current = {
      active: true,
      pointerId: event.pointerId,
      startY: event.clientY,
      lastY: event.clientY,
      lastTime: performance.now(),
      currentOffset: 0,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const state = dragStateRef.current;
    if (!state.active || state.pointerId !== event.pointerId) return;

    const deltaY = Math.max(0, event.clientY - state.startY);
    state.currentOffset = deltaY;
    state.lastY = event.clientY;
    state.lastTime = performance.now();

    if (sheetRef.current) {
      gsap.set(sheetRef.current, { y: deltaY });
    }
  };

  const handlePointerEnd = (event: PointerEvent<HTMLDivElement>) => {
    const state = dragStateRef.current;
    if (!state.active || state.pointerId !== event.pointerId) return;

    const elapsed = Math.max(1, performance.now() - state.lastTime);
    const velocity = (event.clientY - state.lastY) / elapsed;
    const offset = state.currentOffset;

    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    state.active = false;
    state.pointerId = null;

    if (offset >= DISMISS_DISTANCE_PX || (offset > 36 && velocity > DISMISS_VELOCITY_PX_PER_MS)) {
      onClose();
    } else {
      resetDrag();
    }
  };

  if (!rendered) return null;

  return (
    <div
      ref={overlayRef}
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#0B111E]/70 px-0 sm:px-3"
      onClick={(e) => {
        if (e.target === e.currentTarget && open) onClose();
      }}
    >
      <div
        ref={sheetRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        className={`glass-sheet ${maxHeightClass} w-full max-w-[430px] overflow-y-auto px-5 pt-1 pb-[max(1.5rem,env(safe-area-inset-bottom))]`}
      >
        <div
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerEnd}
          onPointerCancel={resetDrag}
          onLostPointerCapture={() => {
            if (dragStateRef.current.active) resetDrag();
          }}
          style={{ touchAction: 'none' }}
          className="flex cursor-grab items-center justify-center py-3 active:cursor-grabbing"
          aria-hidden="true"
        >
          <div className="h-1.5 w-12 rounded-full bg-[#F5EFE0]/30" />
        </div>

        {children}
      </div>
    </div>
  );
}
