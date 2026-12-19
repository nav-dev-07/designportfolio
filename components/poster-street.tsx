'use client';

import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import Lenis from 'lenis';
import { designs } from '@/lib/content';
import { planFor, type Plan } from '@/lib/street/plan';
import type { Street } from '@/lib/street/street';
import FlightPath from './flight-path';
import Lightbox from './lightbox';
import { setSceneView } from './plane-cursor';

const COUNT = designs.length;
const WIDE = planFor(COUNT, 1.6);
/** How much scrolling it takes to walk past one line, in screen heights. Matches .street-walk in globals.css. */
const PACE = 0.95;

/** Scrolling slows down in front of each line, so the posters there can be looked at. */
const stroll = (s: number) => {
  const i = Math.floor(s), f = s - i;
  return i + f * 0.22 + f * f * f * (f * (f * 6 - 15) + 10) * 0.78;
};

/** All the posters, hung across a street that you walk down by scrolling. Without WebGL they are a plain grid. */
export default function PosterStreet() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streetRef = useRef<Street | null>(null);
  const lenisRef = useRef<Lenis | null>(null);
  const planRef = useRef<Plan>(WIDE);
  const openRef = useRef<number | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'flat'>('loading');
  const [{ lines, perLine }, setPlan] = useState(WIDE);
  const [line, setLine] = useState(0);
  const [walking, setWalking] = useState(false);
  const [pointed, setPointed] = useState(-1);
  const [open, setOpen] = useState<number | null>(null);

  const point = useCallback((index: number) => {
    streetRef.current?.hover(index);
    setPointed(index);
  }, []);

  const walkTo = useCallback((index: number, immediate = false) => {
    if (!streetRef.current) return;
    const top = Math.floor(index / planRef.current.perLine) * PACE * window.innerHeight;
    if (lenisRef.current) lenisRef.current.scrollTo(top, immediate ? { immediate: true, force: true } : { duration: 1.1, force: true });
    else window.scrollTo(0, top);
  }, []);

  const show = useCallback((index: number | null) => {
    // Paging through the viewer walks along behind it, so closing it leaves you in front of that poster.
    if (index !== null && openRef.current !== null) walkTo(index, true);
    openRef.current = index;
    setSceneView(false);
    setOpen(index);
    if (index === null) lenisRef.current?.start();
    else lenisRef.current?.stop();
  }, [walkTo]);

  const seek = useCallback((top: number) => {
    if (lenisRef.current) lenisRef.current.scrollTo(top, { lerp: 0.16, force: true });
    else window.scrollTo(0, top);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const lenis = reduced ? null : new Lenis({ lerp: 0.1, wheelMultiplier: 0.9, autoRaf: true });
    lenisRef.current = lenis;
    let alive = true, street: Street | null = null, pointer: PointerEvent | null = null, hoverAt = 0, rest = 0, height = window.innerHeight;

    const paint = () => {
      const walk = stroll(Math.min(planRef.current.lines, Math.max(0, window.scrollY / (PACE * height))));
      street?.setProgress(walk);
      setLine(Math.round(walk));
      setWalking(walk > 0.06);
      // The posters slide under a still pointer, so look again once they have come to rest.
      if (!pointer) return;
      window.clearTimeout(rest);
      rest = window.setTimeout(look, 240);
    };
    const norm = (e: MouseEvent): [number, number] => [(e.clientX / window.innerWidth) * 2 - 1, 1 - (e.clientY / window.innerHeight) * 2];
    const ui = (e: Event) => (e.target as Element | null)?.closest?.('a,button,dialog,[data-ui]');
    const look = () => {
      if (!street || !pointer) return;
      const hit = ui(pointer) || openRef.current !== null ? -1 : street.pick(...norm(pointer));
      point(hit);
      setSceneView(hit >= 0);
    };
    const onMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      pointer = e;
      street?.setPointer(...norm(e));
      if (e.timeStamp - hoverAt < 50) return;
      hoverAt = e.timeStamp;
      look();
    };
    const onClick = (e: MouseEvent) => {
      if (!street || ui(e) || openRef.current !== null) return;
      const hit = street.pick(...norm(e));
      if (hit >= 0) show(hit);
    };

    const raise = async () => {
      try {
        const { Street: Engine } = await import('@/lib/street/street');
        if (!alive) return;
        const plan = planFor(COUNT, window.innerWidth / window.innerHeight);
        planRef.current = plan;
        setPlan(plan);
        street?.dispose();
        street = new Engine(canvas, { designs: designs.map((d) => d.thumb), plan, reduced, onReady: () => { if (alive) setState('ready'); } });
        streetRef.current = street;
        if (process.env.NODE_ENV !== 'production') Object.assign(window, { __street: street });
        paint();
      } catch (error) {
        console.error('3D street unavailable, showing the posters as a grid.', error);
        if (!alive) return;
        streetRef.current = street = null;
        setState('flat');
      }
    };
    const onResize = () => {
      // Phones resize as their address bar slides away; only a real change of shape re-hangs the posters.
      const next = planFor(COUNT, window.innerWidth / window.innerHeight);
      height = window.innerHeight;
      if (street && next.perLine !== planRef.current.perLine) { setState('loading'); void raise(); return; }
      street?.resize();
      paint();
    };
    window.addEventListener('scroll', paint, { passive: true });
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('click', onClick);
    window.addEventListener('resize', onResize);
    void raise();

    return () => {
      alive = false;
      window.clearTimeout(rest);
      window.removeEventListener('scroll', paint);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('click', onClick);
      window.removeEventListener('resize', onResize);
      setSceneView(false);
      lenis?.destroy();
      lenisRef.current = null;
      street?.dispose();
      streetRef.current = null;
      openRef.current = null;
      setOpen(null);
      setState('loading');
    };
  }, [point, show]);

  const done = line >= lines;
  const from = line * perLine + 1, to = Math.min(COUNT, from + perLine - 1);
  const note = pointed >= 0 ? designs[pointed].title
    : !walking ? `${COUNT} posters. Scroll to walk the street.`
      : from === to ? `${from} of ${COUNT}` : `${from} to ${to} of ${COUNT}`;

  return (
    <main className="street" data-state={state} data-at={done ? 'end' : walking ? 'middle' : 'start'} style={{ '--lines': lines } as CSSProperties}>
      <canvas ref={canvasRef} className="street-stage" aria-hidden="true" />
      <Link className="street-back" href="/#designs">Back to the tower</Link>
      <h1>Graphic designs</h1>
      <p className="street-note" aria-hidden={done}>{note}</p>

      {/* The street shows these as paper on a line; this list is how keyboards and screen readers reach them. */}
      <ul className="wall">
        {designs.map((d, i) => (
          <li key={d.id}>
            <button type="button" data-cursor="view" onClick={() => show(i)} onBlur={() => point(-1)}
              onFocus={(e) => { if (e.target.matches(':focus-visible')) { walkTo(i); point(i); } }}>
              <Image src={d.thumb} alt={`${d.title}, poster by Navnisha`} width={512} height={640} unoptimized loading="lazy" />
            </button>
          </li>
        ))}
      </ul>

      <div className="street-end" inert={!done || state !== 'ready'}>
        <p>That’s all {COUNT}.</p>
        <Link className="button" href="/#contact">Say hello</Link>
      </div>
      <div className="street-walk" aria-hidden="true" />
      <FlightPath onSeek={seek} />
      <Lightbox index={open} onChange={show} />
    </main>
  );
}
