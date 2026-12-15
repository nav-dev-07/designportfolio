'use client';

import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';

export type Stop = { label: string; /** Page offset the stop stands for. */ offset: () => number; go: () => void };
type Props = { stops?: readonly Stop[]; label?: string; hidden?: boolean; onSeek?: (top: number) => void; onJump?: (top: number) => void };

const WAVES = 5;
const clamp = (v: number) => Math.min(1, Math.max(0, v));
const swing = (width: number) => Math.max(2, (width - 16) / 2);
const bend = (f: number, width: number) => width / 2 + swing(width) * Math.sin(f * Math.PI * WAVES);
const scrollRange = () => Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
const jump = (top: number) => window.scrollTo(0, top);

/**
 * The page's scrollbar: a paper plane flying down a dotted route. Pointer-only and hidden from
 * assistive tech, because the page itself already scrolls by keyboard and the nav holds the links.
 */
export default function FlightPath({ stops = [], label, hidden = false, onSeek = jump, onJump = onSeek }: Props) {
  const root = useRef<HTMLDivElement>(null);
  const plane = useRef<HTMLDivElement>(null);
  const tag = useRef<HTMLSpanElement>(null);
  const flown = useRef<HTMLDivElement>(null);
  const flownInner = useRef<HTMLDivElement>(null);
  const stopsRef = useRef(stops);
  const grab = useRef<number | null>(null);
  const [layout, setLayout] = useState<{ width: number; height: number; clear: number; at: number[] }>({ width: 28, height: 0, clear: 0, at: [] });

  useEffect(() => { stopsRef.current = stops; }, [stops]);

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let frame = 0, last = 0, width = 28, height = 0, clear = 0, range = 1, at = 0, goal = 0, turn = 0, facing = 0, turnedAt = 0, quiet = 0;

    const draw = () => {
      const y = at * height, slope = (swing(width) * Math.PI * WAVES * Math.cos(at * Math.PI * WAVES)) / Math.max(1, height);
      const lean = Math.atan(slope) * (-180 / Math.PI);
      if (plane.current) plane.current.style.transform = `translate3d(${bend(at, width).toFixed(2)}px,${y.toFixed(2)}px,0) rotate(${(lean + turn).toFixed(2)}deg)`;
      if (tag.current) tag.current.style.transform = `translate3d(0,${y.toFixed(2)}px,0)`;
      // Labels open to the left, where the top bar is, so they wait until the plane is below it.
      const covered = String(y < clear);
      if (el.dataset.covered !== covered) el.dataset.covered = covered;
      // The flown part is uncovered by two opposite slides, so scrolling never repaints the line.
      if (flown.current) flown.current.style.transform = `translate3d(0,${(y - height).toFixed(2)}px,0)`;
      if (flownInner.current) flownInner.current.style.transform = `translate3d(0,${(height - y).toFixed(2)}px,0)`;
    };
    const step = (now: number) => {
      const dt = Math.min(0.05, Math.max(0, now - last) / 1000);
      last = now;
      at += (goal - at) * (reduced ? 1 : 1 - Math.exp(-dt * 16));
      turn += (facing - turn) * (reduced ? 1 : 1 - Math.exp(-dt * 9));
      const settled = Math.abs(goal - at) * height < 0.05 && Math.abs(facing - turn) < 0.1;
      if (settled) { at = goal; turn = facing; }
      draw();
      frame = settled ? 0 : requestAnimationFrame(step);
    };

    const onScroll = () => {
      const y = window.scrollY;
      goal = clamp(y / range);
      // Turn round for the trip back up, but ignore small wobbles.
      if (goal <= 0.001) { facing = 0; turnedAt = y; }
      else if (facing === 0 ? y > turnedAt : y < turnedAt) turnedAt = y;
      else if (Math.abs(y - turnedAt) > 60) { facing = facing === 0 ? 180 : 0; turnedAt = y; }
      if (!frame) { last = performance.now(); frame = requestAnimationFrame(step); }
      if (el.dataset.moving !== 'true') el.dataset.moving = 'true';
      window.clearTimeout(quiet);
      quiet = window.setTimeout(() => { el.dataset.moving = 'false'; }, 1100);
    };
    const measure = () => {
      width = el.clientWidth;
      height = el.clientHeight;
      const bar = document.querySelector('.bar');
      clear = bar ? Math.round(bar.getBoundingClientRect().bottom - el.getBoundingClientRect().top + 16) : 0;
      range = scrollRange();
      at = goal = clamp(window.scrollY / range);
      turnedAt = window.scrollY;
      const marks = stopsRef.current.map((s) => clamp(s.offset() / range));
      setLayout((old) => (old.width === width && old.height === height && old.clear === clear && old.at.length === marks.length && old.at.every((v, i) => Math.abs(v - marks[i]) < 1e-4) ? old : { width, height, clear, at: marks }));
      draw();
    };
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    observer.observe(document.body);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      observer.disconnect();
      window.removeEventListener('scroll', onScroll);
      window.clearTimeout(quiet);
      cancelAnimationFrame(frame);
    };
  }, []);

  const topAt = (e: ReactPointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    return clamp((e.clientY - box.top - (grab.current ?? 0)) / box.height) * scrollRange();
  };
  const onDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    const hit = e.target as Element;
    if (e.button !== 0 || hit.closest('button')) return;
    e.preventDefault();
    if (!plane.current?.contains(hit)) { onJump(topAt(e)); return; }
    const box = e.currentTarget.getBoundingClientRect();
    grab.current = e.clientY - box.top - clamp(window.scrollY / scrollRange()) * box.height;
    e.currentTarget.setPointerCapture(e.pointerId);
    e.currentTarget.dataset.held = 'true';
  };
  const onMove = (e: ReactPointerEvent<HTMLDivElement>) => { if (grab.current !== null) onSeek(topAt(e)); };
  const onUp = (e: ReactPointerEvent<HTMLDivElement>) => { grab.current = null; e.currentTarget.dataset.held = 'false'; };

  const { width, height, clear, at } = layout;
  const line = useMemo(() => (height ? `M${Array.from({ length: 81 }, (_, i) => `${bend(i / 80, width).toFixed(2)} ${((i / 80) * height).toFixed(2)}`).join('L')}` : undefined), [height, width]);
  const route = <svg width={width} height={height} viewBox={`0 0 ${width} ${height || 1}`}><path d={line} /></svg>;

  return (
    <div ref={root} className="flight" data-hidden={hidden} data-ui data-link aria-hidden="true"
      onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
      <div className="flight-ahead">{route}</div>
      <div className="flight-window"><div ref={flown} className="flight-flown"><div ref={flownInner}>{route}</div></div></div>
      {stops.map((s, i) => at[i] !== undefined && (
        <button key={s.label} type="button" tabIndex={-1} style={{ left: bend(at[i], width), top: at[i] * height }} onClick={s.go}>{at[i] * height >= clear && <span className="flight-tag">{s.label}</span>}</button>
      ))}
      {label && <span ref={tag} className="flight-now"><span className="flight-tag">{label}</span></span>}
      <div ref={plane} className="flight-plane">
        <svg viewBox="0 0 24 28" width="24" height="28">
          <path fill="#fff1de" d="M0 2 9.6 0 12 28Z" />
          <path fill="#ffdcc9" d="M24 2 14.4 0 12 28Z" />
          <path fill="#a78bd8" d="M9.6 0 12 4.5V28Z" />
          <path fill="#d3bdf5" d="M14.4 0 12 4.5V28Z" />
        </svg>
      </div>
    </div>
  );
}
