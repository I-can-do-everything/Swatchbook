import {
  CATEGORIES,
  FRAMEWORKS,
  type Framework,
  type PieceJson,
  type PropSpec,
  type PropValue,
} from '../lib/piece-types.ts';

type Meta = PieceJson & { id: string };
type Props = Record<string, PropValue | undefined>;

interface Data {
  pieces: Meta[];
  harness: Record<Framework, string>;
}

const FRAMEWORK_LABELS: Record<Framework, string> = {
  react: 'React',
  vue: 'Vue',
  svelte: 'Svelte',
  angular: 'Angular',
  vanilla: 'HTML',
};

const VIEWPORTS: Record<string, { label: string; size?: [number, number] }> = {
  fill: { label: 'Fill the window' },
  phone: { label: 'Phone, 390 by 844', size: [390, 844] },
  tablet: { label: 'Tablet, 820 by 1180', size: [820, 1180] },
  desktop: { label: 'Desktop, 1440 by 900', size: [1440, 900] },
};

const state = {
  piece: '',
  framework: 'react' as Framework,
  theme: 'light' as 'light' | 'dark',
  viewport: 'fill',
  reduced: false,
  rtl: false,
  props: {} as Props,
  vars: {} as Record<string, string>,
};

function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attributes: Record<string, string> = {},
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  if (text !== undefined) node.textContent = text;
  return node;
}

function byId<T extends HTMLElement>(id: string): T {
  const node = document.getElementById(id);
  if (!node) throw new Error(`#${id} is missing from the page`);
  return node as T;
}

const frame = byId<HTMLIFrameElement>('frame');
const frameWrap = byId<HTMLDivElement>('frame-wrap');
const propsForm = byId<HTMLFormElement>('props');
const colorsForm = byId<HTMLFormElement>('colors');
const eventsList = byId<HTMLOListElement>('events');

let data: Data = { pieces: [], harness: {} as Data['harness'] };

function current(): Meta | undefined {
  return data.pieces.find((piece) => piece.id === state.piece);
}

/** The playground keeps its state in the address, so a reload or a shared link returns here. */
function saveHash(): void {
  const params = new URLSearchParams({
    piece: state.piece,
    framework: state.framework,
    theme: state.theme,
    viewport: state.viewport,
  });
  if (state.reduced) params.set('reducedMotion', '1');
  if (state.rtl) params.set('dir', 'rtl');
  history.replaceState(null, '', `#${params}`);
}

function readHash(): void {
  const params = new URLSearchParams(location.hash.slice(1));
  state.piece = params.get('piece') ?? '';
  const framework = params.get('framework') as Framework | null;
  if (framework && FRAMEWORKS.includes(framework)) state.framework = framework;
  state.theme =
    params.get('theme') === 'dark' ||
    (!params.get('theme') && matchMedia('(prefers-color-scheme: dark)').matches)
      ? 'dark'
      : 'light';
  const viewport = params.get('viewport');
  if (viewport && viewport in VIEWPORTS) state.viewport = viewport;
  state.reduced = params.get('reducedMotion') === '1';
  state.rtl = params.get('dir') === 'rtl';
}

function send(message: Record<string, unknown>): void {
  const target = data.harness[state.framework];
  if (!target || !frame.contentWindow) return;
  frame.contentWindow.postMessage(message, new URL(target).origin);
}

function loadFrame(): void {
  const piece = current();
  const base = data.harness[state.framework];
  document.documentElement.dataset.theme = state.theme;
  saveHash();
  if (!piece || !base) {
    frame.removeAttribute('src');
    return;
  }
  const url = new URL(base);
  url.searchParams.set('piece', piece.id);
  url.searchParams.set('theme', state.theme);
  url.searchParams.set('bare', '1');
  url.searchParams.set('parent', location.origin);
  url.searchParams.set('props', JSON.stringify(state.props));
  if (state.reduced) url.searchParams.set('reducedMotion', '1');
  if (state.rtl) url.searchParams.set('dir', 'rtl');
  frame.src = url.href;
  const size = VIEWPORTS[state.viewport]?.size;
  frameWrap.dataset.viewport = state.viewport;
  frame.style.inlineSize = size ? `${size[0]}px` : '';
  frame.style.blockSize = size ? `${size[1]}px` : '';
  eventsList.replaceChildren();
}

