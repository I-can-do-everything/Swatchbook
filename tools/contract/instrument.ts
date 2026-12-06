/**
 * Runs in the page before any other script, through Playwright's addInitScript. It wraps the
 * browser APIs a piece can leak (listeners, animation frames, observers, intervals and WebGL
 * contexts) and counts what is still active, so the tests check what the piece really did
 * rather than what it claims. It must stay self-contained: Playwright sends it as source text.
 */
export function instrument(): void {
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

  const intervals = new Set<number>();
  const setIntervalOriginal = window.setInterval.bind(window);
  const clearIntervalOriginal = window.clearInterval.bind(window);
  window.setInterval = ((handler: TimerHandler, timeout?: number, ...args: unknown[]) => {
    const id = setIntervalOriginal(handler, timeout, ...args);
    intervals.add(id);
    return id;
  }) as typeof window.setInterval;
  window.clearInterval = ((id?: number) => {
    if (id !== undefined) intervals.delete(id);
    clearIntervalOriginal(id);
  }) as typeof window.clearInterval;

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

  Object.assign(window, {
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
        intervals: intervals.size,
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
  intervals: number;
  contexts: number;
  liveContexts: number;
  bodyChildren: number;
}
