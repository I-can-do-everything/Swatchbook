import { holdAnimations } from '../../../shared/runtime/animation.js';
import type { Framework, PieceJson, PropValue } from '../../lib/piece-types.js';

export type Props = Record<string, PropValue | undefined>;

export interface HarnessPiece<Component> {
  id: string;
  meta: PieceJson;
  component: Component;
}

/**
 * What a page puts on a component besides its props: a class, other attributes, and a click
 * handler that calls preventDefault. Each adapter applies them the way its framework's users
 * write them, so the tests can check that every version treats them the same.
 */
export interface HostOptions {
  className?: string;
  attributes?: Record<string, string>;
  cancelClick?: boolean;
  /** Put the component inside a form, whose submissions the harness records. */
  form?: boolean;
}

export interface MountRequest<Component> {
  piece: HarnessPiece<Component>;
  stage: HTMLElement;
  props: Props;
  /** Child content: plain text, or HTML that the adapter wraps in one element. */
  children: string;
  host: HostOptions;
  /** Called with the contract's event name (bindable props report `<prop>Change`). */
  emit(name: string, detail: unknown): void;
}

export interface Mounted {
  update(props: Props): void | Promise<void>;
  unmount(): void | Promise<void>;
}

export interface Adapter<Component> {
  framework: Framework;
  pieces: HarnessPiece<Component>[];
  mount(request: MountRequest<Component>): Mounted | Promise<Mounted>;
}

export interface HarnessApi {
  framework: Framework;
  pieces: Array<{ id: string; meta: PieceJson }>;
  events: Array<{ name: string; detail: unknown }>;
  /** The entries of each submission of the form that `host.form` adds. */
  submissions: Array<Array<[string, string]>>;
  mount(id: string, props?: Props, children?: string, host?: HostOptions): Promise<void>;
  update(props: Props): Promise<void>;
  unmount(): Promise<void>;
}

declare global {
  interface Window {
    __sb?: HarnessApi;
  }
}

/** True when `children` has markup and needs an element around it. */
export function isMarkup(children: string): boolean {
  return /<[a-z]/i.test(children);
}

/** Lowercase DOM event name for a contract event name: `pressedChange` becomes `pressedchange`. */
export function domEventName(name: string): string {
  return name.toLowerCase();
}

/** The click handler that `host.cancelClick` asks for. */
export function cancel(event: Event): void {
  event.preventDefault();
}

/** `pressedChange` becomes `onPressedChange`, the React and Vue listener prop. */
export function listenerProp(name: string): string {
  return `on${name.charAt(0).toUpperCase()}${name.slice(1)}`;
}

/** Contract event names a piece can emit, including `<prop>Change` for its bindable prop. */
export function eventNames(meta: PieceJson): string[] {
  const names = (meta.events ?? []).map((event) => event.name);
  for (const prop of meta.props) if (prop.bindable) names.push(`${prop.name}Change`);
  return names;
}

function settle(): Promise<void> {
  // Two macrotasks let every framework finish rendering and run its effects, without using
  // requestAnimationFrame, which the contract tests count.
  return new Promise((resolve) => setTimeout(() => setTimeout(resolve, 0), 0));
}

function readProps(params: URLSearchParams): Props {
  const props: Props = {};
  const json = params.get('props');
  if (json) Object.assign(props, JSON.parse(json) as Props);
  for (const key of ['seed', 'time']) {
    const value = params.get(key);
    if (value !== null && value !== '') props[key] = Number(value);
  }
  return props;
}

/**
 * Makes CSS.supports deny scroll-driven animations, so a scroll piece takes its scripted
 * fallback in a browser that has them. The tests compare the two.
 */
function hideScrollTimelines(): void {
  const real = CSS.supports.bind(CSS);
  const supports = (property: string, value?: string): boolean => {
    if (/(animation|view|scroll)-timeline/.test(property)) return false;
    return value === undefined ? real(property) : real(property, value);
  };
  CSS.supports = supports as typeof CSS.supports;
}