function propValue(prop: PropSpec): PropValue | undefined {
  return prop.name in state.props ? state.props[prop.name] : prop.default;
}

function setProp(name: string, value: PropValue | undefined): void {
  if (value === undefined) delete state.props[name];
  else state.props[name] = value;
  send({ type: 'sb:update', props: state.props });
}

function numberControl(prop: PropSpec, id: string): HTMLElement {
  const wrap = element('div', { class: 'control' });
  const label = element('label', { for: id }, prop.name);
  const row = element('div', { class: 'row' });
  const range = element('input', { type: 'range', id, name: prop.name });
  const number = element('input', { type: 'number', 'aria-label': `${prop.name}, exact value` });
  for (const input of [range, number]) {
    if (prop.min !== undefined) input.min = String(prop.min);
    if (prop.max !== undefined) input.max = String(prop.max);
    input.step = String(prop.step ?? 'any');
  }
  const value = propValue(prop);
  range.value = number.value = value === undefined ? String(prop.min ?? 0) : String(value);
  row.append(range, number);
  if (prop.optional) {
    // An optional number such as `time` is either set or left out, which matters to the piece.
    const toggle = element('input', { type: 'checkbox', id: `${id}-set` });
    toggle.checked = value !== undefined;
    range.disabled = number.disabled = !toggle.checked;
    const toggleLabel = element('label', { for: `${id}-set`, class: 'check' });
    toggleLabel.prepend(toggle, ' Set');
    toggle.addEventListener('change', () => {
      range.disabled = number.disabled = !toggle.checked;
      setProp(prop.name, toggle.checked ? Number(range.value) : undefined);
    });
    row.append(toggleLabel);
  }
  range.addEventListener('input', () => {
    number.value = range.value;
    setProp(prop.name, Number(range.value));
  });
  number.addEventListener('change', () => {
    range.value = number.value;
    setProp(prop.name, Number(number.value));
  });
  wrap.append(label, row);
  return wrap;
}

function propControl(prop: PropSpec): HTMLElement {
  const id = `prop-${prop.name}`;
  const value = propValue(prop);
  let control: HTMLElement;
  if (prop.type === 'number') {
    control = numberControl(prop, id);
  } else if (prop.type === 'boolean') {
    const input = element('input', { type: 'checkbox', id, name: prop.name });
    input.checked = value === true;
    input.addEventListener('change', () => setProp(prop.name, input.checked));
    const label = element('label', { class: 'check', for: id });
    label.append(input, ` ${prop.name}`);
    control = element('div', { class: 'control' });
    control.append(label);
  } else if (prop.type === 'enum') {
    const select = element('select', { id, name: prop.name });
    for (const option of prop.options ?? [])
      select.append(element('option', { value: option }, option));
    select.value = String(value ?? '');
    select.addEventListener('change', () => setProp(prop.name, select.value));
    control = element('div', { class: 'control' });
    control.append(element('label', { for: id }, prop.name), select);
  } else {
    const input = element('input', { type: 'text', id, name: prop.name });
    input.value = String(value ?? '');
    input.addEventListener('input', () => setProp(prop.name, input.value));
    control = element('div', { class: 'control' });
    control.append(element('label', { for: id }, prop.name), input);
  }
  control.append(element('p', { class: 'hint' }, prop.description));
  return control;
}

function colorControl(name: string, light: string, dark: string): HTMLElement {
  const id = `var-${name}`;
  const wrap = element('div', { class: 'control' });
  const row = element('div', { class: 'row' });
  const text = element('input', { type: 'text', id, placeholder: `${light} / ${dark}` });
  text.value = state.vars[name] ?? '';
  const picker = element('input', { type: 'color', 'aria-label': `${name}, pick a color` });
  const shown = state.theme === 'dark' ? dark : light;
  picker.value = /^#[0-9a-f]{6}$/i.test(shown) ? shown : '#808080';
  const apply = (value: string) => {
    state.vars[name] = value;
    send({ type: 'sb:vars', vars: { [name]: value } });
  };
  text.addEventListener('change', () => apply(text.value.trim()));
  picker.addEventListener('input', () => {
    text.value = picker.value;
    apply(picker.value);
  });
  row.append(text, picker);
  wrap.append(element('label', { for: id }, name), row);
  return wrap;
}

