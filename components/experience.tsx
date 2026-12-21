'use client';

import { memo, startTransition, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import Lenis from 'lenis';
import { chapters, contact, designs, person, projects, skills } from '@/lib/content';
import { ABOUT_WINDOW, ARRIVE, DESIGNS_WINDOW, MAKE_WINDOW, SKILLS_WINDOW, WORK_STOP_STEP, WORK_STOPS } from '@/lib/world/route';
import type { World } from '@/lib/world/world';
import Curtain, { opening, openingOver, rememberOpening } from './curtain';
import FlightPath from './flight-path';
import Lightbox from './lightbox';
import Minimap, { type MinimapHandle } from './minimap';
import { setSceneView } from './plane-cursor';
import ProjectPanel from './project-panel';
import SoundToggle from './sound-toggle';

const LAST = chapters.length - 1;
const WORK = chapters.findIndex((c) => c.id === 'work');
const DESIGNS = WORK - 1;
const clamp = (v: number) => Math.min(1, Math.max(0, v));

/** Words brighten one by one as --p (0 to 1) climbs. */
const Reveal = memo(function Reveal({ text }: { text: string }) {
  const words = text.split(' ');
  return words.map((word, i) => (
    <span key={i} className="word" style={{ '--i': (i / words.length).toFixed(3) } as CSSProperties}>{word} </span>
  ));
});

const Roles = memo(function Roles() {
  const [index, setIndex] = useState(0);
  const count = person.roles.length;
  useEffect(() => {
    const id = setInterval(() => setIndex((i) => (i + 1) % count), 2600);
    return () => clearInterval(id);
  }, [count]);
  return (
    <div className="roles">
      <p className="sr-only">{person.roles.join(', ')}</p>
      {person.roles.map((role, i) => (
        <p key={role} aria-hidden="true" data-state={i === index ? 'on' : i === (index + count - 1) % count ? 'off' : 'next'}>{role}</p>
      ))}
    </div>
  );
});

export default function Experience() {
  const rootRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const worldRef = useRef<World | null>(null);
  const lenisRef = useRef<Lenis | null>(null);
  const mapRef = useRef<MinimapHandle>(null);
  const progressRef = useRef(0);
  const sections = useRef<HTMLElement[]>([]);
  /** Where each chapter starts and how long it is, remeasured only when the page changes size. */
  const bounds = useRef<{ top: number; height: number }[]>([]);
  const projectRef = useRef<number | null>(null);
  const designRef = useRef<number | null>(null);
  const [ready, setReady] = useState(false);
  const [flat, setFlat] = useState(false);
  const [intro, setIntro] = useState(false);
  const [chapter, setChapter] = useState(0);
  const [stop, setStop] = useState(-1);
  const [menu, setMenu] = useState(false);
  const [project, setProject] = useState<number | null>(null);
  const [design, setDesign] = useState<number | null>(null);

  /** Scroll offset for a point inside a chapter; the last chapter ends when the page does. */
  const scrollFor = useCallback((index: number, local: number) => {
    const b = bounds.current[index];
    return b ? b.top + local * (b.height - (index === LAST ? window.innerHeight : 0)) : 0;
  }, []);

  const measure = useCallback((y = window.scrollY) => {
    for (let i = LAST; i >= 0; i--) {
      const b = bounds.current[i];
      if (!b || y < b.top - 0.5) continue;
      const length = b.height - (i === LAST ? window.innerHeight : 0);
      return i + Math.min(i === LAST ? 1 : 0.99999, Math.max(0, y - b.top) / Math.max(1, length));
    }
    return 0;
  }, []);

  const goTo = useCallback((index: number, local: number) => {
    setMenu(false);
    const world = worldRef.current, lenis = lenisRef.current;
    if (!world) { sections.current[index]?.scrollIntoView(); return; }
    const top = scrollFor(index, local), distance = Math.abs(index + local - progressRef.current);
    if (distance > 0.75 || !lenis) {
      world.cutTo(() => {
        if (lenis) lenis.scrollTo(top, { immediate: true, force: true });
        else window.scrollTo(0, top);
        world.snap(index + local);
      });
    } else lenis.scrollTo(top, { duration: 1.8, force: true });
  }, [scrollFor]);

  const stops = useMemo(() => chapters.map(({ id, label }, i) => ({ label, offset: () => scrollFor(i, ARRIVE[id]), go: () => goTo(i, ARRIVE[id]) })), [goTo, scrollFor]);
  const pickStop = useCallback((i: number) => goTo(WORK, WORK_STOPS[i]), [goTo]);
  const seek = useCallback((top: number) => {
    if (lenisRef.current) lenisRef.current.scrollTo(top, { lerp: 0.16, force: true });
    else window.scrollTo(0, top);
  }, []);
  const jumpTo = useCallback((top: number) => {
    if (!worldRef.current) { window.scrollTo(0, top); return; }
    const t = measure(top), index = Math.min(LAST, Math.floor(t));
    goTo(index, t - index);
  }, [goTo, measure]);

  const openProject = useCallback((index: number | null) => {
    const closing = projectRef.current;
    projectRef.current = index;
    setSceneView(false);
    setProject(index);
    worldRef.current?.focusProject(index);
    const lenis = lenisRef.current;
    if (index === null) {
      lenis?.start();
      if (closing !== null) document.getElementById(`open-${projects[closing].slug}`)?.focus({ preventScroll: true });
      return;
    }
    const top = scrollFor(WORK, WORK_STOPS[index]);
    if (lenis) {
      lenis.start();
      lenis.scrollTo(top, { duration: 1.2, force: true, onComplete: () => { if (projectRef.current !== null) lenis.stop(); } });
    } else window.scrollTo(0, top);
  }, [scrollFor]);

  const openDesign = useCallback((index: number | null) => {
    designRef.current = index;
    setSceneView(false);
    setDesign(index);
    if (index === null) lenisRef.current?.start();
    else lenisRef.current?.stop();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current, root = rootRef.current;
    if (!canvas || !root) return;
    sections.current = Array.from(root.querySelectorAll<HTMLElement>('[data-chapter]'));
    const survey = () => { bounds.current = sections.current.map((el) => ({ top: el.offsetTop, height: el.offsetHeight })); };
    survey();
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let alive = true, frame = 0, world: World | null = null;
    let pointer: PointerEvent | null = null, restTimer = 0;
    const lenis = reduced ? null : new Lenis({ lerp: 0.1, wheelMultiplier: 0.9, autoRaf: true });
    lenisRef.current = lenis;

    const opens = opening();
    if (opens) window.scrollTo(0, 0);
    const skip = () => world?.skipIntro();
    const SKIPS = ['wheel', 'touchmove', 'keydown', 'pointerdown'] as const;
    const endIntro = () => {
      for (const type of SKIPS) window.removeEventListener(type, skip);
      lenis?.start();
      openingOver();
      if (alive) setIntro(false);
    };

    const windows: [number, [number, number]][] = [[0, [0, 0.2]], [1, ABOUT_WINDOW], [2, MAKE_WINDOW], [3, SKILLS_WINDOW], [DESIGNS, DESIGNS_WINDOW], [LAST, [0.7, 1.01]]];
    let shown = [-1, -1];
    const last: string[] = [];
    const paint = () => {
      const t = measure(), index = Math.min(LAST, Math.floor(t)), local = t - index;
      progressRef.current = t;
      world?.setProgress(t);
      const atStop = index === WORK ? WORK_STOPS.findIndex((s) => Math.abs(local - s) < WORK_STOP_STEP * 0.36) : -1;
      // Only when something changed, and never ahead of the frame being drawn.
      if (index !== shown[0] || atStop !== shown[1]) {
        shown = [index, atStop];
        startTransition(() => { setChapter(index); setStop(atStop); });
      }
      for (const [i, [from, to]] of windows) {
        const el = sections.current[i], l = t - i;
        const on = l >= from && l <= to, p = clamp((l - from) / (to - from)).toFixed(4);
        // Chapters off screen hold still, so they cost nothing while others scroll by.
        if (last[i] === on + p) continue;
        last[i] = on + p;
        el?.classList.toggle('is-on', on);
        el?.style.setProperty('--p', p);
      }
      const tone = t > WORK - 0.07 && t < WORK + 0.94 ? 'ink' : 'cream';
      if (root.dataset.tone !== tone) root.dataset.tone = tone;
      // The scene slides under a still pointer, so look again once it has come to rest.
      if (!pointer) return;
      setSceneView(false);
      window.clearTimeout(restTimer);
      restTimer = window.setTimeout(() => { if (pointer) hover(pointer); }, 260);
    };

    const ui = (e: Event) => (e.target as Element | null)?.closest?.('a,button,dialog,[data-ui]');
    const norm = (e: MouseEvent): [number, number] => [(e.clientX / window.innerWidth) * 2 - 1, 1 - (e.clientY / window.innerHeight) * 2];
    let hoverAt = 0;
    const hover = (e: PointerEvent) => {
      if (!world) return;
      const hit = ui(e) || projectRef.current !== null || designRef.current !== null ? null : world.pick(...norm(e));
      world.hoverDesign(hit?.kind === 'design' ? hit.index : -1);
      root.style.cursor = hit ? 'pointer' : '';
      setSceneView(hit !== null);
    };
    const onMove = (e: PointerEvent) => {
      if (!world || e.pointerType === 'touch') return;
      world.setPointer(...norm(e));
      pointer = e;
      if (e.timeStamp - hoverAt < 50) return;
      hoverAt = e.timeStamp;
      hover(e);
    };
    const onClick = (e: MouseEvent) => {
      if (!world || ui(e) || designRef.current !== null) return;
      if (projectRef.current !== null) { openProject(null); return; }
      const hit = world.pick(...norm(e));
      if (hit?.kind === 'design') openDesign(hit.index);
      else if (hit) openProject(hit.index);
    };
    // Tabbing into a chapter flies the camera there, so focus is never off-screen.
    const onFocus = (e: FocusEvent) => {
      const el = e.target as HTMLElement, i = sections.current.findIndex((section) => section.contains(el));
      if (!world || i < 0 || i === WORK || !el.matches(':focus-visible')) return;
      const local = ARRIVE[chapters[i].id];
      if (Math.abs(progressRef.current - i - local) > 0.3) goTo(i, local);
    };
    const onResize = () => { survey(); world?.resize(); paint(); };
    // Without the 3D scene, chapters grow as their pictures load.
    const growth = new ResizeObserver(survey);
    growth.observe(root);
    window.addEventListener('scroll', paint, { passive: true });
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('click', onClick);
    root.addEventListener('focusin', onFocus);
    window.addEventListener('resize', onResize);

    const start = async () => {
      try {
        const [{ World: Engine }] = await Promise.all([import('@/lib/world/world'), document.fonts.ready]);
        if (!alive) return;
        world = new Engine(canvas, {
          designs: designs.map((d) => d.thumb), projects: projects.map((p) => p.image), photo: '/me/navnisha-portrait.webp', reduced,
          intro: opens,
          onReady: () => {
            if (!alive) return;
            if (opens) {
              rememberOpening();
              lenis?.stop();
              setIntro(true);
              for (const type of SKIPS) window.addEventListener(type, skip, { passive: true });
            }
            setReady(true);
          },
          onIntroEnd: endIntro,
        });
        worldRef.current = world;
        if (process.env.NODE_ENV !== 'production') Object.assign(window, { __world: world });
        const hash = window.location.hash.slice(1), index = chapters.findIndex((c) => c.id === hash);
        if (index > 0) window.scrollTo(0, scrollFor(index, ARRIVE[hash]));
        paint();
        world.snap(progressRef.current);
        const follow = () => {
          frame = requestAnimationFrame(follow);
          if (world && world.current > WORK - 0.1 && world.current < WORK + 1.1) mapRef.current?.move(world.eye.x, world.eye.z);
        };
        follow();
      } catch (error) {
        console.error('3D scene unavailable, showing the page without it.', error);
        if (!alive) return;
        openingOver();
        lenis?.destroy();
        lenisRef.current = null;
        setFlat(true);
        setReady(true);
      }
    };
    void start();

    return () => {
      alive = false;
      cancelAnimationFrame(frame);
      growth.disconnect();
      for (const type of SKIPS) window.removeEventListener(type, skip);
      window.clearTimeout(restTimer);
      setSceneView(false);
      window.removeEventListener('scroll', paint);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('click', onClick);
      root.removeEventListener('focusin', onFocus);
      window.removeEventListener('resize', onResize);
      lenis?.destroy();
      lenisRef.current = null;
      world?.dispose();
      worldRef.current = null;
    };
  }, [goTo, measure, openDesign, openProject, scrollFor]);

  useEffect(() => {
    if (!menu) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setMenu(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [menu]);

  return (
    <div ref={rootRef} className="experience" data-ready={ready} data-flat={flat} data-intro={intro} data-tone="cream">
      <canvas ref={canvasRef} className="stage" aria-hidden="true" />
      <Curtain />

      <header className="bar">
        <a className="mark" href="#top" onClick={(e) => { e.preventDefault(); history.replaceState(null, '', window.location.pathname); goTo(0, 0); }}>Navnisha</a>
        <nav id="site-nav" className="nav" data-open={menu} aria-label="Main">
          {chapters.map(({ id, label }, i) => i > 0 && id !== 'make' && (
            <a key={id} href={`#${id}`} aria-current={chapter === i ? 'true' : undefined}
              onClick={(e) => { e.preventDefault(); history.replaceState(null, '', `#${id}`); goTo(i, ARRIVE[id]); }}>
              {label}
            </a>
          ))}
        </nav>
        <SoundToggle />
        <button type="button" className="menu-button" aria-expanded={menu} aria-controls="site-nav" onClick={() => setMenu((v) => !v)}>{menu ? 'Close' : 'Menu'}</button>
      </header>

      <main>
        <section id="top" data-chapter="top" aria-labelledby="name">
          <div className="layer hero">
            <h1 id="name" className="sr-only">{person.name}</h1>
            <Roles />
            <p className="cue">Scroll to fly in</p>
          </div>
        </section>

        <section id="about" data-chapter="about" aria-label="About">
          <div className="layer about">
            <Image className="flat-only" src="/me/navnisha-portrait.webp" alt="Navnisha smiling with their head tilted, in a black dress with a gold chain belt" width={846} height={1100} />
            <p className="statement"><Reveal text={person.intro} /></p>
          </div>
        </section>

        <section id="make" data-chapter="make" aria-label="What I do">
          <div className="layer make">
            <p className="statement"><Reveal text={person.services} /></p>
          </div>
        </section>

        <section id="skills" data-chapter="skills" aria-labelledby="skills-title">
          <div className="layer skills">
            <div className="caption"><h2 id="skills-title">Skills</h2></div>
            {/* The balloons carry these words; this copy is for screen readers and browsers without 3D. */}
            <dl className="skill-list">
              {skills.map(({ title, items }) => <div key={title}><dt>{title}</dt><dd>{items.join(', ')}</dd></div>)}
            </dl>
          </div>
        </section>

        <section id="designs" data-chapter="designs" aria-labelledby="designs-title">
          <div className="layer designs">
            <div className="caption">
              <h2 id="designs-title">Graphic designs</h2>
              <p>{designs.length} posters, wound up the tower. Pick any one to see it full size.</p>
              <Link className="button" href="/designs">See all {designs.length}</Link>
            </div>
          </div>
        </section>

        <section id="work" data-chapter="work" aria-labelledby="work-title">
          <h2 id="work-title" className="sr-only">Work</h2>
          {projects.map((p, i) => (
            <article key={p.slug} className={`layer work${stop === i && project === null ? ' is-on' : ''}`} data-side={i % 2 ? 'right' : 'left'}>
              <Image className="flat-only" src={p.image} alt={p.alt} width={1600} height={900} />
              <div className="caption">
                <h3>{p.title}</h3>
                <p>{p.description}</p>
                {flat ? <a className="button" href={p.link} target="_blank" rel="noopener noreferrer">Visit the site</a> : (
                  <button id={`open-${p.slug}`} type="button" className="button" onClick={() => openProject(i)}
                    onFocus={(e) => { if (e.target.matches(':focus-visible') && stop !== i) goTo(WORK, WORK_STOPS[i]); }}>
                    Look closer<span className="sr-only"> at {p.title}</span>
                  </button>
                )}
              </div>
            </article>
          ))}
        </section>

        <section id="contact" data-chapter="contact" aria-labelledby="contact-title">
          <div className="layer contact">
            <h2 id="contact-title">Good design starts with hello.</h2>
            <div className="mails">
              <a href={`mailto:${contact.workMail}`}>{contact.workMail}</a>
              <a href={`mailto:${contact.uniMail}`}>{contact.uniMail}</a>
            </div>
            <ul className="socials">
              {contact.socials.map((s) => <li key={s.label}><a href={s.href} target="_blank" rel="noopener noreferrer">{s.label}</a></li>)}
            </ul>
          </div>
        </section>
      </main>

      <FlightPath stops={stops} label={chapters[chapter].label} hidden={project !== null} onSeek={seek} onJump={jumpTo} />
      <Minimap ref={mapRef} visible={chapter === WORK && !flat && project === null} active={stop} onPick={pickStop} />
      <ProjectPanel index={project} near={stop} onChange={openProject} />
      <Lightbox index={design} onChange={openDesign} />
    </div>
  );
}
