import { useEffect, useRef, useState } from 'react';

/**
 * The sea behind the whole page. It follows the scroll: every element marked `data-sea="from to"` says
 * where the story is when its top reaches the top of the screen, and when its bottom reaches the bottom.
 * A photograph of the same beach is there first, and stays when the device cannot draw, or when the
 * visitor asked for less motion.
 */
function storyAt(root: HTMLElement, height: number) {
  const points: [number, number][] = [];
  for (const part of root.querySelectorAll<HTMLElement>('[data-sea]')) {
    const [from, to] = (part.dataset.sea ?? '').split(' ').map(Number), box = part.getBoundingClientRect();
    points.push([-box.top, from], [Math.min(-box.top - 1, height - box.bottom), to]);
  }
  // How far each point still is below (negative) or above (positive) the screen.
  let before = points[0], after = points[points.length - 1];
  if (!before) return 0;
  for (const point of points) { if (point[0] >= 0) before = point; else { after = point; break; } }
  if (after[0] >= 0 || before[0] < 0) return before[0] < 0 ? before[1] : after[1];
  return before[1] + ((after[1] - before[1]) * before[0]) / (before[0] - after[0]);
}

export function SeaBackdrop() {
  const host = useRef<HTMLDivElement>(null);
  const [alive, setAlive] = useState(false);
  const [evening, setEvening] = useState(0);

  useEffect(() => {
    const box = host.current, root = box?.parentElement;
    if (!box || !root) return;
    let ended = false, frame = 0, giveUp = () => undefined as void;

    /** Without the living sea: one photograph melts into the other. */
    const still = () => {
      setAlive(false);
      const follow = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(() => setEvening(Math.min(1, Math.max(0, (storyAt(root, box.clientHeight) - 0.62) / 0.26)))); };
      follow();
      document.addEventListener('scroll', follow, { capture: true, passive: true });
      giveUp = () => document.removeEventListener('scroll', follow, { capture: true });
    };

    const live = async () => {
      const [{ openSea }, { sharpness }] = await Promise.all([import('./sea/sea'), import('./sea/sharpness')]);
      if (ended) return;
      const small = Math.min(window.innerWidth, window.innerHeight) < 700;
      const canvas = document.createElement('canvas');
      canvas.className = 'h-full w-full';
      const sea = await openSea(canvas, { small });
      if (ended) return sea.stop();

      const quality = sharpness();
      let paces: number[] = [], first = true, last = 0, story = -1;
      const size = () => {
        const { clientWidth: w, clientHeight: h } = box, most = small ? 620_000 : 1_250_000;
        const ratio = Math.min(window.devicePixelRatio || 1, 1.75, Math.sqrt(most / (w * h))) * quality.scale;
        sea.resize(Math.max(2, Math.round(w * ratio)), Math.max(2, Math.round(h * ratio)));
      };
      const covers = [...root.querySelectorAll<HTMLElement>('[data-covers]')];
      const stop = () => { cancelAnimationFrame(frame); window.removeEventListener('resize', size); canvas.remove(); };
      const paint = (now: number) => {
        frame = requestAnimationFrame(paint);
        const passed = Math.min(200, now - last);
        last = now;
        const height = box.clientHeight;
        if (covers.some((part) => { const { top, bottom } = part.getBoundingClientRect(); return top <= 0 && bottom >= height; })) { paces = []; return; }
        const goal = storyAt(root, height);
        // After a jump (a link of the menu), the sea is already there.
        story = story < 0 || Math.abs(goal - story) > 0.3 ? goal : story + (goal - story) * (1 - Math.exp(-passed / 260));
        sea.draw(now / 1000 + 20, story);
        if (first) { first = false; setAlive(true); return; }
        if (document.hidden || paces.push(passed) < 24) return;
        // The middle one: a single hiccup does not count.
        const pace = paces.sort((a, b) => a - b)[12], before = quality.scale;
        paces = [];
        if (quality.next(pace)) { stop(); sea.stop(); still(); } else if (quality.scale !== before) {
          size();
          sea.draw(now / 1000 + 20, story); // a new size empties the canvas
        }
      };
      box.append(canvas);
      size();
      window.addEventListener('resize', size);
      canvas.addEventListener('webglcontextlost', () => { if (!ended) { stop(); still(); } });
      giveUp = () => { stop(); sea.stop(); };
      frame = requestAnimationFrame((now) => { last = now; paint(now); });
    };

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) still();
    else live().catch(() => { if (!ended) still(); });
    return () => { ended = true; cancelAnimationFrame(frame); giveUp(); };
  }, []);

  const photo = (name: string) => (
    <picture>
      <source media="(max-aspect-ratio: 4/5)" srcSet={`/vitrine/${name}-tel.webp`} />
      <img src={`/vitrine/${name}.webp`} alt="" className="absolute inset-0 h-full w-full object-cover object-bottom" />
    </picture>
  );
  return (
    <div ref={host} className="sea pointer-events-none fixed inset-x-0 top-0 overflow-hidden" data-alive={alive} aria-hidden="true">
      {photo('plage')}
      {!alive && evening > 0 && <div className="absolute inset-0" style={{ opacity: evening }}>{photo('soir')}</div>}
    </div>
  );
}
