'use client';

import { useState } from 'react';
import Image from 'next/image';
import { designs } from '@/lib/content';
import FlightPath from './flight-path';
import Lightbox from './lightbox';

export default function DesignWall() {
  const [index, setIndex] = useState<number | null>(null);
  return (
    <>
      <ul className="wall">
        {designs.map((d, i) => (
          <li key={d.id}>
            <button type="button" data-cursor="view" onClick={() => setIndex(i)}>
              <Image src={d.thumb} alt={`${d.title}, poster by Navnisha`} width={512} height={640} unoptimized loading={i < 8 ? 'eager' : 'lazy'} />
            </button>
          </li>
        ))}
      </ul>
      <FlightPath />
      <Lightbox index={index} onChange={setIndex} />
    </>
  );
}
