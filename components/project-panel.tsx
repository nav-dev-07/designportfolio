'use client';

import { memo, useEffect, useRef, useState } from 'react';
import { projects } from '@/lib/content';

function ProjectPanel({ index, onChange }: { index: number | null; onChange: (index: number | null) => void }) {
  const ref = useRef<HTMLElement>(null);
  const open = index !== null;
  // Keep showing the last project while the panel slides away.
  const [shown, setShown] = useState(0);
  if (index !== null && index !== shown) setShown(index);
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
        <h2>{project.title}</h2>
        <p>{project.description}</p>
        <p className="panel-about">{project.about}</p>
        <a className="button solid" href={project.link} target="_blank" rel="noopener noreferrer">Visit the site</a>
        <p className="sr-only">On the wall: {project.alt}</p>
      </div>
      <div className="panel-foot">
        <button type="button" onClick={() => step(-1)}>Previous</button>
        <button type="button" onClick={() => step(1)}>Next</button>
        <button type="button" onClick={() => onChange(null)}>Close</button>
      </div>
    </aside>
  );
}

export default memo(ProjectPanel);
