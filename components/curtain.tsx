'use client';

import { memo } from 'react';

/**
 * Runs while the page is still arriving, so the book opens straight away instead of after the 3D city has loaded.
 * The intro plays once per visit, and only from the top: links into the page go straight there. ?intro plays it again.
 */
const START = `(()=>{const d=document.documentElement,v=document.getElementById('film'),a=innerWidth/innerHeight,s=a<.85?'tall':a<1.58?'mid':'wide';let seen=null;
try{seen=sessionStorage.getItem('intro')}catch{}
const play=!matchMedia('(prefers-reduced-motion: reduce)').matches&&(/[?&]intro\\b/.test(location.search)||(!location.hash&&!seen));
d.dataset.shape=s;d.dataset.opening=play?'play':'still';
if(play){v.muted=true;v.src='/intro/'+s+'.mp4';v.play().catch(()=>{d.dataset.film='blocked'})}})()`;

/** The film of the book opening, over stills of its first and last frames. Covers the page until the city is ready. */
const Curtain = memo(function Curtain() {
  return (
    <div className="curtain" aria-hidden="true">
      <video id="film" muted playsInline preload="auto" disablePictureInPicture suppressHydrationWarning />
      <i />
      <script type={typeof window === 'undefined' ? 'text/javascript' : 'text/plain'} suppressHydrationWarning dangerouslySetInnerHTML={{ __html: START }} />
    </div>
  );
});
export default Curtain;

export type Shape = 'tall' | 'mid' | 'wide';

/** Whether this visit opens with the film, and a promise for when it has finished. */
export function opening(): { shape: Shape; film: Promise<void> } | null {
  const { dataset } = document.documentElement, film = document.getElementById('film') as HTMLVideoElement | null;
  if (dataset.opening !== 'play' || !film) return null;
  const done = new Promise<void>((resolve) => {
    if (film.ended || film.error || dataset.film === 'blocked') { resolve(); return; }
    for (const type of ['ended', 'error']) film.addEventListener(type, () => resolve(), { once: true });
    // A film that can't play, on a phone saving its battery for instance, must never hold up the page.
    let last = -1;
    const watch = setInterval(() => {
      if (film.ended || film.currentTime === last || dataset.film === 'blocked') { clearInterval(watch); resolve(); }
      last = film.currentTime;
    }, 2500);
  });
  return { shape: (dataset.shape ?? 'wide') as Shape, film: done };
}

/** Brings the interface back, and leaves a still, not the film, for coming back to this page later. */
export function openingOver() { document.documentElement.dataset.opening = 'still'; }

export function rememberOpening() {
  try { sessionStorage.setItem('intro', 'seen'); } catch { /* Private windows can refuse; it then plays next time too. */ }
}
