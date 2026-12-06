export type PointerKind = 'mouse' | 'pen' | 'touch' | 'none';

/** The pointer as seen from one element. Coordinates are CSS pixels from its top-left corner. */
export interface PointerState {
  x: number;
  y: number;
  /** Position across the element from 0 to 1, left to right. */
  u: number;
  /** Position down the element from 0 to 1, top to bottom. */
  v: number;
  /** Velocity in CSS pixels per second, from the last two pointer events. */
  vx: number;
  vy: number;
  inside: boolean;
  pressed: boolean;
  kind: PointerKind;
  /** False until a pointer has been seen, so a piece can run its idle motion on touch screens. */
  seen: boolean;
}

export interface PointerOptions {
  /**
   * Where to listen. `window` (the default) keeps tracking when content sits on top of the
   * piece, which is the usual case for backgrounds. `element` listens on the element only.
   */
  target?: 'window' | 'element';
  /** Called after every pointer event, for pieces that only redraw on input. */
  onChange?: (state: PointerState) => void;
}

export interface PointerTracker {
  /**
   * Returns the pointer relative to the element's current box. Call it once per frame:
   * it measures the element, so the result stays right while the page scrolls.
   */
  read(): PointerState;
  destroy(): void;
}

/** Tracks mouse, pen and touch input over `element` using pointer events. */
export function trackPointer(element: Element, options: PointerOptions = {}): PointerTracker {
  const state: PointerState = {
    x: 0,
    y: 0,
    u: 0.5,
    v: 0.5,
    vx: 0,
    vy: 0,
    inside: false,
    pressed: false,
    kind: 'none',
    seen: false,
  };
  let clientX = 0;
  let clientY = 0;
  let lastTime = 0;
  // Cleared when the pointer leaves the page or element, so a stale position never counts.
  let hovering = false;
  const target: EventTarget = options.target === 'element' ? element : window;
  const controller = new AbortController();
  const listen = { passive: true, signal: controller.signal };

  function measure(): void {
    const rect = element.getBoundingClientRect();
    state.x = clientX - rect.left;
    state.y = clientY - rect.top;
    state.u = rect.width > 0 ? state.x / rect.width : 0.5;
    state.v = rect.height > 0 ? state.y / rect.height : 0.5;
    state.inside = hovering && state.u >= 0 && state.u <= 1 && state.v >= 0 && state.v <= 1;
  }

  function onPointer(event: Event): void {
    const pointer = event as PointerEvent;
    if (!pointer.isPrimary) return;
    const now = pointer.timeStamp;
    const dt = (now - lastTime) / 1000;
    if (state.seen && dt > 0 && dt < 0.1) {
      state.vx = (pointer.clientX - clientX) / dt;
      state.vy = (pointer.clientY - clientY) / dt;
    } else {
      state.vx = 0;
      state.vy = 0;
    }
    lastTime = now;
    clientX = pointer.clientX;
    clientY = pointer.clientY;
    state.kind = (pointer.pointerType || 'mouse') as PointerKind;
    state.seen = true;
    hovering = true;
    if (pointer.type === 'pointerdown') state.pressed = true;
    if (pointer.type === 'pointerup' || pointer.type === 'pointercancel') state.pressed = false;
    measure();
    // A finger that lifts leaves no hover position, so touch input stops counting as inside.
    if (state.kind === 'touch' && !state.pressed) state.inside = false;
    options.onChange?.(state);
  }

  function onLeave(): void {
    hovering = false;
    state.inside = false;
    state.pressed = false;
    state.vx = 0;
    state.vy = 0;
    options.onChange?.(state);
  }

  for (const type of ['pointermove', 'pointerdown', 'pointerup', 'pointercancel']) {
    target.addEventListener(type, onPointer, listen);
  }
  const leaveTarget: EventTarget = options.target === 'element' ? element : document;
  leaveTarget.addEventListener(
    options.target === 'element' ? 'pointerleave' : 'mouseleave',
    onLeave,
    listen,
  );

  return {
    read() {
      if (state.seen) measure();
      if (state.kind === 'touch' && !state.pressed) state.inside = false;
      return state;
    },
    destroy() {
      controller.abort();
    },
  };
}
