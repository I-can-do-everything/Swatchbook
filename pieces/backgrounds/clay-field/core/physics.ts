import { WEIGHTS } from '../../../../shared/materials/clay-motion';
import { createRandom } from '../../../../shared/runtime/random';

/** Pebbles are lopsided and round, lozenges long with soft ends, slabs flat with rounded shoulders. */
export type Kind = 0 | 1 | 2;

/**
 * One clay form on the table, seen from above. For collisions it is a capsule: a segment of
 * `half` either side of its center along `angle`, swept by `radius`. Lengths are CSS pixels.
 */
export interface Body {
  kind: Kind;
  color: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  spin: number;
  half: number;
  radius: number;
  mass: number;
  /** How far the surface has rolled, so the dents in it travel with it. */
  rollX: number;
  rollY: number;
  /** Flattening along `squashAngle` after a knock, 0 at rest, and its rate of change. */
  squash: number;
  squashRate: number;
  squashAngle: number;
  /** How far the form rocks up off the table while it moves, in pixels, and its rate. */
  lift: number;
  liftRate: number;
  /** Where its dents start in the noise. */
  grain: number;
}

/** Something that pushes forms aside: a finger or the pointer, as a circle. */
export interface Pusher {
  x: number;
  y: number;
  radius: number;
}

export interface Field {
  bodies: Body[];
  width: number;
  height: number;
  /** Fixed steps taken since the start, which keeps the idle knocks on the same schedule. */
  steps: number;
  seed: number;
}

export const STEP = 1 / 120;
/** Seconds between the idle knocks, when nothing else moves the forms. */
const KNOCK_EVERY = 3.4;
const KNOCK_STEPS = Math.round(KNOCK_EVERY / STEP);

/** The forms' size: the field holds 8 to 26 of them, about one per 150 by 150 pixels. */
export function fieldScale(width: number, height: number): { count: number; size: number } {
  const area = Math.max(1, width * height);
  const count = Math.round(Math.min(26, Math.max(8, area / 22500)));
  return { count, size: Math.sqrt(area / count) };
}

/**
 * Lays the forms out the way they end up on a modeler's table: a few loose groups where forms
 * rest against each other, and some strays between them, largest first. Each form goes to the
 * free spot nearest its group's center that it reaches in a few tries. The same seed and size
 * always give the same layout.
 */
export function createField(seed: number, width: number, height: number): Field {
  const random = createRandom(seed);
  const { count, size } = fieldScale(width, height);
  const specs = Array.from({ length: count }, () => {
    const kind = random.pick([0, 0, 0, 1, 2, 2] as const);
    const big = random.next() < 0.15 ? 1.2 : 1;
    const radius = size * random.range(0.1, 0.22) * big * (kind === 2 ? 0.85 : 1);
    const half = kind === 0 ? radius * random.range(0, 0.25) : radius * random.range(0.4, 0.8);
    // Pale clay most often, then the three accent clays.
    const color = random.pick([0, 0, 0, 1, 1, 2, 3, 3]);
    return { kind, radius, half, color };
  }).sort((a, b) => b.radius + b.half - (a.radius + a.half));
  // Groups spread across the long side of the table, so no half of it is left bare.
  const across = width >= height;
  const groupCount = Math.max(2, Math.round(count / 6));
  const groups = Array.from({ length: groupCount }, (_, index) => {
    const along = (index + random.range(0.3, 0.7)) / groupCount;
    const side = random.range(0.25, 0.75);
    return { x: (across ? along : side) * width, y: (across ? side : along) * height };
  });
  const bodies: Body[] = [];
  for (const spec of specs) {
    const reach = spec.radius + spec.half;
    // About one form in four strays from the groups.
    const stray = random.next() < 0.25;
    const group = random.pick(groups);
    const spread = stray ? Math.max(width, height) : size * 1.1;
    let best: { x: number; y: number; angle: number; score: number } | undefined;
    for (let attempt = 0; attempt < 40; attempt++) {
      const x = group.x + random.gaussian() * spread;
      const y = group.y + random.gaussian() * spread;
      if (x < reach || y < reach || x > width - reach || y > height - reach) continue;
      const candidate = {
        x,
        y,
        angle: random.range(0, Math.PI),
        score: Math.hypot(x - group.x, y - group.y),
      };
      const probe = makeBody(spec.kind, spec.color, spec.radius, spec.half, candidate, 0);
      // Nearly touching is fine, as clay rests against clay; overlapping is not.
      if (bodies.some((other) => separation(probe, other) < 1.5)) continue;
      if (stray)
        candidate.score = -Math.min(...bodies.map((other) => separation(probe, other)), size);
      if (!best || candidate.score < best.score) best = candidate;
    }
    if (best) {
      bodies.push(
        makeBody(spec.kind, spec.color, spec.radius, spec.half, best, random.range(0, 99)),
      );
    }
  }
  return { bodies, width, height, steps: 0, seed };
}

