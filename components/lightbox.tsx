'use client';

import { memo, useEffect, useRef } from 'react';
import { designs } from '@/lib/content';

function Lightbox({ index, onChange }: { index: number | null; onChange: (index: number | null) => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const open = index !== null;
  const design = designs[index ?? 0];
  const step = (by: number) => onChange(((index ?? 0) + by + designs.length) % designs.length);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog ref={ref} className="lightbox" aria-label={design.title} data-lenis-prevent onClose={() => onChange(null)}
      onClick={(e) => { if (e.target === e.currentTarget) onChange(null); }}
      onKeyDown={(e) => { if (e.key === 'ArrowRight') step(1); if (e.key === 'ArrowLeft') step(-1); }}>
      {open && (
        <>
          {/* The thumbnail is already cached, so it holds the space while the full poster loads. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img key={design.id} src={design.full} alt={`${design.title}, poster by Navnisha`} width={1080} height={1350} style={{ backgroundImage: `url(${design.thumb})` }} />
          <div className="lightbox-bar">
            <p>{design.title}</p>
            <button type="button" onClick={() => step(-1)}>Previous</button>
            <button type="button" onClick={() => step(1)}>Next</button>
            <button type="button" onClick={() => onChange(null)}>Close</button>
          </div>
        </>
      )}
    </dialog>
  );
}

export default memo(Lightbox);
