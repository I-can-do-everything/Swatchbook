'use client';

import { type HTMLAttributes, useEffect, useRef } from 'react';
import type { PieceInstance } from '../../../../shared/runtime/options';
import { mount, type PoolLightOptions } from '../core/pool-light';
import '../core/pool-light.css';

export interface PoolLightProps
  extends Partial<PoolLightOptions>,
    Omit<HTMLAttributes<HTMLDivElement>, keyof PoolLightOptions> {}

export function PoolLight({
  seed,
  time,
  paused,
  speed,
  intensity,
  floor,
  className,
  children,
  ...rest
}: PoolLightProps) {
  const root = useRef<HTMLDivElement>(null);
  const piece = useRef<PieceInstance<PoolLightOptions> | null>(null);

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
    piece.current?.update({ seed, time, paused, speed, intensity, floor });
  }, [seed, time, paused, speed, intensity, floor]);

  return (
    <div
      {...rest}
      ref={root}
      className={className ? `sb-pool-light ${className}` : 'sb-pool-light'}
    >
      {children}
    </div>
  );
}
