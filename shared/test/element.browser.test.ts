import { afterEach, describe, expect, it } from 'vitest';
import { forwardAttributes, unlessPrevented } from '../runtime/element.ts';

afterEach(() => {
  document.body.replaceChildren();
});

function setup() {
  const host = document.createElement('sb-test-host');
  const control = document.createElement('button');
  host.append(control);
  document.body.append(host);
  return { host, control };
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('forwardAttributes', () => {
  it('moves the page attributes to the control and leaves class, style and props', () => {
    const { host, control } = setup();
    for (const [name, value] of [
      ['id', 'agree'],
      ['aria-describedby', 'hint'],
      ['data-track', 'yes'],
      ['class', 'wide'],
      ['style', 'margin: 1px'],
      ['mark', 'Paid'],
      ['fade-out', ''],
      ['_nghost-ng-c1', ''],
    ]) {
      host.setAttribute(name as string, value as string);
    }
    const stop = forwardAttributes(host, control, ['mark', 'fadeOut']);
    expect(control.id).toBe('agree');
    expect(control.getAttribute('aria-describedby')).toBe('hint');
    expect(control.dataset.track).toBe('yes');
    expect(host.getAttributeNames().sort()).toEqual([
      '_nghost-ng-c1',
      'class',
      'fade-out',
      'mark',
      'style',
    ]);
    expect(control.getAttribute('class')).toBeNull();
    stop();
  });

  it('keeps moving attributes the page adds or changes, until stopped', async () => {
    const { host, control } = setup();
    const stop = forwardAttributes(host, control, []);
    host.setAttribute('title', 'First');
    await settle();
    expect(control.title).toBe('First');
    host.setAttribute('title', 'Second');
    await settle();
    expect(control.title).toBe('Second');
    expect(host.hasAttribute('title')).toBe(false);
    stop();
    host.setAttribute('title', 'Third');
    await settle();
    expect(host.getAttribute('title')).toBe('Third');
    expect(control.title).toBe('Second');
  });
});

describe('unlessPrevented', () => {
  it('acts after the page listeners, and not when one of them prevents the default', async () => {
    const { host, control } = setup();
    let acted = 0;
    control.addEventListener('click', (event) => unlessPrevented(event, () => acted++));
    control.click();
    await settle();
    expect(acted).toBe(1);
    // Added after the component's own listener, on the host, as a page would.
    host.addEventListener('click', (event) => event.preventDefault());
    control.click();
    await settle();
    expect(acted).toBe(1);
  });

  it('can be cancelled before it acts', async () => {
    let acted = false;
    const cancel = unlessPrevented(new Event('click', { cancelable: true }), () => {
      acted = true;
    });
    cancel();
    await settle();
    expect(acted).toBe(false);
  });
});
