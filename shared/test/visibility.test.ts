import { afterEach, describe, expect, it, vi } from 'vitest';
import { isPageHidden, observeVisibility, onPageVisibility } from '../runtime/visibility.ts';
import { fakeIntersection } from './fakes.ts';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('observeVisibility', () => {
  it('shares one observer between elements and disconnects it when the last one leaves', () => {
    const io = fakeIntersection();
    const a = document.createElement('div');
    const b = document.createElement('div');
    const seenA: boolean[] = [];
    const stopA = observeVisibility(a, (visible) => seenA.push(visible));
    const stopB = observeVisibility(b, () => {});
    expect(io.observers).toBe(1);
    expect(io.observed).toBe(2);
    io.set(a, true);
    io.set(a, false);
    expect(seenA).toEqual([true, false]);
    stopA();
    expect(io.observed).toBe(1);
    stopB();
    expect(io.observers).toBe(0);
  });

  it('tells a second watcher of the same element what is already known', () => {
    const io = fakeIntersection();
    const element = document.createElement('div');
    const stopFirst = observeVisibility(element, () => {});
    io.set(element, true);
    const second = vi.fn();
    const stopSecond = observeVisibility(element, second);
    expect(second).toHaveBeenCalledWith(true);
    stopFirst();
    stopSecond();
    expect(io.observers).toBe(0);
  });

  it('treats the element as visible where IntersectionObserver does not exist', () => {
    vi.stubGlobal('IntersectionObserver', undefined);
    const callback = vi.fn();
    observeVisibility(document.createElement('div'), callback)();
    expect(callback).toHaveBeenCalledWith(true);
  });
});

describe('onPageVisibility', () => {
  it('adds one document listener for any number of pieces and removes it after the last', () => {
    const add = vi.spyOn(document, 'addEventListener');
    const remove = vi.spyOn(document, 'removeEventListener');
    const a = vi.fn();
    const b = vi.fn();
    const stopA = onPageVisibility(a);
    const stopB = onPageVisibility(b);
    expect(add).toHaveBeenCalledTimes(1);
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    document.dispatchEvent(new Event('visibilitychange'));
    expect(isPageHidden()).toBe(true);
    expect(a).toHaveBeenCalledWith(true);
    expect(b).toHaveBeenCalledWith(true);
    stopA();
    expect(remove).not.toHaveBeenCalled();
    stopB();
    expect(remove).toHaveBeenCalledTimes(1);
  });
});
