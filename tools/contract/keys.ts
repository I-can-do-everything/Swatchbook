import type { ElementHandle, Page } from '@playwright/test';

/**
 * The keys that every element of a role answers to, after the ARIA Authoring Practices. The
 * contract tests press them on each element a person can Tab to, whatever piece.json lists, so
 * a component that only works with a mouse fails even when its keyboard steps are thin.
 */
// A list inside the list means any one of those keys will do, because the value may already sit
// at one end.
const ROLE_KEYS: Record<string, Array<string | string[]>> = {
  button: ['Enter', 'Space'],
  link: ['Enter'],
  checkbox: ['Space'],
  switch: ['Space'],
  menuitemcheckbox: ['Space'],
  spinbutton: [['ArrowUp', 'ArrowDown']],
  slider: ['Home', 'ArrowRight', 'End', 'ArrowLeft'],
  textbox: ['a'],
  searchbox: ['a'],
  combobox: ['ArrowDown'],
  // Arrow keys move between the members of a group, so they are pressed only in a group.
  radio: ['ArrowDown'],
  tab: ['ArrowRight'],
};

interface Probe {
  clicks: number;
  events: number;
  markup: string;
  state: string;
  stays: boolean;
}

interface Found {
  role: string;
  name: string;
  /** Members of its radio group or tab list, for radios and tabs. */
  group: number;
  vertical: boolean;
  skip: boolean;
}

interface KeyPage {
  clicks: number;
  read(element: Element): Probe;
  describe(element: Element): Found;
  value(element: Element): { now: number; min: number; max: number } | undefined;
}

/** Runs in the page: counts clicks, stops links from leaving, and reads elements. */
function installKeyPage(): void {
  const roleOf = (element: Element): string => {
    const explicit = element.getAttribute('role')?.trim().split(/\s+/)[0];
    if (explicit) return explicit;
    const tag = element.localName;
    if (tag === 'button') return 'button';
    if (tag === 'a' && element.hasAttribute('href')) return 'link';
    if (tag === 'textarea') return 'textbox';
    if (tag === 'select') return 'select';
    if (tag === 'input') {
      const type = (element as HTMLInputElement).type;
      if (['button', 'submit', 'reset', 'image'].includes(type)) return 'button';
      if (type === 'range') return 'slider';
      if (type === 'number') return 'spinbutton';
      if (type === 'search') return 'searchbox';
      if (type === 'checkbox' || type === 'radio') return type;
      if (['text', 'email', 'tel', 'url', 'password'].includes(type)) return 'textbox';
      return type;
    }
    if ((element as HTMLElement).isContentEditable) return 'textbox';
    return '';
  };
  const page: KeyPage = {
    clicks: 0,
    read(element) {
      const field = element as HTMLInputElement;
      const aria = [...element.attributes]
        .filter((attribute) => attribute.name.startsWith('aria-'))
        .map((attribute) => `${attribute.name}=${attribute.value}`);
      return {
        clicks: page.clicks,
        events: window.__sb?.events.length ?? 0,
        markup: document.querySelector('.harness-stage')?.innerHTML ?? '',
        state: JSON.stringify([field.value, field.checked, field.indeterminate, aria]),
        stays: document.activeElement === element,
      };
    },
    describe(element) {
      const role = roleOf(element);
      let members: Element[] = [];
      if (role === 'radio') {
        const name = element.getAttribute('name');
        members =
          element.localName === 'input' && name
            ? [...document.querySelectorAll(`input[type="radio"][name="${CSS.escape(name)}"]`)]
            : [
                ...(element.closest('[role="radiogroup"]')?.querySelectorAll('[role="radio"]') ??
                  []),
              ];
      } else if (role === 'tab') {
        members = [
          ...(element.closest('[role="tablist"]')?.querySelectorAll('[role="tab"]') ?? []),
        ];
      }
      const field = element as HTMLInputElement;
      const label = (element.getAttribute('aria-label') ?? element.textContent ?? '').trim();
      return {
        role,
        name: label.slice(0, 40) || element.localName,
        group: members.length,
        vertical:
          element.closest('[aria-orientation]')?.getAttribute('aria-orientation') === 'vertical',
        skip:
          element.getAttribute('aria-disabled') === 'true' ||
          element.getAttribute('aria-readonly') === 'true' ||
          field.readOnly === true ||
          field.disabled === true,
      };
    },
    value(element) {
      if (element.localName === 'input') {
        const field = element as HTMLInputElement;
        return {
          now: Number(field.value),
          min: Number(field.min || 0),
          max: Number(field.max || 100),
        };
      }
      const read = (name: string) => element.getAttribute(name);
      const now = read('aria-valuenow');
      const min = read('aria-valuemin');
      const max = read('aria-valuemax');
      if (now === null || min === null || max === null) return undefined;
      return { now: Number(now), min: Number(min), max: Number(max) };
    },
  };
  window.addEventListener(
    'click',
    (event) => {
      if ((event.target as Element | null)?.closest('.harness-stage')) page.clicks++;
    },
    true,
  );
  // A link would leave the harness; its click is all the test needs.
  window.addEventListener('click', (event) => {
    if ((event.target as Element | null)?.closest('.harness-stage a[href]')) {
      event.preventDefault();
    }
  });
  (window as unknown as { __sbKeys: KeyPage }).__sbKeys = page;
}

