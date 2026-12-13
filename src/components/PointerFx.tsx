'use client';

import { useEffect } from 'react';

/**
 * A single tiny listener that powers the site's pointer motion:
 *  - moves a soft background glow with the cursor
 *  - feeds --mx/--my into the hovered `.spot` card so its tint follows the pointer
 *
 * It bails out on touch-only devices and when the user asks for reduced motion.
 */
export default function PointerFx() {
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
    const hoverable = window.matchMedia('(hover: hover) and (pointer: fine)');
    if (reduce.matches || !hoverable.matches) return;

    const glow = document.getElementById('cursor-glow');
    let frame = 0;
    let x = -1000;
    let y = -1000;

    const paint = () => {
      frame = 0;
      if (glow) {
        glow.style.opacity = '1';
        glow.style.transform = `translate3d(${x - 320}px, ${y - 320}px, 0)`;
      }
      const target = document.elementFromPoint(x, y) as HTMLElement | null;
      const card = target?.closest<HTMLElement>('.spot');
      if (card) {
        const rect = card.getBoundingClientRect();
        card.style.setProperty('--mx', `${x - rect.left}px`);
        card.style.setProperty('--my', `${y - rect.top}px`);
      }
    };

    const onMove = (event: PointerEvent) => {
      x = event.clientX;
      y = event.clientY;
      if (!frame) frame = requestAnimationFrame(paint);
    };

    const onLeave = () => {
      if (glow) glow.style.opacity = '0';
    };

    window.addEventListener('pointermove', onMove, { passive: true });
    document.addEventListener('pointerleave', onLeave);
    return () => {
      window.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerleave', onLeave);
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <div
      id="cursor-glow"
      aria-hidden="true"
      className="cursor-glow pointer-events-none fixed left-0 top-0 -z-10 h-[640px] w-[640px] rounded-full opacity-0 transition-opacity duration-500"
    />
  );
}
