'use client';

import { memo, useImperativeHandle, useRef, type Ref } from 'react';
import { projects } from '@/lib/content';
import { FRAME_PLAN, HALL_PLAN, halfWidth } from '@/lib/world/plan';

export type MinimapHandle = { move: (x: number, z: number) => void };

// The hall runs along -z; lay it on its side so it reads left to right.
const u = (z: number) => HALL_PLAN.start - z;
const zs = Array.from({ length: 69 }, (_, i) => HALL_PLAN.start - i * 2);
const edge = (z: number, side: number) => `${u(z)} ${(side * halfWidth(z)).toFixed(2)}`;
const outline = `M${zs.map((z) => edge(z, -1)).join('L')}L${[...zs].reverse().map((z) => edge(z, 1)).join('L')}Z`;

function Minimap({ ref, visible, active, onPick }: { ref: Ref<MinimapHandle>; visible: boolean; active: number; onPick: (i: number) => void }) {
  const dot = useRef<SVGCircleElement>(null);
  useImperativeHandle(ref, () => ({
    move: (x, z) => dot.current?.setAttribute('transform', `translate(${u(Math.min(HALL_PLAN.start, Math.max(HALL_PLAN.end, z))).toFixed(2)} ${x.toFixed(2)})`),
  }), []);

  return (
    <nav className="minimap" data-visible={visible} data-ui aria-label="Gallery plan" inert={!visible}>
      <div>
        <svg viewBox="-2 -15 140 30" aria-hidden="true">
          <path d={outline} />
          <circle ref={dot} r="2.8" />
        </svg>
        {FRAME_PLAN.map(({ z, side }, i) => (
          <button key={z} type="button" aria-label={`Go to ${projects[i].title}`} aria-current={active === i ? 'true' : undefined} onClick={() => onPick(i)}
            style={{ left: `${(((u(z) + 2) / 140) * 100).toFixed(2)}%`, top: `${(((side * halfWidth(z) + 15) / 30) * 100).toFixed(2)}%` }} />
        ))}
      </div>
    </nav>
  );
}

export default memo(Minimap);
