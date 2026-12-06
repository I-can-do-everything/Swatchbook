import { describe, expect, it } from 'vitest';
import { createSpring } from '../runtime/spring.ts';

function run(spring: ReturnType<typeof createSpring>, seconds: number, dt = 1 / 60) {
  const values: number[] = [];
  for (let t = 0; t < seconds; t += dt) values.push(spring.step(dt));
  return values;
}

describe('createSpring', () => {
  it('moves to the target and settles exactly on it', () => {
    const spring = createSpring(0);
    spring.target = 100;
    run(spring, 3);
    expect(spring.value).toBe(100);
    expect(spring.velocity).toBe(0);
    expect(spring.settled).toBe(true);
  });

  it('overshoots when damping is low and not when it is high', () => {
    const bouncy = createSpring(0, { stiffness: 300, damping: 6 });
    bouncy.target = 1;
    expect(Math.max(...run(bouncy, 2))).toBeGreaterThan(1.2);
    const firm = createSpring(0, { stiffness: 300, damping: 60 });
    firm.target = 1;
    expect(Math.max(...run(firm, 2))).toBeLessThanOrEqual(1.0001);
  });

  it('gives nearly the same path at 30, 60 and 144 frames per second', () => {
    const results = [30, 60, 144].map((fps) => {
      const spring = createSpring(0);
      spring.target = 1;
      run(spring, 0.25, 1 / fps);
      return spring.value;
    });
    expect(Math.abs((results[0] ?? 0) - (results[2] ?? 0))).toBeLessThan(0.05);
  });

  it('stays stable after a long stall', () => {
    const spring = createSpring(0, { stiffness: 1000, damping: 10 });
    spring.target = 1;
    spring.step(5);
    expect(Number.isFinite(spring.value)).toBe(true);
    expect(Math.abs(spring.value)).toBeLessThan(10);
  });

  it('snaps to a value without motion', () => {
    const spring = createSpring(0);
    spring.target = 5;
    spring.step(0.05);
    spring.snap();
    expect(spring.value).toBe(5);
    expect(spring.velocity).toBe(0);
    spring.snap(2);
    expect(spring.target).toBe(2);
  });
});