function renderControls(): void {
  const piece = current();
  propsForm.replaceChildren();
  colorsForm.replaceChildren();
  if (!piece) return;
  for (const prop of piece.props) propsForm.append(propControl(prop));
  for (const variable of piece.cssVars) {
    colorsForm.append(colorControl(variable.name, variable.light, variable.dark));
  }
}

function renderPieces(): void {
  const container = byId<HTMLDivElement>('pieces');
  container.replaceChildren();
  if (data.pieces.length === 0) {
    container.append(element('p', {}, 'No pieces yet. Create one with npm run new.'));
    return;
  }
  for (const category of CATEGORIES) {
    const inCategory = data.pieces.filter((piece) => piece.category === category);
    if (inCategory.length === 0) continue;
    container.append(element('h3', {}, category));
    const list = element('ul');
    for (const piece of inCategory) {
      const button = element('button', { type: 'button' }, piece.name);
      if (piece.id === state.piece) button.setAttribute('aria-current', 'true');
      button.addEventListener('click', () => {
        state.piece = piece.id;
        state.props = {};
        state.vars = {};
        renderPieces();
        renderControls();
        loadFrame();
      });
      const item = element('li');
      item.append(button);
      list.append(item);
    }
    container.append(list);
  }
}

function choice<T extends string>(
  fieldset: HTMLFieldSetElement,
  name: string,
  options: Record<T, string>,
  selected: () => T,
  onChange: (value: T) => void,
): void {
  for (const [value, label] of Object.entries(options) as Array<[T, string]>) {
    const input = element('input', { type: 'radio', name, value, id: `${name}-${value}` });
    input.checked = selected() === value;
    input.addEventListener('change', () => onChange(value));
    const wrap = element('label', { for: input.id });
    wrap.append(input, ` ${label}`);
    fieldset.append(wrap);
  }
}

function logEvent(name: string, detail: unknown): void {
  const item = element('li', {}, `${name}: ${JSON.stringify(detail) ?? 'no detail'}`);
  eventsList.prepend(item);
  while (eventsList.children.length > 20) eventsList.lastElementChild?.remove();
  // A bindable prop's change event moves the control too, as two-way binding would.
  const piece = current();
  const bound = piece?.props.find((prop) => `${prop.name}Change` === name);
  if (bound) {
    state.props[bound.name] = detail as PropValue;
    renderControls();
  }
}

window.addEventListener('message', (event) => {
  const target = data.harness[state.framework];
  if (!target || event.origin !== new URL(target).origin || event.source !== frame.contentWindow) {
    return;
  }
  const message = event.data as { type?: string; name?: string; detail?: unknown };
  if (message.type === 'sb:event' && message.name) logEvent(message.name, message.detail);
  if (message.type === 'sb:ready' && Object.keys(state.vars).length > 0) {
    send({ type: 'sb:vars', vars: state.vars });
  }
});

async function start(): Promise<void> {
  readHash();
  const response = await fetch('/pieces.json');
  data = (await response.json()) as Data;
  if (!current()) state.piece = data.pieces[0]?.id ?? '';

  choice(
    byId('framework'),
    'framework',
    FRAMEWORK_LABELS,
    () => state.framework,
    (value) => {
      state.framework = value;
      loadFrame();
    },
  );
  choice(
    byId('theme'),
    'theme',
    { light: 'Light', dark: 'Dark' },
    () => state.theme,
    (value) => {
      state.theme = value;
      loadFrame();
    },
  );
  const viewport = byId<HTMLSelectElement>('viewport');
  for (const [value, { label }] of Object.entries(VIEWPORTS)) {
    viewport.append(element('option', { value }, label));
  }
  viewport.value = state.viewport;
  viewport.addEventListener('change', () => {
    state.viewport = viewport.value;
    loadFrame();
  });
  const reduced = byId<HTMLInputElement>('reduced');
  reduced.checked = state.reduced;
  reduced.addEventListener('change', () => {
    state.reduced = reduced.checked;
    loadFrame();
  });
  const rtl = byId<HTMLInputElement>('rtl');
  rtl.checked = state.rtl;
  rtl.addEventListener('change', () => {
    state.rtl = rtl.checked;
    loadFrame();
  });
  byId('reload').addEventListener('click', loadFrame);

  renderPieces();
  renderControls();
  loadFrame();
}

void start();
