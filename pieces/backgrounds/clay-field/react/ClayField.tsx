'use client';

import { type HTMLAttributes, useEffect, useRef } from 'react';
import type { PieceInstance } from '../../../../shared/runtime/options';
import { type ClayFieldOptions, mount } from '../core/clay-field';
import '../core/clay-field.css';

export interface ClayFieldProps
  extends Partial<ClayFieldOptions>,
    Omit<HTMLAttributes<HTMLDivElement>, keyof ClayFieldOptions> {}

export function ClayField({
  seed,
  time,
  paused,
  speed,
  intensity,
  nudgeEvery,
  className,
  children,
  ...rest
}: ClayFieldProps) {
  const root = useRef<HTMLDivElement>(null);
  const piece = useRef<PieceInstance<ClayFieldOptions> | null>(null);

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
    piece.current?.update({ seed, time, paused, speed, intensity, nudgeEvery });
  }, [seed, time, paused, speed, intensity, nudgeEvery]);

  return (
    <div
      {...rest}
      ref={root}
      className={className ? `sb-clay-field ${className}` : 'sb-clay-field'}
    >
      {children}
    </div>
  );
}