function makeBody(
  kind: Kind,
  color: number,
  radius: number,
  half: number,
  at: { x: number; y: number; angle: number },
  grain: number,
): Body {
  return {
    kind,
    color,
    x: at.x,
    y: at.y,
    vx: 0,
    vy: 0,
    angle: at.angle,
    spin: 0,
    half,
    radius,
    // Clay is dense: mass goes with the area of the form.
    mass: (radius * radius * Math.PI + 4 * half * radius) / 1000,
    rollX: 0,
    rollY: 0,
    squash: 0,
    squashRate: 0,
    squashAngle: 0,
    lift: 0,
    liftRate: 0,
    grain,
  };
}

/** Moves the forms to a new field size, keeping where they sit as a share of it. */
export function resizeField(field: Field, width: number, height: number): void {
  const sx = width / Math.max(1, field.width);
  const sy = height / Math.max(1, field.height);
  for (const body of field.bodies) {
    body.x *= sx;
    body.y *= sy;
  }
  field.width = width;
  field.height = height;
}

function segment(body: Body): [number, number, number, number] {
  const dx = Math.cos(body.angle) * body.half;
  const dy = Math.sin(body.angle) * body.half;
  return [body.x - dx, body.y - dy, body.x + dx, body.y + dy];
}

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

/** The closest point on the segment from (ax, ay) to (bx, by) to the point (px, py). */
function closest(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  px: number,
  py: number,
): [number, number] {
  const dx = bx - ax;
  const dy = by - ay;
  const length = dx * dx + dy * dy;
  const t = length > 0 ? clamp01(((px - ax) * dx + (py - ay) * dy) / length) : 0;
  return [ax + dx * t, ay + dy * t];
}

/**
 * The closest points of two segments, by alternating projections, which settles in a few
 * rounds for segments as short as these.
 */
function closestPair(a: Body, b: Body): [number, number, number, number] {
  const [ax, ay, bx, by] = segment(a);
  const [cx, cy, dx, dy] = segment(b);
  let [qx, qy] = closest(cx, cy, dx, dy, a.x, a.y);
  let [px, py] = closest(ax, ay, bx, by, qx, qy);
  for (let round = 0; round < 3; round++) {
    [qx, qy] = closest(cx, cy, dx, dy, px, py);
    [px, py] = closest(ax, ay, bx, by, qx, qy);
  }
  return [px, py, qx, qy];
}

/** The gap between two forms' outlines; negative when they overlap. */
export function separation(a: Body, b: Body): number {
  const [px, py, qx, qy] = closestPair(a, b);
  return Math.hypot(qx - px, qy - py) - a.radius - b.radius;
}

function knock(body: Body, nx: number, ny: number, depth: number, impulse: number): void {
  body.squashAngle = Math.atan2(ny, nx);
  // A harder knock flattens the clay more, up to about a fifth.
  body.squashRate += Math.min(2.4, (impulse / body.mass) * 0.004 + depth * 0.02);
}

