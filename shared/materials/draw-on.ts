/**
 * How far along each of several strokes the pen is when the whole drawing is `progress` (0 to 1)
 * done, drawing them in order at an even speed: a long stroke takes longer than a short one, as
 * it does by hand. `pause` is a gap between strokes, as a share of the total, for the pen lift.
 */
export function strokeProgress(lengths: readonly number[], progress: number, pause = 0): number[] {
  const total = lengths.reduce((sum, length) => sum + length, 0);
  if (total <= 0) return lengths.map(() => (progress >= 1 ? 1 : 0));
  const lift = pause * total;
  const span = total + lift * Math.max(0, lengths.length - 1);
  let pen = Math.min(1, Math.max(0, progress)) * span;
  return lengths.map((length) => {
    const share = length <= 0 ? (pen > 0 ? 1 : 0) : Math.min(1, Math.max(0, pen / length));
    pen -= length + lift;
    return share;
  });
}

/**
 * Shows the first `progress` (0 to 1) of an SVG stroke, as if it were being drawn. The element's
 * length is set to 1 with `pathLength`, so nothing has to be measured, and the stroke is hidden
 * entirely at 0, where a round cap would otherwise leave a dot.
 */
export function drawOn(element: SVGGeometryElement, progress: number): void {
  const p = Math.min(1, Math.max(0, progress));
  if (element.getAttribute('pathLength') !== '1') element.setAttribute('pathLength', '1');
  element.style.strokeDasharray = '1 2';
  element.style.strokeDashoffset = String(1 - p);
  element.style.visibility = p === 0 ? 'hidden' : '';
}

/** Draws several SVG strokes on in order with `strokeProgress`. */
export function drawOnInOrder(
  elements: readonly SVGGeometryElement[],
  progress: number,
  pause = 0,
): void {
  const shares = strokeProgress(
    elements.map((element) => element.getTotalLength()),
    progress,
    pause,
  );
  elements.forEach((element, index) => {
    drawOn(element, shares[index] ?? 0);
  });
}
