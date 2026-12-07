'use client';

import { type ButtonHTMLAttributes, useEffect, useRef, useState } from 'react';
import { classes, mountMark, nextConfirmed, type StampMark, statusText } from '../core/stamp';
import '../core/stamp.css';

export interface StampProps
  extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'type' | 'name' | 'value'> {
  /** Controlled state. Leave it out and use defaultConfirmed to let the button keep its own. */
  confirmed?: boolean;
  defaultConfirmed?: boolean;
  onConfirmedChange?: (confirmed: boolean) => void;
  /** The word set in the stamp, in capitals, up to 20 characters. An empty string prints a check. */
  mark?: string;
  seed?: number;
  type?: 'submit' | 'button';
  name?: string;
  value?: string;
}

export function Stamp({
  confirmed,
  defaultConfirmed = false,
  onConfirmedChange,
  mark,
  seed,
  type = 'submit',
  disabled = false,
  onClick,
  className,
  children,
  ...rest
}: StampProps) {
  const [own, setOwn] = useState(defaultConfirmed);
  const current = confirmed ?? own;
  const stub = useRef<HTMLSpanElement>(null);
  const seal = useRef<StampMark | null>(null);

  useEffect(() => {
    if (!stub.current) return;
    const instance = mountMark(stub.current);
    seal.current = instance;
    return () => {
      instance.destroy();
      seal.current = null;
    };
  }, []);

  // Runs after the mount effect in the same commit, so the first impression has these values.
  useEffect(() => {
    seal.current?.update({ confirmed: current, mark, seed });
  }, [current, mark, seed]);

  return (
    <span className={className ? `${classes.root} ${className}` : classes.root}>
      <button
        {...rest}
        type={type}
        className={classes.button}
        disabled={disabled}
        onClick={(event) => {
          onClick?.(event);
          if (event.defaultPrevented || disabled) return;
          seal.current?.press();
          const next = nextConfirmed(current, disabled);
          if (next === current) return;
          setOwn(next);
          onConfirmedChange?.(next);
        }}
      >
        <span className={classes.label}>{children}</span>
        <span ref={stub} className={classes.stub} aria-hidden="true" />
      </button>
      <span className={classes.status} role="status">
        {statusText(current, mark)}
      </span>
    </span>
  );
}
