import { afterEach, describe, expect, it } from 'vitest';
import {
  observeViewProgress,
  runViewTransition,
  supportsScrollTimeline,
  viewProgress,
} from '../runtime/scroll.ts';

const stops: Array<() => void> = [];

afterEach(() => {
  for (const stop of stops.splice(0)) stop();
  document.body.replaceChildren();
  document.body.style.cssText = '';
  scroll(0);
});

/** Scrolls at once, whatever scroll-behavior the test page sets. */
const scroll = (top: number) => window.scrollTo({ top, behavior: 'instant' });

const frame = () => new Promise((resolve) => requestAnimationFrame(() => resolve(undefined)));

/** A page with a box `top` pixels down and room to scroll past it. */
function page(top: number, height = 200): HTMLElement {
  document.body.style.cssText = 'margin: 0';
  const element = document.createElement('div');
  element.style.cssText = `margin-top: ${top}px; height: ${height}px`;
  const room = document.createElement('div');
  room.style.height = '4000px';
  document.body.append(element, room);
  return element;
}

describe('scroll', () => {
  it('knows that Chromium runs scroll-driven animations', () => {
    expect(supportsScrollTimeline()).toBe(true);
  });

  it('measures progress through the viewport the way a view() timeline does', async () => {
    const viewport = document.documentElement.clientHeight;
    const element = page(viewport, 200);
    expect(viewProgress(element)).toBe(0);
    scroll(100);
    expect(viewProgress(element)).toBeCloseTo(100 / (viewport + 200), 5);
    scroll(viewport + 200);
    expect(viewProgress(element)).toBe(1);

    // The same measure from a native view timeline on that element.
    const animation = element.animate([{ opacity: 0 }, { opacity: 1 }], {
      duration: 1000,
      fill: 'both',
      timeline: new ViewTimeline({ subject: element }),
    } as KeyframeAnimationOptions);
    scroll(300);
    await frame();
    await frame();
    const native = animation.effect?.getComputedTiming().progress ?? -1;
    expect(viewProgress(element)).toBeCloseTo(native, 2);
    animation.cancel();
  });

  it('reports progress while the element is on screen and stops listening when it goes', async () => {
    const element = page(100);
    const seen: number[] = [];
    stops.push(observeViewProgress(element, (progress) => seen.push(progress)));
    await frame();
    await frame();
    await frame();
    // The first report comes when the visibility observer first answers.
    const start = seen.length;
    expect(start).toBeGreaterThan(0);
    const before = seen.at(-1) ?? 1;
    scroll(50);
    await frame();
    await frame();
    // One report per frame, however many scroll events there were.
    expect(seen.length).toBe(start + 1);
    expect(seen.at(-1)).toBeGreaterThan(before);

    // Off screen it reports the end once and then ignores the scroll.
    scroll(3000);
    await frame();
    await frame();
    const leaving = seen.length;
    expect(seen.at(-1)).toBe(1);
    scroll(3100);
    await frame();
    await frame();
    expect(seen.length).toBe(leaving);
  });

  it('runs a change as a view transition, or directly when motion is reduced', async () => {
    let runs = 0;
    await runViewTransition(() => {
      runs++;
    });
    expect(runs).toBe(1);
    const real = window.matchMedia;
    window.matchMedia = ((query: string) =>
      ({ matches: query.includes('reduce'), media: query }) as MediaQueryList) as typeof matchMedia;
    try {
      await runViewTransition(() => {
        runs++;
      });
    } finally {
      window.matchMedia = real;
    }
    expect(runs).toBe(2);
  });
});