/**
 * Pushes `body` out of contact along the normal (nx, ny) by `depth`, with an impulse that stops
 * it moving into the contact, applied at (px, py) so an off-center knock turns it.
 */
function resolve(
  body: Body,
  nx: number,
  ny: number,
  depth: number,
  px: number,
  py: number,
  pushX: number,
  pushY: number,
  share: number,
): void {
  body.x += nx * depth * share;
  body.y += ny * depth * share;
  const closing = (body.vx - pushX) * nx + (body.vy - pushY) * ny;
  if (closing >= 0) return;
  // Clay barely rebounds: almost all the closing speed is lost.
  const change = -closing * 1.05;
  body.vx += nx * change;
  body.vy += ny * change;
  const arm = (px - body.x) * ny - (py - body.y) * nx;
  const inertia = (body.radius + body.half) ** 2 * 0.5;
  body.spin += (-arm * change) / inertia;
  knock(body, nx, ny, depth, change * body.mass);
}

function collide(a: Body, b: Body): void {
  const [px, py, qx, qy] = closestPair(a, b);
  let nx = qx - px;
  let ny = qy - py;
  const distance = Math.hypot(nx, ny);
  const depth = a.radius + b.radius - distance;
  if (depth <= 0) return;
  if (distance > 1e-6) {
    nx /= distance;
    ny /= distance;
  } else {
    nx = 1;
    ny = 0;
  }
  const total = a.mass + b.mass;
  const contactX = px + nx * a.radius;
  const contactY = py + ny * a.radius;
  // Each takes the other's velocity as the frame the contact is measured in, weighted by mass,
  // so a heavy slab shoves a pebble and a pebble barely moves a slab.
  const mvx = (a.vx * a.mass + b.vx * b.mass) / total;
  const mvy = (a.vy * a.mass + b.vy * b.mass) / total;
  resolve(a, -nx, -ny, depth, contactX, contactY, mvx, mvy, b.mass / total);
  resolve(b, nx, ny, depth, contactX, contactY, mvx, mvy, a.mass / total);
}

function push(body: Body, pusher: Pusher, pushX: number, pushY: number): void {
  const [ax, ay, bx, by] = segment(body);
  const [cx, cy] = closest(ax, ay, bx, by, pusher.x, pusher.y);
  let nx = cx - pusher.x;
  let ny = cy - pusher.y;
  const distance = Math.hypot(nx, ny);
  const depth = pusher.radius + body.radius - distance;
  if (depth <= 0) return;
  if (distance > 1e-6) {
    nx /= distance;
    ny /= distance;
  } else {
    nx = 0;
    ny = -1;
  }
  resolve(body, nx, ny, depth, cx - nx * body.radius, cy - ny * body.radius, pushX, pushY, 1);
}

function wall(body: Body, width: number, height: number): void {
  const [ax, ay, bx, by] = segment(body);
  const r = body.radius;
  const left = Math.min(ax, bx) - r;
  const right = Math.max(ax, bx) + r;
  const top = Math.min(ay, by) - r;
  const bottom = Math.max(ay, by) + r;
  if (left < 0) resolve(body, 1, 0, -left, body.x - r, body.y, 0, 0, 1);
  if (right > width) resolve(body, -1, 0, right - width, body.x + r, body.y, 0, 0, 1);
  if (top < 0) resolve(body, 0, 1, -top, body.x, body.y - r, 0, 0, 1);
  if (bottom > height) resolve(body, 0, -1, bottom - height, body.x, body.y + r, 0, 0, 1);
}

const SQUASH = WEIGHTS.medium;
const LIFT = WEIGHTS.heavy;

/**
 * One fixed step of `STEP` seconds. `from` and `to` are where a pusher was at the start and the
 * end of the step, so a fast pointer cannot jump over a form; `strength` scales the idle knocks.
 */