function simulateReducedMotion(): void {
  const real = window.matchMedia.bind(window);
  window.matchMedia = (query: string) => {
    if (!query.includes('prefers-reduced-motion')) return real(query);
    // The preference never changes during a visit, so the listeners have nothing to report.
    const list: Partial<MediaQueryList> = {
      matches: query.includes('reduce'),
      media: query,
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    };
    return list as MediaQueryList;
  };
}

/** Keeps only the props the piece declares, so a shared URL such as ?time=2 fits every piece. */
function declared(meta: PieceJson, props: Props): Props {
  const names = new Set(meta.props.map((prop) => prop.name));
  return Object.fromEntries(Object.entries(props).filter(([name]) => names.has(name)));
}

/** The weights of the harness font that pages use; see fonts.css. */
export const HARNESS_FONTS = ['400 1em "Hanken Grotesk"', '600 1em "Hanken Grotesk"'];

/**
 * Waits for the harness font, so that nothing is laid out, measured or photographed in a
 * fallback font. A font that fails to load rejects, and the page reports the error.
 */
async function fontsLoaded(): Promise<void> {
  await Promise.all(HARNESS_FONTS.map((font) => document.fonts.load(font)));
  const missing = HARNESS_FONTS.filter((font) => !document.fonts.check(font));
  if (missing.length > 0) throw new Error(`The harness font did not load: ${missing.join(', ')}.`);
}

function layout(stage: HTMLElement, meta: PieceJson): void {
  stage.className = 'harness-stage';
  stage.dataset.stage = meta.stage;
}

/**
 * Starts a harness page. With `?piece=<category/slug>` it shows one piece; otherwise it shows
 * every piece at once, which proves that the app imports and renders all of them.
 *
 * URL parameters: theme (light or dark), props (JSON), seed, time, dir (ltr or rtl),
 * reducedMotion (1 to simulate the preference), bare (1 to hide everything but the piece),
 * zoom (a CSS zoom for small components in screenshots), idle (1 to wait for a mount call),
 * scrollFallback (1 to deny scroll-driven animations, so scroll pieces use their script),
 * parent (the playground's origin, which may then drive the page with messages).
 */
