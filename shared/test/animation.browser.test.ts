import { afterEach, describe, expect, it } from 'vitest';
import {
  type AnimationControl,
  controlAnimations,
  holdAnimations,
  pageAnimations,
} from '../runtime/animation.ts';

const controls: AnimationControl[] = [];
let hidden = false;
Object.defineProperty(document, 'visibilityState', {
  configurable: true,
  get: () => (hidden ? 'hidden' : 'visible'),
});

afterEach(() => {
  for (const control of controls.splice(0)) control.destroy();
  document.body.replaceChildren();
  hidden = false;
});

const STYLE = `
  @keyframes sb-test-slide { from { translate: 0; } to { translate: 100px; } }
  @keyframes sb-test-fade { from { opacity: 0; } to { opacity: 1; } }
  .spin { animation: sb-test-slide 1s linear infinite; }
  .late { animation: sb-test-slide 1s linear 0.2s infinite; }
  .scroll { animation: sb-test-fade linear both; animation-timeline: scroll(root); }
  .ease { transition: opacity 5s linear; }
`;

/** A visible box with an animated child; `offscreen` puts it far below the viewport. */
function box(child = 'spin', offscreen = false): HTMLElement {
  const style = document.createElement('style');
  style.textContent = STYLE;
  const element = document.createElement('div');
  element.style.cssText = offscreen
    ? 'position: absolute; top: 5000px; width: 50px; height: 50px'
    : 'width: 50px; height: 50px';
  const inner = document.createElement('div');
  inner.className = child;
  element.append(inner);
  document.body.append(style, element);
  return element;
}

function control(element: Element, settings: Parameters<typeof controlAnimations>[1] = {}) {
  const made = controlAnimations(element, settings);
  controls.push(made);
  return made;
}

const states = (element: Element) =>
  pageAnimations(element).map((animation) => animation.playState);
// Waits for the first visibility report on the element rather than a fixed time, which a slow
// runner can outlast. The runtime's shared observer was created before this one, so the browser
// delivers its report first, in the same task.
const settle = (element: Element) =>
  new Promise<void>((resolve) => {
    const observer = new IntersectionObserver(() => {
      observer.disconnect();
      setTimeout(resolve, 0);
    });
    observer.observe(element);
  });

function setHidden(value: boolean): void {
  hidden = value;
  document.dispatchEvent(new Event('visibilitychange'));
}

describe('controlAnimations', () => {
  it('plays animations once the element is on screen', async () => {
    const element = box();
    control(element);
    expect(states(element)).toEqual(['paused']);
    await settle(element);
    expect(states(element)).toEqual(['running']);
  });

  it('keeps them paused while the element is off screen', async () => {
    const element = box('spin', true);
    control(element);
    await settle(element);
    expect(states(element)).toEqual(['paused']);
  });

  it('pauses them in a hidden tab and resumes them when the tab returns', async () => {
    const element = box();
    control(element);
    await settle(element);
    setHidden(true);
    expect(states(element)).toEqual(['paused']);
    setHidden(false);
    expect(states(element)).toEqual(['running']);
  });

  it('holds the frame at a fixed time, counting the delay, and plays on when it is cleared', async () => {
    const element = box('late');
    const made = control(element, { time: 0.7 });
    await settle(element);
    const [animation] = pageAnimations(element);
    expect(animation?.playState).toBe('paused');
    expect(animation?.currentTime).toBe(700);
    expect(animation?.effect?.getComputedTiming().progress).toBeCloseTo(0.5, 5);
    made.set({ time: undefined });
    expect(animation?.playState).toBe('running');
  });

  it('pauses on request and follows speed', async () => {
    const element = box();
    const made = control(element, { speed: 2 });
    await settle(element);
    const [animation] = pageAnimations(element);
    expect(animation?.playbackRate).toBe(2);
    made.set({ paused: true });
    expect(animation?.playState).toBe('paused');
    made.set({ paused: false, speed: 0.5 });
    expect(animation?.playState).toBe('running');
    expect(animation?.playbackRate).toBe(0.5);
  });

  it('takes over animations that start after it was created', async () => {
    const element = box('none');
    control(element, { time: 0.25 });
    const late = document.createElement('div');
    late.className = 'spin';
    element.append(late);
    await settle(element);
    const [animation] = pageAnimations(element);
    expect(animation?.playState).toBe('paused');
    expect(animation?.currentTime).toBe(250);
  });

  it('leaves scroll-driven animations and transitions alone', async () => {
    const element = box('scroll');
    const fading = document.createElement('div');
    fading.className = 'ease';
    element.append(fading);
    getComputedStyle(fading).opacity;
    fading.style.opacity = '0';
    control(element, { paused: true });
    await settle(element);
    expect(pageAnimations(element)).toEqual([]);
    const all = element.getAnimations({ subtree: true }).map((animation) => animation.playState);
    expect(all).toEqual(['running', 'running']);
  });

  it('gives the animations back when destroyed', async () => {
    const element = box();
    const made = control(element, { paused: true, speed: 3 });
    await settle(element);
    made.destroy();
    const [animation] = pageAnimations(element);
    expect(animation?.playState).toBe('running');
    expect(animation?.playbackRate).toBe(1);
  });
});

describe('holdAnimations', () => {
  it('holds every animation inside the element at a time', () => {
    const element = box();
    holdAnimations(element, 0.4);
    const [animation] = pageAnimations(element);
    expect(animation?.playState).toBe('paused');
    expect(animation?.currentTime).toBe(400);
  });
});
