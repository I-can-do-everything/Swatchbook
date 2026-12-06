import { clayDemo } from './clay';
import { glassDemo } from './glass';
import { inkDemo } from './ink';
import type { MaterialDemo, Stage } from './kit';
import { lineDemo } from './line';
import { paperDemo } from './paper';
import { printDemo } from './print';

const DEMOS: MaterialDemo[] = [paperDemo, clayDemo, lineDemo, printDemo, inkDemo, glassDemo];

const params = new URLSearchParams(location.search);
const theme =
  params.get('theme') === 'dark' ||
  (!params.get('theme') && matchMedia('(prefers-color-scheme: dark)').matches)
    ? 'dark'
    : 'light';
const current = DEMOS.find((demo) => demo.name === params.get('material')) ?? paperDemo;
const fixedTime = params.has('time') ? Number(params.get('time')) : undefined;
const seed = Number(params.get('seed') ?? 1);

document.documentElement.dataset.theme = theme;
document.title = `${current.title}: Swatchbook materials`;

function link(next: Record<string, string>): string {
  const url = new URL(location.href);
  for (const [key, value] of Object.entries(next)) url.searchParams.set(key, value);
  return `${url.pathname}${url.search}`;
}

const tabs = document.getElementById('materials');
for (const demo of DEMOS) {
  const item = document.createElement('li');
  const anchor = document.createElement('a');
  anchor.href = link({ material: demo.name });
  anchor.textContent = demo.title;
  if (demo === current) anchor.setAttribute('aria-current', 'page');
  item.append(anchor);
  tabs?.append(item);
}

const themes = document.getElementById('theme');
for (const value of ['light', 'dark']) {
  const label = document.createElement('label');
  const input = document.createElement('input');
  input.type = 'radio';
  input.name = 'theme';
  input.value = value;
  input.checked = value === theme;
  input.addEventListener('change', () => location.assign(link({ theme: value })));
  label.append(input, ` ${value[0]?.toUpperCase()}${value.slice(1)}`);
  themes?.append(label);
}

const lede = document.getElementById('lede');
if (lede) lede.textContent = current.lede;

const grid = document.getElementById('swatches');
const ratio = Math.min(devicePixelRatio || 1, 2);
await document.fonts.ready;
for (const swatch of current.swatches) {
  const figure = document.createElement('figure');
  figure.className = 'swatch';
  const element = document.createElement('div');
  element.className = 'swatch__stage';
  const caption = document.createElement('figcaption');
  const name = document.createElement('span');
  name.className = 'swatch__name';
  name.textContent = swatch.name;
  const recipe = document.createElement('span');
  recipe.className = 'swatch__recipe';
  recipe.textContent = swatch.recipe;
  caption.append(name, recipe);
  figure.append(element, caption);
  grid?.append(figure);
  const box = element.getBoundingClientRect();
  const stage: Stage = {
    element,
    width: box.width,
    height: box.height,
    ratio,
    time: fixedTime,
    seed,
  };
  swatch.render(stage);
}
// Two frames let shaders and animations draw their first picture before a screenshot.
requestAnimationFrame(() =>
  requestAnimationFrame(() => {
    document.body.dataset.ready = 'true';
  }),
);
