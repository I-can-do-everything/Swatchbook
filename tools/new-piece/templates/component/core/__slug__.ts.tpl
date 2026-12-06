/** Class names shared by every framework version, so the stylesheet has one source. */
export const classes = {
  root: 'sb-__slug__',
  label: 'sb-__slug____label',
} as const;

/** The pressed state after a press. A disabled toggle keeps its state. */
export function nextPressed(pressed: boolean, disabled: boolean): boolean {
  return disabled ? pressed : !pressed;
}
