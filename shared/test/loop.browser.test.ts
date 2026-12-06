import { afterEach, describe, expect, it } from 'vitest';
import { createLoop, type Loop } from '../runtime/loop.ts';

const loops: Loop[] = [];

afterEach(() => {
  for (const loop of loops.splice(0)) loop.destroy();
  document.body.replaceChildren();
});

const nextFrame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
// A task after the current frame, so the IntersectionObserver has looked at the page before it.
const nextTask = () => new Promise((resolve) => setTimeout(resolve, 0));

async function until(condition: () => boolean): Promise<void> {
  for (let tries = 0; tries < 200 && !condition(); tries++) await nextFrame();
  expect(condition()).toBe(true);
}

function running(): { element: HTMLElement; draws: () => number } {
  const element = document.createElement('div');
  element.style.cssText = 'width: 50px; height: 50px';
  document.body.append(element);
  let draws = 0;
  loops.push(createLoop(element, { render: () => draws++, quality: false }));
  return { element, draws: () => draws };
}

describe('createLoop in a browser', () => {
  it('draws nothing on the frame after the element leaves the screen', async () => {
    const { element, draws } = running();
    await until(() => draws() > 2);
    await nextTask();
    element.style.translate = '0 5000px';
    const before = draws();
    // The loop asked for this frame before the move, so its callback runs first, before the
    // IntersectionObserver has even looked at the page again.
    await nextFrame();
    expect(draws()).toBe(before);
    await nextFrame();
    await nextFrame();
    expect(draws()).toBe(before);
  });

  it('starts again when the element comes back before the observer saw it leave', async () => {
    const { element, draws } = running();
    await until(() => draws() > 2);
    await nextTask();
    element.style.translate = '0 5000px';
    await nextFrame();
    // Back before the observer looked, so it never sees a change of its own to report.
    element.style.translate = '';
    const before = draws();
    await until(() => draws() > before + 2);
  });

  it('pauses after the observer reports the move off screen', async () => {
    const { element, draws } = running();
    await until(() => draws() > 2);
    element.style.translate = '0 5000px';
    await nextFrame();
    await nextFrame();
    const before = draws();
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(draws()).toBe(before);
    element.style.translate = '';
    await until(() => draws() > before + 2);
  });
});
