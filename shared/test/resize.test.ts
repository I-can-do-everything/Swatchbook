import { afterEach, describe, expect, it, vi } from 'vitest';
import { fitCanvas, observeSize, pixelRatio } from '../runtime/resize.ts';
import { fakeResize } from './fakes.ts';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('observeSize', () => {
  it('shares one ResizeObserver and disconnects it after the last element', () => {
    const ro = fakeResize();
    const a = document.createElement('div');
    const b = document.createElement('div');
    const sizes: Array<{ width: number; height: number }> = [];
    const stopA = observeSize(a, (size) => sizes.push(size));
    const stopB = observeSize(b, () => {});
    expect(ro.observers).toBe(1);
    ro.resize(a, 320, 200);
    expect(sizes).toEqual([{ width: 320, height: 200 }]);
    const late = vi.fn();
    const stopLate = observeSize(a, late);
    expect(late).toHaveBeenCalledWith({ width: 320, height: 200 });
    stopA();
    stopLate();
    stopB();
    expect(ro.observers).toBe(0);
  });

  it('reports width and height, not the inline and block sizes, in a vertical writing mode', () => {
    const ro = fakeResize();
    const element = document.createElement('div');
    const sizes: Array<{ width: number; height: number }> = [];
    const stop = observeSize(element, (size) => sizes.push(size));
    ro.resize(element, 320, 200, true);
    expect(sizes).toEqual([{ width: 320, height: 200 }]);
    stop();
  });
});

describe('pixelRatio and fitCanvas', () => {
  it('caps the device pixel ratio at 2 by default', () => {
    vi.stubGlobal('devicePixelRatio', 3);
    expect(pixelRatio()).toBe(2);
    expect(pixelRatio(3)).toBe(3);
  });

  it('sizes the drawing buffer for the ratio and quality, and reports changes', () => {
    vi.stubGlobal('devicePixelRatio', 3);
    const canvas = document.createElement('canvas');
    expect(fitCanvas(canvas, { width: 300, height: 150 })).toBe(true);
    expect([canvas.width, canvas.height]).toEqual([600, 300]);
    expect(fitCanvas(canvas, { width: 300, height: 150 })).toBe(false);
    fitCanvas(canvas, { width: 300, height: 150 }, 0.5);
    expect([canvas.width, canvas.height]).toEqual([300, 150]);
    fitCanvas(canvas, { width: 0, height: 0 });
    expect([canvas.width, canvas.height]).toEqual([1, 1]);
  });
});
