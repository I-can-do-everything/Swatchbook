'use client';

import { type HTMLAttributes, useEffect, useRef } from 'react';
import type { PieceInstance } from '../../../../shared/runtime/options';
import { type DioramaOptions, mount } from '../core/diorama';
import '../core/diorama.css';

export interface DioramaProps
  extends Partial<DioramaOptions>,
    Omit<HTMLAttributes<HTMLDivElement>, keyof DioramaOptions> {}

export function Diorama({
  seed,
  time,
  paused,
  speed,
  intensity,
  className,
  children,
  ...rest
}: DioramaProps) {
  const root = useRef<HTMLDivElement>(null);
  const piece = useRef<PieceInstance<DioramaOptions> | null>(null);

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
    <div {...rest} ref={root} className={className ? `sb-diorama ${className}` : 'sb-diorama'}>
      {children}
    </div>
  );
}
