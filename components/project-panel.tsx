'use client';

import { memo, useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import { projects } from '@/lib/content';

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
        {/* Clicking the scene or pressing Escape closes the panel; screen readers get a button for it. */}
        <button type="button" className="sr-only" onClick={() => onChange(null)}>Close</button>
      </div>
    </aside>
  );
}

export default memo(ProjectPanel);
