'use client';

import { type HTMLAttributes, useEffect, useRef } from 'react';
import type { PieceInstance } from '../../../../shared/runtime/options';
import { mount, type ThroughLineOptions } from '../core/through-line';
import '../core/through-line.css';

export interface ThroughLineProps
  extends Partial<ThroughLineOptions>,
    Omit<HTMLAttributes<HTMLDivElement>, keyof ThroughLineOptions> {}

export function ThroughLine({ progress, side, className, children, ...rest }: ThroughLineProps) {
  const root = useRef<HTMLDivElement>(null);
  const piece = useRef<PieceInstance<ThroughLineOptions> | null>(null);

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
    piece.current?.update({ progress, side });
  }, [progress, side]);

  return (
    <div
      {...rest}
      ref={root}
      className={className ? `sb-through-line ${className}` : 'sb-through-line'}
    >
      {children}
    </div>
  );
}
