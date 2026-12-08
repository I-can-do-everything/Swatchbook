import { vi } from 'vitest';

/** A manual requestAnimationFrame: frames run only when a test calls `step`. */
export function fakeFrames() {
  let id = 0;
  let now = 0;
  const queue = new Map<number, FrameRequestCallback>();
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
    id += 1;
    queue.set(id, callback);
    return id;
  });
  vi.stubGlobal('cancelAnimationFrame', (handle: number) => {
    queue.delete(handle);
  });
  return {
    get pending() {
      return queue.size;
    },
    /** Runs one frame `ms` milliseconds after the previous one. */
    step(ms = 16) {
      now += ms;
      const callbacks = [...queue.values()];
      queue.clear();
      for (const callback of callbacks) callback(now);
    },
  };
}

/** An IntersectionObserver whose entries a test triggers by hand. */
export function fakeIntersection() {
  const observers = new Set<FakeIntersectionObserver>();
  class FakeIntersectionObserver {
    targets = new Set<Element>();
    callback: IntersectionObserverCallback;
    constructor(callback: IntersectionObserverCallback) {
      this.callback = callback;
      observers.add(this);
    }
    observe(target: Element) {
      this.targets.add(target);
    }
    unobserve(target: Element) {
      this.targets.delete(target);
    }
    disconnect() {
      this.targets.clear();
      observers.delete(this);
    }
    trigger(target: Element, isIntersecting: boolean) {
      if (!this.targets.has(target)) return;
      this.callback(
        [{ target, isIntersecting } as IntersectionObserverEntry],
        this as unknown as IntersectionObserver,
      );
    }
  }
  vi.stubGlobal('IntersectionObserver', FakeIntersectionObserver);
  return {
    get observers() {
      return observers.size;
    },
    get observed() {
      let count = 0;
      for (const observer of observers) count += observer.targets.size;
      return count;
    },
    set(target: Element, visible: boolean) {
      for (const observer of [...observers]) observer.trigger(target, visible);
    },
  };
}

/** A ResizeObserver whose entries a test triggers by hand. */
export function fakeResize() {
  const observers = new Set<FakeResizeObserver>();
  class FakeResizeObserver {
    targets = new Set<Element>();
    callback: ResizeObserverCallback;
    constructor(callback: ResizeObserverCallback) {
      this.callback = callback;
      observers.add(this);
    }
    observe(target: Element) {
      this.targets.add(target);
    }
    unobserve(target: Element) {
      this.targets.delete(target);
    }
    disconnect() {
      this.targets.clear();
      observers.delete(this);
    }
  }
  vi.stubGlobal('ResizeObserver', FakeResizeObserver);
  return {
    get observers() {
      return observers.size;
    },
    /** Reports a new content box; `vertical` lays the element out in a vertical writing mode. */
    resize(target: Element, width: number, height: number, vertical = false) {
      for (const observer of [...observers]) {
        if (!observer.targets.has(target)) continue;
        const entry = {
          target,
          contentRect: { width, height },
          contentBoxSize: [
            vertical
              ? { inlineSize: height, blockSize: width }
              : { inlineSize: width, blockSize: height },
          ],
        } as unknown as ResizeObserverEntry;
        observer.callback([entry], observer as unknown as ResizeObserver);
      }
    },
  };
}

/** A matchMedia whose answers a test controls. */
export function fakeMedia(initial: Record<string, boolean> = {}) {
  const lists = new Map<string, { matches: boolean; listeners: Set<() => void> }>();
  const state = { ...initial };
  vi.stubGlobal('matchMedia', (query: string) => {
    let entry = lists.get(query);
    if (!entry) {
      entry = { matches: state[query] ?? false, listeners: new Set() };
      lists.set(query, entry);
    }
    const shared = entry;
    return {
      media: query,
      get matches() {
        return shared.matches;
      },
      addEventListener: (_: string, listener: () => void) => shared.listeners.add(listener),
      removeEventListener: (_: string, listener: () => void) => shared.listeners.delete(listener),
    };
  });
  return {
    listeners(query: string) {
      return lists.get(query)?.listeners.size ?? 0;
    },
    set(query: string, matches: boolean) {
      state[query] = matches;
      const entry = lists.get(query);
      if (!entry) return;
      entry.matches = matches;
      for (const listener of [...entry.listeners]) listener();
    },
  };
}
