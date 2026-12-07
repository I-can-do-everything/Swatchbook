'use client';

import { type HTMLAttributes, useEffect, useRef } from 'react';
import type { PieceInstance } from '../../../../shared/runtime/options';
import { type InkBleedOptions, mount } from '../core/ink-bleed';
import '../core/ink-bleed.css';

export interface InkBleedProps
  extends Partial<InkBleedOptions>,
    Omit<HTMLAttributes<HTMLDivElement>, keyof InkBleedOptions> {}

export function InkBleed({
  seed,
  progress,
  intensity,
  className,
  children,
  ...rest
}: InkBleedProps) {
  const root = useRef<HTMLDivElement>(null);
  const piece = useRef<PieceInstance<InkBleedOptions> | null>(null);

  useEffect(() => {
    if (!root.current) return;
    const instance = mount(root.current);
    piece.current = instance;
    return () => {
      instance.destroy();
      piece.current = null;
    };
  }, []);

  // Runs after the mount effect in the same commit, so the first frame already has these values.
  useEffect(() => {
    piece.current?.update({ seed, progress, intensity });
  }, [seed, progress, intensity]);

  return (
    <div {...rest} ref={root} className={className ? `sb-ink-bleed ${className}` : 'sb-ink-bleed'}>
      {children}
    </div>
  );
}
