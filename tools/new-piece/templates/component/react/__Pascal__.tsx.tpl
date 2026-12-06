'use client';

import { type ButtonHTMLAttributes, useState } from 'react';
import { classes, nextPressed } from '../core/__slug__';
import '../core/__slug__.css';

export interface __Pascal__Props
  extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'type' | 'aria-pressed'> {
  /** Controlled pressed state. Leave it out and use defaultPressed to let the button keep its own. */
  pressed?: boolean;
  defaultPressed?: boolean;
  onPressedChange?: (pressed: boolean) => void;
}

export function __Pascal__({
  pressed,
  defaultPressed = false,
  disabled = false,
  onPressedChange,
  onClick,
  className,
  children,
  ...rest
}: __Pascal__Props) {
  const [own, setOwn] = useState(defaultPressed);
  const current = pressed ?? own;

  return (
    <button
      {...rest}
      type="button"
      className={className ? `${classes.root} ${className}` : classes.root}
      aria-pressed={current}
      disabled={disabled}
      onClick={(event) => {
        onClick?.(event);
        const next = nextPressed(current, disabled);
        if (event.defaultPrevented || next === current) return;
        setOwn(next);
        onPressedChange?.(next);
      }}
    >
      <span className={classes.label}>{children}</span>
    </button>
  );
}
