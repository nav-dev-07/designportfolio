'use client';

import { memo, useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import { projects } from '@/lib/content';

/** On phones the panel is a sheet that can be pulled down to close it. Returns a clean-up. */
function dragToClose(panel: HTMLElement, close: () => void) {
  let from: { x: number; y: number } | null = null, pulled = 0, began = 0;

  const release = (closing: boolean) => {
    from = null;
    // Hand the sheet back to the stylesheet, which slides it home or away from wherever it was let go.
    panel.style.transition = panel.style.transform = '';
    if (closing) close();
  };
  const onStart = (e: TouchEvent) => {
    if (from) release(false);
    if (e.touches.length > 1 || !window.matchMedia('(max-width: 800px), (max-aspect-ratio: 85/100)').matches) return;
    const { clientX: x, clientY: y } = e.touches[0];
    from = { x, y };
    pulled = 0;
    began = e.timeStamp;
  };
  const onMove = (e: TouchEvent) => {
    if (!from) return;
    const { clientX: x, clientY: y } = e.touches[0], down = y - from.y;
    if (!pulled) {
      if (!down && x === from.x) return;
      // Sideways, upwards, or text that is itself scrolled down: not a pull.
      const body = panel.querySelector('.panel-body');
      if (down <= Math.abs(x - from.x) || (body && body.scrollTop > 0) || !e.cancelable) { from = null; return; }
    }
    if (e.cancelable) e.preventDefault();
    pulled = Math.max(0.01, down);
    panel.style.transition = 'none';
    panel.style.transform = `translateY(${pulled}px)`;
  };
  const onEnd = (e: TouchEvent) => {
    if (!from || !pulled) { from = null; return; }
    // A long pull closes it, and so does a quick flick.
    const flicked = pulled > 24 && pulled / (e.timeStamp - began) > 0.3;
    release(pulled > Math.min(130, panel.offsetHeight * 0.25) || flicked);
  };
  const onCancel = () => { if (from) release(false); };

  panel.addEventListener('touchstart', onStart, { passive: true });
  panel.addEventListener('touchmove', onMove, { passive: false });
  panel.addEventListener('touchend', onEnd);
  panel.addEventListener('touchcancel', onCancel);
  return () => {
    panel.removeEventListener('touchstart', onStart);
    panel.removeEventListener('touchmove', onMove);
    panel.removeEventListener('touchend', onEnd);
    panel.removeEventListener('touchcancel', onCancel);
    panel.style.transition = panel.style.transform = '';
  };
}

/** `near` is the painting the visitor is standing at, so its mockup is loaded before they open it. */
function ProjectPanel({ index, near, onChange }: { index: number | null; near: number; onChange: (index: number | null) => void }) {
  const ref = useRef<HTMLElement>(null);
  const open = index !== null;
  // Keep showing the last project while the panel slides away.
  const [shown, setShown] = useState(0);
  const next = index ?? (near < 0 ? shown : near);
  if (next !== shown) setShown(next);
  const project = projects[shown];
  const step = (by: number) => onChange((shown + by + projects.length) % projects.length);

  useEffect(() => {
    if (open) ref.current?.focus({ preventScroll: true });
  }, [open]);

  useEffect(() => {
    if (open && ref.current) return dragToClose(ref.current, () => onChange(null));
  }, [open, onChange]);

  useEffect(() => {
    if (index === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onChange(null);
      if (e.key === 'ArrowRight') onChange((index + 1) % projects.length);
      if (e.key === 'ArrowLeft') onChange((index + projects.length - 1) % projects.length);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [index, onChange]);

  return (
    <aside ref={ref} className="panel" data-open={open} data-ui data-lenis-prevent role="dialog" aria-label={project.title} tabIndex={-1} inert={!open}>
      <div key={project.slug} className="panel-body">
        <Image className="panel-mockup" src={project.mockup} alt={`The ${project.title} website on a laptop and a phone`} width={1672} height={941} loading={open || near >= 0 ? 'eager' : 'lazy'} unoptimized />
        <h2>{project.title}</h2>
        <p>{project.description}</p>
        <p className="panel-about">{project.about}</p>
        <p className="sr-only">On the wall: {project.alt}</p>
      </div>
      <div className="panel-foot">
        <button type="button" onClick={() => step(-1)}>Previous</button>
        <button type="button" onClick={() => step(1)}>Next</button>
        <a className="button solid" href={project.link} target="_blank" rel="noopener noreferrer">Visit the site</a>
        {/* Clicking the scene, pulling the sheet down or pressing Escape closes the panel; screen readers get a button for it. */}
        <button type="button" className="sr-only" onClick={() => onChange(null)}>Close</button>
      </div>
    </aside>
  );
}

export default memo(ProjectPanel);