type Handle = ElementHandle<Element>;

const read = (handle: Handle) =>
  handle.evaluate((element) => (window as unknown as { __sbKeys: KeyPage }).__sbKeys.read(element));

const pause = (page: Page, ms: number) =>
  page.evaluate((time) => new Promise((done) => setTimeout(done, time)), ms);

/** Whether pressing `key` on the element changes anything a person could notice. */
async function answers(page: Page, handle: Handle, key: string, quiet: boolean) {
  await handle.focus();
  await pause(page, 30);
  const before = await read(handle);
  await page.keyboard.press(key);
  await pause(page, 120);
  const after = await read(handle);
  return (
    after.clicks > before.clicks ||
    after.events > before.events ||
    after.state !== before.state ||
    after.stays !== before.stays ||
    (quiet && after.markup !== before.markup)
  );
}

/**
 * Presses the usual keys on every element a person can Tab to inside the piece and returns what
 * did not answer. The page must be open on the piece.
 */
export async function roleKeyFailures(page: Page): Promise<string[]> {
  await page.evaluate(installKeyPage);
  const handles: Handle[] = [];
  await page.locator('#sb-before').focus();
  for (let press = 0; press < 30; press++) {
    await page.keyboard.press('Tab');
    const active = (await page.evaluateHandle(() => document.activeElement)).asElement();
    if (!active) break;
    const inside = await active.evaluate((element) => Boolean(element.closest('.harness-stage')));
    if (!inside) break;
    handles.push(active);
  }

  // A piece whose markup changes by itself, such as one with a timer, cannot use markup changes
  // as an answer.
  const first = handles[0];
  let quiet = true;
  if (first) {
    const before = await read(first);
    await pause(page, 150);
    quiet = (await read(first)).markup === before.markup;
  }

  const failures: string[] = [];
  for (const handle of handles) {
    const found = await handle.evaluate((element) =>
      (window as unknown as { __sbKeys: KeyPage }).__sbKeys.describe(element),
    );
    let keys = ROLE_KEYS[found.role];
    if (!keys || found.skip) continue;
    if ((found.role === 'radio' || found.role === 'tab') && found.group < 2) continue;
    if (found.role === 'tab' && found.vertical) keys = ['ArrowDown'];
    const where = `${found.role} "${found.name}"`;
    for (const entry of keys) {
      if (Array.isArray(entry)) {
        let any = false;
        for (const key of entry) any ||= await answers(page, handle, key, quiet);
        if (!any) failures.push(`${where}: ${entry.join(' and ')} do nothing`);
        continue;
      }
      const key = entry;
      if (found.role === 'slider' && (key === 'End' || key === 'Home')) {
        await handle.focus();
        await page.keyboard.press(key);
        await pause(page, 120);
        const value = await handle.evaluate((element) =>
          (window as unknown as { __sbKeys: KeyPage }).__sbKeys.value(element),
        );
        if (value && value.now !== (key === 'End' ? value.max : value.min)) {
          failures.push(
            `${where}: ${key} does not go to the ${key === 'End' ? 'maximum' : 'minimum'}`,
          );
        }
        continue;
      }
      if (!(await answers(page, handle, key, quiet))) {
        failures.push(`${where}: ${key} does nothing`);
      }
    }
  }
  return failures;
}