export function stepField(field: Field, from: Pusher | null, to: Pusher | null, strength: number) {
  const dt = STEP;
  const { bodies } = field;
  field.steps++;
  if (strength > 0 && field.steps % KNOCK_STEPS === 0 && bodies.length > 0) {
    // When nobody touches the table, a form is flicked now and then, so the field shows how it
    // moves: it slides, knocks into its neighbors and settles.
    const random = createRandom(field.seed * 7919 + field.steps / KNOCK_STEPS);
    const body = random.pick(bodies);
    const toward = Math.atan2(field.height / 2 - body.y, field.width / 2 - body.x);
    const angle = toward + random.range(-1.2, 1.2);
    const speed = (120 + 160 * strength) * random.range(0.8, 1.2);
    body.vx += Math.cos(angle) * speed;
    body.vy += Math.sin(angle) * speed;
    body.spin += random.range(-1.5, 1.5);
  }
  for (const body of bodies) {
    body.x += body.vx * dt;
    body.y += body.vy * dt;
    body.angle += body.spin * dt;
    // Round forms roll and their surface travels; long ones roll only across their length, and
    // slabs slide.
    if (body.kind !== 2) {
      const along =
        body.kind === 0 ? 0 : body.vx * Math.cos(body.angle) + body.vy * Math.sin(body.angle);
      body.rollX += (body.vx - along * Math.cos(body.angle)) * dt;
      body.rollY += (body.vy - along * Math.sin(body.angle)) * dt;
    }
  }
  if (from && to) {
    const pushX = (to.x - from.x) / dt;
    const pushY = (to.y - from.y) / dt;
    for (const body of bodies) push(body, to, pushX, pushY);
  }
  for (let round = 0; round < 2; round++) {
    for (let i = 0; i < bodies.length; i++) {
      for (let j = i + 1; j < bodies.length; j++) {
        const a = bodies[i] as Body;
        const b = bodies[j] as Body;
        // A cheap test on the bounding circles before the segment test.
        const reach = a.radius + a.half + b.radius + b.half;
        if (Math.abs(a.x - b.x) < reach && Math.abs(a.y - b.y) < reach) collide(a, b);
      }
    }
    for (const body of bodies) wall(body, field.width, field.height);
  }
  for (const body of bodies) {
    // Clay drags on the table: a steady friction that brings it to a full stop, plus a little
    // drag that grows with speed. Nothing glides.
    const speed = Math.hypot(body.vx, body.vy);
    const slowed = Math.max(0, speed - 520 * dt) * Math.exp(-2.2 * dt);
    const keep = speed > 0 ? slowed / speed : 0;
    body.vx *= keep;
    body.vy *= keep;
    const turning = Math.abs(body.spin);
    const spun = Math.max(0, turning - 7 * dt) * Math.exp(-2 * dt);
    body.spin = turning > 0 ? (body.spin * spun) / turning : 0;
    body.squashRate +=
      ((-SQUASH.stiffness * body.squash - SQUASH.damping * body.squashRate) / SQUASH.mass) * dt;
    body.squash = Math.min(0.22, Math.max(-0.08, body.squash + body.squashRate * dt));
    // A form rocks up off the table a little while it moves fast and sinks back as it stops,
    // which is what loosens and then tightens its contact shadow.
    const rock = Math.min(5, speed * 0.012) - body.lift;
    body.liftRate += ((LIFT.stiffness * rock - LIFT.damping * body.liftRate) / LIFT.mass) * dt;
    body.lift = Math.max(0, body.lift + body.liftRate * dt);
  }
}

/** Whether anything is still moving, so a frame can be skipped when the table is at rest. */
export function moving(field: Field): boolean {
  return field.bodies.some(
    (body) =>
      Math.abs(body.vx) + Math.abs(body.vy) > 0.01 ||
      Math.abs(body.spin) > 1e-4 ||
      Math.abs(body.squash) > 1e-4 ||
      Math.abs(body.squashRate) > 1e-3 ||
      body.lift > 0.01,
  );
}
