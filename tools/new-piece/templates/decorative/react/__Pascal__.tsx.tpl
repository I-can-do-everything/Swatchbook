'use client';

import { type HTMLAttributes, useEffect, useRef } from 'react';
import type { PieceInstance } from '../../../../shared/runtime/options';
import { type __Pascal__Options, mount } from '../core/__slug__';
import '../core/__slug__.css';

export interface __Pascal__Props
  extends Partial<__Pascal__Options>,
    Omit<HTMLAttributes<HTMLDivElement>, keyof __Pascal__Options> {}

export function __Pascal__({
  seed,
  time,
  paused,
  speed,
  intensity,
  className,
  children,
  ...rest
}: __Pascal__Props) {
  const root = useRef<HTMLDivElement>(null);
  const piece = useRef<PieceInstance<__Pascal__Options> | null>(null);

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
    piece.current?.update({ seed, time, paused, speed, intensity });
  }, [seed, time, paused, speed, intensity]);

  return (
    <div {...rest} ref={root} className={className ? `sb-__slug__ ${className}` : 'sb-__slug__'}>
      {children}
    </div>
  );
}
