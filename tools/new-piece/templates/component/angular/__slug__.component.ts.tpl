import {
  afterNextRender,
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  inject,
  input,
  model,
  ViewEncapsulation,
  viewChild,
} from '@angular/core';
import { forwardAttributes, unlessPrevented } from '../../../../shared/runtime/element';
import { classes, nextPressed } from '../core/__slug__';

@Component({
  selector: 'sb-__slug__',
  template: `
    <button
      #button
      type="button"
      [class]="classes.root"
      [attr.aria-pressed]="pressed()"
      [disabled]="disabled()"
      (click)="toggle($event)"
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
  private readonly button = viewChild.required<ElementRef<HTMLButtonElement>>('button');
  private destroyed = false;

  constructor() {
    const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    let stopForwarding = () => {};
    // Attributes written on the host, such as aria-describedby or id, belong on the button.
    afterNextRender(() => {
      stopForwarding = forwardAttributes(host, this.button().nativeElement, ['pressed', 'disabled']);
    });
    inject(DestroyRef).onDestroy(() => {
      this.destroyed = true;
      stopForwarding();
    });
  }

  protected toggle(event: Event): void {
    // A (click) handler on the host hears the click after the button does, so the toggle waits
    // to see whether it called preventDefault.
    unlessPrevented(event, () => {
      if (!this.destroyed) this.pressed.set(nextPressed(this.pressed(), this.disabled()));
    });
  }
}
