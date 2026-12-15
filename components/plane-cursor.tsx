'use client';

import { useEffect, useRef } from 'react';

let sceneView = false;
let onSceneChange: (() => void) | null = null;

/** The 3D scene has no elements to hover, so it reports when the pointer is over a poster or picture. */
export function setSceneView(view: boolean) {
  if (view === sceneView) return;
  sceneView = view;
  onSceneChange?.();
}

// Where the trail's dots rest behind the plane, measured from its nose: a loose curve, or a curl over links.
const CURVE = [[28, 25], [32.5, 27.6], [37.2, 29.4], [42, 30.4], [46.9, 30.6], [51.7, 30], [56.4, 28.8], [60.8, 27]];
const CURL = [[28, 26], [32.8, 28.6], [38, 28.4], [41.4, 24.6], [38.8, 20.4], [34.4, 22.4], [35.6, 29.6], [41.6, 33]];
const FLECKS = [188, 226, 264];

const Plane = ({ wing, shade, fold, keel }: { wing: string; shade: string; fold: string; keel: string }) => (
  <svg viewBox="0 0 34 27" width="34" height="27">
    <path d="M0 0 24.600 14.300V24.600L18 20.200Z" fill={keel} />
    <path d="M0 0 24.600 14.300 20.700 16.300Z" fill={fold} />
    <path d="M0 0 32.800 10.600 24.600 14.300Z" fill={wing} />
    <path d="M0 0 20.700 16.100 14.100 25.600Z" fill={shade} />
  </svg>
);

/** A folded paper plane in place of the mouse pointer. Touch, and devices without a fine pointer, never see it. */
export default function PlaneCursor() {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || !window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    const page = document.documentElement;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const body = el.querySelector<HTMLElement>('.cursor-body')!;
    const flecks = Array.from(el.querySelectorAll<HTMLElement>('.cursor-fleck'));
    const dots = Array.from(el.querySelectorAll<HTMLElement>('.cursor-dot'), (node, i) => ({ node, x: 0, y: 0, speed: 26 * 0.8 ** i }));
    let x = 0, y = 0, frame = 0, last = 0, shown = false, state = 'default';
    let target: Element | null = null;

    const trail = (now: number) => {
      const dt = Math.min(0.05, Math.max(0, now - last) / 1000), rest = state === 'link' ? CURL : CURVE;
      last = now;
      let moving = false;
      dots.forEach((dot, i) => {
        const dx = x + rest[i][0] - dot.x, dy = y + rest[i][1] - dot.y;
        const done = reduced || Math.abs(dx) + Math.abs(dy) < 0.1, ease = done ? 1 : 1 - Math.exp(-dt * dot.speed);
        dot.x += dx * ease;
        dot.y += dy * ease;
        moving ||= !done;
        dot.node.style.transform = `translate3d(${dot.x.toFixed(1)}px,${dot.y.toFixed(1)}px,0)`;
      });
      frame = moving ? requestAnimationFrame(trail) : 0;
    };
    const wake = () => { if (!frame) { last = performance.now(); frame = requestAnimationFrame(trail); } };
    const resolve = () => {
      const next = target?.closest('[data-cursor="view"]') ? 'view' : target?.closest('a,button,[data-link]') ? 'link' : sceneView ? 'view' : 'default';
      if (state === next) return;
      state = el.dataset.state = next;
      wake();
    };
    const show = (on: boolean) => {
      if (shown === on) return;
      shown = on;
      el.dataset.shown = String(on);
      page.toggleAttribute('data-plane', on);
    };
    // Modal dialogs live in the browser's top layer; re-entering it puts the plane back above them.
    const surface = () => {
      if (!el.showPopover) return;
      if (el.matches(':popover-open')) el.hidePopover();
      el.showPopover();
    };

    const onMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') { show(false); return; }
      x = e.clientX;
      y = e.clientY;
      if (!shown) {
        dots.forEach((dot, i) => { dot.x = x + CURVE[i][0]; dot.y = y + CURVE[i][1]; });
        show(true);
      }
      body.style.transform = `translate3d(${x}px,${y}px,0)`;
      wake();
    };
    const onOver = (e: PointerEvent) => { target = e.target as Element | null; resolve(); };
    const onDown = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      el.dataset.pressed = 'true';
      if (reduced) return;
      const from = state === 'view' ? 42 : 7;
      flecks.forEach((fleck, i) => {
        const at = (reach: number, size: number) => `translate3d(${e.clientX}px,${e.clientY}px,0) rotate(${FLECKS[i]}deg) translateX(${reach}px) scaleX(${size})`;
        fleck.animate([{ transform: at(from, 0.3), opacity: 1 }, { transform: at(from + 8, 1), opacity: 1, offset: 0.45 }, { transform: at(from + 15, 0.2), opacity: 0 }],
          { duration: 460, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' });
      });
    };
    const onUp = () => { el.dataset.pressed = 'false'; };
    const onLeave = () => show(false);

    surface();
    const dialogs = new MutationObserver(surface);
    dialogs.observe(document.body, { subtree: true, attributes: true, attributeFilter: ['open'] });
    onSceneChange = resolve;
    const options = { passive: true, capture: true };
    window.addEventListener('pointermove', onMove, options);
    window.addEventListener('pointerover', onOver, options);
    window.addEventListener('pointerdown', onDown, options);
    window.addEventListener('pointerup', onUp, options);
    window.addEventListener('pointercancel', onUp, options);
    page.addEventListener('pointerleave', onLeave);
    return () => {
      dialogs.disconnect();
      onSceneChange = null;
      cancelAnimationFrame(frame);
      window.removeEventListener('pointermove', onMove, options);
      window.removeEventListener('pointerover', onOver, options);
      window.removeEventListener('pointerdown', onDown, options);
      window.removeEventListener('pointerup', onUp, options);
      window.removeEventListener('pointercancel', onUp, options);
      page.removeEventListener('pointerleave', onLeave);
      page.removeAttribute('data-plane');
    };
  }, []);

  return (
    <div ref={ref} className="cursor" popover="manual" data-state="default" aria-hidden="true">
      <div className="cursor-trail">{CURVE.map((_, i) => <i key={i} className="cursor-dot" style={{ opacity: 1 - i * 0.115 }} />)}</div>
      <div className="cursor-body">
        <div className="cursor-plane">
          <Plane wing="#fff1de" shade="#fff6ea" fold="#cdb8ef" keel="#a98be0" />
          <Plane wing="#ff9583" shade="#ff8370" fold="#e8566a" keel="#a06fd0" />
        </div>
        <div className="cursor-note">
          <svg viewBox="-34 -34 68 68" width="68" height="68">
            <path d="M-33-31 0-29.500 32.500-32 30.500 0 33 30.500 0 29.500-32.500 31-30.500 0Z" fill="#fff1de" />
            <path d="M0 0 0-29.500 32.500-32ZM0 0 30.500 0 33 30.500ZM0 0 0 29.500-32.500 31ZM0 0-30.500 0-33-31Z" fill="#ecdcea" />
            <path d="M0-29.500V29.500M-30.500 0H30.500" stroke="#d9c4e6" strokeWidth="0.800" />
          </svg>
          <b>View</b>
        </div>
      </div>
      {FLECKS.map((angle) => <i key={angle} className="cursor-fleck" />)}
    </div>
  );
}
