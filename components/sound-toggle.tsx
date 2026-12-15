'use client';

import { useEffect, useRef, useState } from 'react';

const LEVEL = 0.45;

/** Off until asked for; the track only downloads on the first press. */
export default function SoundToggle() {
  const audio = useRef<HTMLAudioElement | null>(null);
  const fade = useRef(0);
  const [on, setOn] = useState(false);

  useEffect(() => () => { cancelAnimationFrame(fade.current); audio.current?.pause(); }, []);

  const toggle = () => {
    const next = !on, goal = next ? LEVEL : 0;
    const el = (audio.current ??= Object.assign(new Audio('/audio/score.mp3'), { loop: true, volume: 0 }));
    setOn(next);
    if (next) el.play().catch(() => setOn(false));
    cancelAnimationFrame(fade.current);
    const ramp = () => {
      const gap = goal - el.volume;
      el.volume = Math.min(1, Math.max(0, el.volume + Math.sign(gap) * Math.min(0.008, Math.abs(gap))));
      if (Math.abs(goal - el.volume) > 0.001) fade.current = requestAnimationFrame(ramp);
      else if (!next) el.pause();
    };
    ramp();
  };

  return <button type="button" className="sound" aria-pressed={on} onClick={toggle}>{on ? 'Sound on' : 'Sound off'}</button>;
}
