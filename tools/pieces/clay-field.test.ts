import { describe, expect, it } from 'vitest';
import {
  createField,
  moving,
  resizeField,
  STEP,
  separation,
  stepField,
} from '../../pieces/backgrounds/clay-field/core/physics.ts';

const run = (field: ReturnType<typeof createField>, seconds: number, strength = 0) => {
  for (let step = 0; step < Math.round(seconds / STEP); step++)
    stepField(field, null, null, strength);
};

describe('Clay field physics', () => {
  it('lays out the same forms for the same seed, none overlapping, all on the table', () => {
    const field = createField(7, 1440, 900);
    expect(createField(7, 1440, 900)).toEqual(field);
    expect(field.bodies.length).toBeGreaterThanOrEqual(16);
    for (const [index, body] of field.bodies.entries()) {
      for (const other of field.bodies.slice(index + 1)) {
        expect(separation(body, other)).toBeGreaterThan(1);
      }
      expect(body.x).toBeGreaterThan(0);
      expect(body.x).toBeLessThan(1440);
    }
    expect(createField(8, 1440, 900)).not.toEqual(field);
  });

  it('holds fewer, smaller forms on a phone', () => {
    const phone = createField(1, 390, 844);
    expect(phone.bodies.length).toBeLessThan(createField(1, 1440, 900).bodies.length);
    expect(phone.bodies.length).toBeGreaterThanOrEqual(8);
  });

  it('moves a form out of the way of a pusher and lets it come to a full stop', () => {
    const field = createField(3, 1200, 800);
    const body = field.bodies[0];
    if (!body) throw new Error('no forms');
    const start = { x: body.x, y: body.y };
    // Sweep a finger through the form from its left.
    for (let step = 0; step < 30; step++) {
      const from = { x: body.x - 80 + step * 4, y: body.y, radius: 30 };
      const to = { x: from.x + 4, y: body.y, radius: 30 };
      stepField(field, from, to, 0);
    }
    expect(Math.hypot(body.x - start.x, body.y - start.y)).toBeGreaterThan(10);
    run(field, 3);
    expect(moving(field)).toBe(false);
  });

  it('settles without floating: a knocked form stops within a second and a half', () => {
    const field = createField(5, 1200, 800);
    const body = field.bodies[2];
    if (!body) throw new Error('no forms');
    body.vx = 400;
    run(field, 1.5);
    expect(Math.hypot(body.vx, body.vy)).toBe(0);
  });

  it('squashes a form that is hit and lets it recover', () => {
    const field = createField(5, 1200, 800);
    const [a, b] = field.bodies;
    if (!a || !b) throw new Error('no forms');
    b.x = a.x + a.radius + a.half + b.radius + b.half + 4;
    b.y = a.y;
    a.vx = 600;
    let most = 0;
    for (let step = 0; step < 60; step++) {
      stepField(field, null, null, 0);
      most = Math.max(most, a.squash, b.squash);
    }
    expect(most).toBeGreaterThan(0.02);
    run(field, 3);
    expect(Math.abs(a.squash) + Math.abs(b.squash)).toBeLessThan(0.001);
  });

  it('nudges a form now and then when asked to, the same way every time', () => {
    const one = createField(2, 1200, 800);
    const two = createField(2, 1200, 800);
    run(one, 4, 3);
    run(two, 4, 3);
    expect(one).toEqual(two);
    expect(one.bodies).not.toEqual(createField(2, 1200, 800).bodies);
  });

  it('leaves the forms still when nudges are off, as they are by default', () => {
    const field = createField(2, 1200, 800);
    run(field, 8, 0);
    expect(field.bodies).toEqual(createField(2, 1200, 800).bodies);
  });

  it('waits for a quiet spell after a touch before it nudges', () => {
    const field = createField(2, 1200, 800);
    const far = { x: -500, y: -500, radius: 10 };
    // A pointer over the table, touching nothing, for the first two seconds.
    for (let step = 0; step < Math.round(2 / STEP); step++) stepField(field, far, far, 3);
    run(field, 2.9, 3);
    expect(moving(field)).toBe(false);
    run(field, 0.2, 3);
    expect(moving(field)).toBe(true);
  });

  it('keeps the forms where they were, as a share of the table, when it is resized', () => {
    const field = createField(4, 1000, 500);
    const body = field.bodies[0];
    if (!body) throw new Error('no forms');
    const u = body.x / 1000;
    resizeField(field, 2000, 500);
    expect(body.x / 2000).toBeCloseTo(u, 10);
  });
});
