import {
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  input,
  model,
  ViewEncapsulation,
} from '@angular/core';
import { classes, nextPressed } from '../core/__slug__';

@Component({
  selector: 'sb-__slug__',
  template: `
    <button
      type="button"
      [class]="classes.root"
      [attr.aria-pressed]="pressed()"
      [disabled]="disabled()"
      (click)="toggle()"
    >
      <span [class]="classes.label"><ng-content /></span>
    </button>
  `,
  styleUrl: '../core/__slug__.css',
  // The stylesheet is already scoped by its sb- class prefix and cascade layer.
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class __Pascal__Component {
  /** Two-way bindable: `[(pressed)]="value"`. */
  readonly pressed = model(false);
  readonly disabled = input(false, { transform: booleanAttribute });

  protected readonly classes = classes;

  protected toggle(): void {
    this.pressed.set(nextPressed(this.pressed(), this.disabled()));
  }
}
