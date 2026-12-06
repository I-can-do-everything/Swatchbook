/**
 * Runs in the page before any other script, through Playwright's addInitScript. It wraps the
 * browser APIs a piece can leak (listeners, animation frames, observers, timers and WebGL
 * contexts) and counts what is still active, and it counts the work a piece does (frames
 * requested, timer callbacks, canvas and WebGL draw calls, and changes to the page), so the tests
 * check what the piece really did rather than what piece.json claims. It must stay
 * self-contained: Playwright sends it as source text.
 */
export function instrument(): void {
  // Taken before the observers are wrapped below, so the page's own change counter is not
  // counted as an observer a piece left behind.
  const MutationObserverOriginal = window.MutationObserver;

  interface ListenerRecord {
    target: EventTarget;
    type: string;
    listener: unknown;
    capture: boolean;
  }
  const listeners = new Set<ListenerRecord>();
  const add = EventTarget.prototype.addEventListener;
  const remove = EventTarget.prototype.removeEventListener;
  const captureOf = (options: unknown) =>
    typeof options === 'boolean' ? options : Boolean((options as AddEventListenerOptions)?.capture);
  const find = (target: EventTarget, type: string, listener: unknown, capture: boolean) => {
    for (const record of listeners) {
      if (
        record.target === target &&
        record.type === type &&
        record.listener === listener &&
        record.capture === capture
      ) {
        return record;
      }
    }
    return undefined;
  };

  EventTarget.prototype.addEventListener = function (type, listener, options) {
    add.call(this, type, listener, options);
    if (!listener) return;
    const capture = captureOf(options);
    if (find(this, type, listener, capture)) return;
    const record = { target: this, type, listener, capture };
    listeners.add(record);
    const settings = typeof options === 'object' ? options : undefined;
    if (settings?.signal) {
      add.call(settings.signal, 'abort', () => listeners.delete(record), { once: true });
    }
    if (settings?.once) {
      add.call(this, type, () => listeners.delete(record), { once: true, capture });
    }
  };
  EventTarget.prototype.removeEventListener = function (type, listener, options) {
    remove.call(this, type, listener, options);
    const record = find(this, type, listener, captureOf(options));
    if (record) listeners.delete(record);
  };

  // A listener on a detached element dies with it; only long-lived targets can leak.
  const lives = (target: EventTarget) =>
    target === window ||
    target === document ||
    (typeof Node !== 'undefined' && target instanceof Node ? target.isConnected : true);

  let frameCalls = 0;
  const pendingFrames = new Set<number>();
  const requestFrame = window.requestAnimationFrame.bind(window);
  const cancelFrame = window.cancelAnimationFrame.bind(window);
  window.requestAnimationFrame = (callback) => {
    frameCalls++;
    const id = requestFrame((time) => {
      pendingFrames.delete(id);
      callback(time);
    });
    pendingFrames.add(id);
    return id;
  };
  window.cancelAnimationFrame = (id) => {
    pendingFrames.delete(id);
    cancelFrame(id);
  };

  const observations = new Map<object, Set<unknown>>();
  for (const name of ['ResizeObserver', 'IntersectionObserver', 'MutationObserver'] as const) {
    const Original = window[name] as unknown as {
      new (
        ...args: unknown[]
      ): {
        observe(...args: unknown[]): unknown;
        unobserve?(target: unknown): unknown;
        disconnect(): unknown;
      };
      prototype: object;
    };
    const Wrapped = class extends Original {
      constructor(...args: unknown[]) {
        super(...args);
        observations.set(this, new Set());
      }
      override observe(target: unknown, ...rest: unknown[]) {
        observations.get(this)?.add(target);
        return super.observe(target, ...rest);
      }
      override unobserve(target: unknown) {
        observations.get(this)?.delete(target);
        return super.unobserve?.(target);
      }
      override disconnect() {
        observations.get(this)?.clear();
        return super.disconnect();
      }
    };
    Object.defineProperty(window, name, { value: Wrapped, configurable: true, writable: true });
  }

  // Pending timeouts and running intervals, and how many timer callbacks have run. Browsers
  // let clearTimeout and clearInterval cancel either kind, so both forget the id in both sets.
  const timeouts = new Set<number>();
  const intervals = new Set<number>();
  let timerCalls = 0;
  const setTimeoutOriginal = window.setTimeout.bind(window);
  const setIntervalOriginal = window.setInterval.bind(window);
  const clearTimeoutOriginal = window.clearTimeout.bind(window);
  const forget = (id?: number) => {
    if (id === undefined) return;
    timeouts.delete(id);
    intervals.delete(id);
  };
  window.setTimeout = ((handler: TimerHandler, timeout?: number, ...args: unknown[]) => {
    if (typeof handler !== 'function') return setTimeoutOriginal(handler, timeout, ...args);
    const id: number = setTimeoutOriginal(
      (...values: unknown[]) => {
        timeouts.delete(id);
        timerCalls++;
        handler(...values);
      },
      timeout,
      ...args,
    );
    timeouts.add(id);
    return id;
  }) as typeof window.setTimeout;
  window.setInterval = ((handler: TimerHandler, timeout?: number, ...args: unknown[]) => {
    if (typeof handler !== 'function') return setIntervalOriginal(handler, timeout, ...args);
    const id = setIntervalOriginal(
      (...values: unknown[]) => {
        timerCalls++;
        handler(...values);
      },
      timeout,
      ...args,
    );
    intervals.add(id);
    return id;
  }) as typeof window.setInterval;
  window.clearTimeout = ((id?: number) => {
    forget(id);
    clearTimeoutOriginal(id);
  }) as typeof window.clearTimeout;
  window.clearInterval = window.clearTimeout as typeof window.clearInterval;

  // Drawing calls on any 2D canvas or WebGL context: work that should stop off screen.
  let draws = 0;
  const countCalls = (prototype: object, names: string[]) => {
    const target = prototype as Record<string, unknown>;
    for (const name of names) {
      const original = target[name];
      if (typeof original !== 'function') continue;
      target[name] = function (this: unknown, ...args: unknown[]) {
        draws++;
        return original.apply(this, args);
      };
    }
  };
  countCalls(CanvasRenderingContext2D.prototype, [
    'clearRect',
    'fillRect',
    'strokeRect',
    'fill',
    'stroke',
    'fillText',
    'strokeText',
    'drawImage',
    'putImageData',
  ]);
  for (const prototype of [WebGLRenderingContext.prototype, WebGL2RenderingContext.prototype]) {
    countCalls(prototype, [
      'clear',
      'drawArrays',
      'drawElements',
      'drawArraysInstanced',
      'drawElementsInstanced',
      'drawRangeElements',
      'blitFramebuffer',
    ]);
  }

  // Every change to the page's elements, attributes and text, wherever it happens.
  let mutations = 0;
  new MutationObserverOriginal((records) => {
    mutations += records.length;
  }).observe(document, { subtree: true, childList: true, attributes: true, characterData: true });

  const contexts: Array<WebGLRenderingContext | WebGL2RenderingContext> = [];
  const getContext = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (
    this: HTMLCanvasElement,
    kind: string,
    ...rest: unknown[]
  ) {
    const context = (getContext as (...args: unknown[]) => RenderingContext | null).call(
      this,
      kind,
      ...rest,
    );
    const gl = /webgl/.test(kind) ? (context as WebGL2RenderingContext | null) : null;
    if (gl && !contexts.includes(gl)) contexts.push(gl);
    return context;
  } as typeof getContext;

  let hidden = false;
  const visibility = Object.getOwnPropertyDescriptor(Document.prototype, 'visibilityState');
  Object.defineProperty(document, 'visibilityState', {
    configurable: true,
    get: () => (hidden ? 'hidden' : (visibility?.get?.call(document) ?? 'visible')),
  });
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden });

  // Options each core resolved through withDefaults, latest last. Undefined becomes null so the
  // values survive the trip back to the test.
  const resolved: Array<Record<string, unknown>> = [];
  Object.defineProperty(window, Symbol.for('swatchbook.options'), {
    configurable: true,
    value: (options: Record<string, unknown>) => {
      resolved.push(
        Object.fromEntries(
          Object.entries(options).map(([key, value]) => [key, value === undefined ? null : value]),
        ),
      );
      if (resolved.length > 50) resolved.shift();
    },
  });

  Object.assign(window, {
    __sbResolved() {
      return resolved.slice();
    },
    __sbSetHidden(value: boolean) {
      hidden = value;
      document.dispatchEvent(new Event('visibilitychange'));
    },
    __sbSnapshot() {
      let liveListeners = 0;
      const detail: string[] = [];
      for (const record of listeners) {
        if (!lives(record.target)) continue;
        liveListeners++;
        const name =
          record.target === window
            ? 'window'
            : record.target === document
              ? 'document'
              : record.target instanceof Element
                ? record.target.tagName.toLowerCase()
                : record.target.constructor.name;
        detail.push(`${name}:${record.type}`);
      }
      let observed = 0;
      for (const targets of observations.values()) observed += targets.size;
      return {
        listeners: liveListeners,
        listenerDetail: detail.sort(),
        frameCalls,
        pendingFrames: pendingFrames.size,
        observed,
        timeouts: timeouts.size,
        intervals: intervals.size,
        timerCalls,
        draws,
        mutations,
        contexts: contexts.length,
        liveContexts: contexts.filter((context) => !context.isContextLost()).length,
        bodyChildren: document.body.childElementCount,
      };
    },
  });
}

export interface Snapshot {
  listeners: number;
  listenerDetail: string[];
  frameCalls: number;
  pendingFrames: number;
  observed: number;
  /** Timeouts set and not yet run or cleared. */
  timeouts: number;
  intervals: number;
  /** Timer callbacks run so far. */
  timerCalls: number;
  /** 2D canvas and WebGL drawing calls so far. */
  draws: number;
  /** Changes to elements, attributes and text so far. */
  mutations: number;
  contexts: number;
  liveContexts: number;
  bodyChildren: number;
}