export async function startHarness<Component>(adapter: Adapter<Component>): Promise<void> {
  const params = new URLSearchParams(location.search);
  const root = document.documentElement;
  const theme = params.get('theme') === 'dark' ? 'dark' : 'light';
  root.dataset.theme = theme;
  root.style.colorScheme = theme;
  root.dir = params.get('dir') === 'rtl' ? 'rtl' : 'ltr';
  root.dataset.framework = adapter.framework;
  if (params.get('bare') === '1') root.dataset.bare = '';
  const zoom = Number(params.get('zoom'));
  if (zoom > 0) root.style.setProperty('--harness-zoom', String(zoom));
  if (params.get('reducedMotion') === '1') simulateReducedMotion();
  if (params.get('scrollFallback') === '1') hideScrollTimelines();
  await fontsLoaded();

  const main = document.createElement('main');
  document.body.append(main);
  const events: HarnessApi['events'] = [];
  const submissions: HarnessApi['submissions'] = [];
  let mounted: Mounted | undefined;
  let stage: HTMLElement | undefined;
  let current: string | undefined;
  let customProperties: Record<string, string> = {};

  // The playground runs on another port and names its origin in ?parent=. Only that origin may
  // drive the page, and only it hears about events.
  const parentOrigin = params.get('parent');
  const toParent = (message: Record<string, unknown>): void => {
    if (!parentOrigin || window.parent === window) return;
    try {
      window.parent.postMessage(message, parentOrigin);
    } catch {
      // An event detail that cannot be copied across frames is sent as text.
      window.parent.postMessage({ ...message, detail: String(message.detail) }, parentOrigin);
    }
  };
  const applyCustomProperties = (): void => {
    if (!stage) return;
    for (const [name, value] of Object.entries(customProperties)) {
      if (!name.startsWith('--sb-')) continue;
      if (value) stage.style.setProperty(name, value);
      else stage.style.removeProperty(name);
    }
  };

  const find = (id: string) => {
    const piece = adapter.pieces.find((candidate) => candidate.id === id);
    if (!piece) throw new Error(`This ${adapter.framework} harness has no piece "${id}".`);
    return piece;
  };

  const api: HarnessApi = {
    framework: adapter.framework,
    pieces: adapter.pieces.map(({ id, meta }) => ({ id, meta })),
    events,
    submissions,
    async mount(id, props = {}, children, host = {}) {
      await api.unmount();
      const piece = find(id);
      current = id;
      main.replaceChildren();
      const before = document.createElement('button');
      before.id = 'sb-before';
      before.textContent = 'Before the piece';
      const after = document.createElement('button');
      after.id = 'sb-after';
      after.textContent = 'After the piece';
      stage = document.createElement('div');
      layout(stage, piece.meta);
      if (host.form) {
        const form = document.createElement('form');
        form.addEventListener('submit', (event) => {
          // Recorded instead of sent, so the page stays put.
          event.preventDefault();
          const data = new FormData(form, (event as SubmitEvent).submitter);
          submissions.push([...data].map(([name, value]) => [name, String(value)]));
        });
        form.append(stage);
        main.append(before, form, after);
      } else {
        main.append(before, stage, after);
      }
      // A piece without a time prop, such as a component with a CSS animation, still gets a
      // fixed frame for screenshots: the harness holds its animations at that time.
      const hold =
        typeof props.time === 'number' && !piece.meta.props.some((prop) => prop.name === 'time')
          ? props.time
          : undefined;
      mounted = await adapter.mount({
        piece,
        stage,
        props: declared(piece.meta, { ...piece.meta.example?.props, ...props }),
        children: children ?? piece.meta.example?.children ?? '',
        host,
        emit: (name, detail) => {
          events.push({ name, detail });
          toParent({ type: 'sb:event', name, detail });
        },
      });
      applyCustomProperties();
      await settle();
      if (hold !== undefined) holdAnimations(stage, hold);
      root.dataset.sbReady = '';
      toParent({ type: 'sb:ready', id });
    },
    async update(props) {
      const piece = current ? find(current) : undefined;
      await mounted?.update(piece ? declared(piece.meta, props) : props);
      await settle();
    },
    async unmount() {
      delete root.dataset.sbReady;
      await mounted?.unmount();
      mounted = undefined;
      // Frameworks may leave listeners on the element they mounted into, so it goes too.
      if (stage?.parentElement instanceof HTMLFormElement) stage.parentElement.remove();
      stage?.remove();
      stage = undefined;
      events.length = 0;
      submissions.length = 0;
      await settle();
    },
  };
  window.__sb = api;

  // The playground sends prop and color changes without reloading the frame.
  window.addEventListener('message', (event) => {
    if (!parentOrigin || event.origin !== parentOrigin || event.source !== window.parent) return;
    const data = event.data as { type?: string; props?: Props; vars?: Record<string, string> };
    if (data?.type === 'sb:update' && data.props) void api.update(data.props);
    if (data?.type === 'sb:vars' && data.vars) {
      customProperties = { ...customProperties, ...data.vars };
      applyCustomProperties();
    }
  });

  const id = params.get('piece');
  if (id) {
    // idle=1 leaves the page empty, so a test can measure it before the first mount.
    if (params.get('idle') === '1') root.dataset.sbReady = '';
    else await api.mount(id, readProps(params));
    return;
  }

  const heading = document.createElement('h1');
  heading.textContent = `Swatchbook ${adapter.framework} harness`;
  main.append(heading);
  if (adapter.pieces.length === 0) {
    const empty = document.createElement('p');
    empty.textContent = 'No pieces yet. Create one with npm run new.';
    main.append(empty);
  }
  const grid = document.createElement('div');
  grid.className = 'harness-grid';
  main.append(grid);
  for (const piece of adapter.pieces) {
    const figure = document.createElement('figure');
    const tile = document.createElement('div');
    tile.className = 'harness-tile';
    tile.dataset.stage = piece.meta.stage;
    const caption = document.createElement('figcaption');
    caption.textContent = `${piece.meta.name} (${piece.id})`;
    figure.append(tile, caption);
    grid.append(figure);
    await adapter.mount({
      piece,
      stage: tile,
      props: { ...piece.meta.example?.props },
      children: piece.meta.example?.children ?? '',
      host: {},
      emit: () => {},
    });
  }
  await settle();
  root.dataset.sbReady = '';
}
