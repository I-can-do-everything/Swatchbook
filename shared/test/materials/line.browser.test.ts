import { describe, expect, it } from 'vitest';
import { animateDrawOn, drawOn, drawOnInOrder } from '../../materials/draw-on';
import { linkGlsl } from '../../materials/glsl';
import { strokeDashed } from '../../materials/line';
import { lineGlsl } from '../../materials/line-glsl';
import { pixelAt, renderFragment, testContext } from './render';

describe('line recipes', () => {
  it('compiles the line shader chunk and draws a solid stroke', async () => {
    const pixels = await renderFragment(
      `${linkGlsl(lineGlsl)}
void main() {
  vec2 p = gl_FragCoord.xy;
  float ink = sbSegmentButt(p, vec2(2.0, 8.0), vec2(30.0, 8.0), 2.0, 1.0);
  ink = max(ink, sbHatchTone(p, 0.5, 4.0, 1.0, 1.0) * step(12.0, p.y));
  ink = max(ink, sbStroke(length(p - vec2(16.0)) - 6.0, 1.0, 1.0));
  ink = max(ink, sbStroke(sbSegment(p, vec2(0.0), vec2(4.0)), 1.0, 1.0) * sbHatch(p, 0.7, 3.0, 1.0, 1.0));
  outColor = vec4(vec3(ink), 1.0);
}`,
      32,
      16,
    );
    expect(pixels[(8 * 32 + 16) * 4]).toBe(255);
  });

  it('draws dashes that begin and end on the line ends', () => {
    const context = testContext(103, 10);
    context.strokeStyle = '#000';
    context.lineWidth = 2;
    strokeDashed(
      context,
      [
        [1, 5],
        [102, 5],
      ],
      9,
      4,
    );
    expect(pixelAt(context, 2, 5)[3]).toBeGreaterThan(200);
    expect(pixelAt(context, 101, 5)[3]).toBeGreaterThan(200);
  });

  it('draws SVG strokes on in order, hiding what has not started', () => {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    const paths = ['M0 0 L100 0', 'M0 10 L100 10'].map((d) => {
      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      path.setAttribute('d', d);
      svg.append(path);
      return path;
    });
    document.body.append(svg);
    drawOnInOrder(paths, 0.25);
    expect(paths[0]?.style.strokeDashoffset).toBe('0.5');
    expect(paths[1]?.style.visibility).toBe('hidden');
    drawOn(paths[1] as SVGPathElement, 1);
    expect(paths[1]?.getAttribute('pathLength')).toBe('1');
    expect(paths[1]?.style.strokeDashoffset).toBe('0');
    svg.remove();
  });

  it('animates a stroke on, hidden at the start and whole at the end', () => {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', 'M0 0 L100 0');
    path.style.stroke = '#000';
    svg.append(path);
    document.body.append(svg);
    const animation = animateDrawOn(path, { easing: 'linear' });
    animation.pause();
    const at = (seconds: number) => {
      animation.currentTime = seconds * 1000;
      const style = getComputedStyle(path);
      return [Number.parseFloat(style.strokeDashoffset), style.visibility];
    };
    expect(path.getAttribute('pathLength')).toBe('1');
    expect(path.style.strokeDasharray).toBe('1, 2');
    expect(at(0)).toEqual([1, 'hidden']);
    expect(at(0.25)).toEqual([0.75, 'visible']);
    expect(at(1)).toEqual([0, 'visible']);
    animation.cancel();
    svg.remove();
  });
});
