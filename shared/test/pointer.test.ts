import { afterEach, describe, expect, it, vi } from 'vitest';
import { trackPointer } from '../runtime/pointer.ts';

function pointer(type: string, init: Partial<PointerEventInit> & { timeStamp?: number } = {}) {
  const event = new PointerEvent(type, { isPrimary: true, pointerType: 'mouse', ...init });
  if (init.timeStamp !== undefined) {
    Object.defineProperty(event, 'timeStamp', { value: init.timeStamp });
  }
  return event;
}

function box(element: Element) {
  vi.spyOn(element, 'getBoundingClientRect').mockReturnValue({
    left: 100,
    top: 50,
    width: 200,
    height: 100,
    right: 300,
    bottom: 150,
    x: 100,
    y: 50,
    toJSON: () => ({}),
  });
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('trackPointer', () => {
  it('reports position in pixels and as a fraction of the element', () => {
    const element = document.createElement('div');
    box(element);
    const tracker = trackPointer(element);
    expect(tracker.read().seen).toBe(false);
    window.dispatchEvent(pointer('pointermove', { clientX: 150, clientY: 75 }));
    expect(tracker.read()).toMatchObject({ x: 50, y: 25, u: 0.25, v: 0.25, inside: true });
    window.dispatchEvent(pointer('pointermove', { clientX: 10, clientY: 10 }));
    expect(tracker.read().inside).toBe(false);
    tracker.destroy();
  });

  it('measures velocity between events', () => {
    const element = document.createElement('div');
    box(element);
    const tracker = trackPointer(element);
    window.dispatchEvent(pointer('pointermove', { clientX: 100, clientY: 50, timeStamp: 1000 }));
    window.dispatchEvent(pointer('pointermove', { clientX: 110, clientY: 50, timeStamp: 1010 }));
    expect(tracker.read().vx).toBeCloseTo(1000);
    tracker.destroy();
  });

  it('handles touch: pressed while the finger is down, not inside after it lifts', () => {
    const element = document.createElement('div');
    box(element);
    const tracker = trackPointer(element);
    window.dispatchEvent(
      pointer('pointerdown', { clientX: 200, clientY: 100, pointerType: 'touch' }),
    );
    expect(tracker.read()).toMatchObject({ kind: 'touch', pressed: true, inside: true });
    window.dispatchEvent(
      pointer('pointerup', { clientX: 200, clientY: 100, pointerType: 'touch' }),
    );
    expect(tracker.read()).toMatchObject({ pressed: false, inside: false });
    tracker.destroy();
  });

  it('records pen input and ignores secondary pointers', () => {
    const element = document.createElement('div');
    box(element);
    const tracker = trackPointer(element);
    window.dispatchEvent(pointer('pointermove', { clientX: 120, clientY: 60, pointerType: 'pen' }));
    window.dispatchEvent(
      pointer('pointermove', {
        clientX: 290,
        clientY: 140,
        pointerType: 'touch',
        isPrimary: false,
      }),
    );
    expect(tracker.read()).toMatchObject({ kind: 'pen', x: 20, y: 10 });
    tracker.destroy();
  });

  it('can listen on the element only, and stops listening when destroyed', () => {
    const element = document.createElement('div');
    box(element);
    const onChange = vi.fn();
    const tracker = trackPointer(element, { target: 'element', onChange });
    window.dispatchEvent(pointer('pointermove', { clientX: 150, clientY: 75 }));
    expect(onChange).not.toHaveBeenCalled();
    element.dispatchEvent(pointer('pointermove', { clientX: 150, clientY: 75 }));
    expect(onChange).toHaveBeenCalledTimes(1);
    element.dispatchEvent(new PointerEvent('pointerleave'));
    expect(tracker.read().inside).toBe(false);
    tracker.destroy();
    element.dispatchEvent(pointer('pointermove', { clientX: 160, clientY: 75 }));
    expect(onChange).toHaveBeenCalledTimes(2);
  });
});
