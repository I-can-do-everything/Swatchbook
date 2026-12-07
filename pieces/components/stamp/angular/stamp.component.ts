import {
  afterNextRender,
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  effect,
  inject,
  input,
  model,
  numberAttribute,
  ViewEncapsulation,
  viewChild,
} from '@angular/core';
import { forwardAttributes, unlessPrevented } from '../../../../shared/runtime/element';
import { classes, mountMark, nextConfirmed, type StampMark, statusText } from '../core/stamp';

@Component({
  selector: 'sb-stamp',
  template: `
    <span [class]="classes.root">
      <button
        #button
        [attr.type]="type()"
        [class]="classes.button"
        [attr.name]="name() ?? null"
        [attr.value]="value() ?? null"
        [disabled]="disabled()"
        (click)="press($event)"
      >
        <span [class]="classes.label"><ng-content /></span>
        <span #stub [class]="classes.stub" aria-hidden="true"></span>
      </button>
      <span [class]="classes.status" role="status">{{ status() }}</span>
    </span>
  `,
  styleUrl: '../core/stamp.css',
  // The stylesheet is already scoped by its sb- class prefix and cascade layer.
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StampComponent {
  /** Two-way bindable: `[(confirmed)]="value"`. */
  readonly confirmed = model(false);
  readonly disabled = input(false, { transform: booleanAttribute });
  readonly mark = input<string | undefined>(undefined);
  readonly seed = input<number | undefined, unknown>(undefined, {
    transform: (value: unknown) => (value === undefined ? undefined : numberAttribute(value)),
  });
  readonly type = input<'submit' | 'button'>('submit');
  readonly name = input<string | undefined>(undefined);
  readonly value = input<string | undefined>(undefined);

  protected readonly classes = classes;
  protected readonly status = computed(() => statusText(this.confirmed(), this.mark()));
  private readonly stub = viewChild.required<ElementRef<HTMLSpanElement>>('stub');
  private readonly button = viewChild.required<ElementRef<HTMLButtonElement>>('button');
  private seal: StampMark | undefined;
  private destroyed = false;

  constructor() {
    const options = computed(() => ({
      confirmed: this.confirmed(),
      mark: this.mark(),
      seed: this.seed(),
    }));
    // afterNextRender never runs during server rendering, so the stamp is only drawn in a browser.
    const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    let stopForwarding = () => {};
    afterNextRender(() => {
      this.seal = mountMark(this.stub().nativeElement, options());
      // Attributes written on <sb-stamp>, such as aria-describedby or id, belong on the button.
      stopForwarding = forwardAttributes(host, this.button().nativeElement, [
        'confirmed',
        'disabled',
        'mark',
        'seed',
        'type',
        'name',
        'value',
      ]);
    });
    effect(() => {
      const next = options();
      this.seal?.update(next);
    });
    inject(DestroyRef).onDestroy(() => {
      this.destroyed = true;
      stopForwarding();
      this.seal?.destroy();
      this.seal = undefined;
    });
  }

  protected press(event: Event): void {
    // A (click) handler on <sb-stamp> hears the click after the button does, so the stamp waits
    // to see whether it called preventDefault.
    unlessPrevented(event, () => {
      if (this.destroyed || this.disabled()) return;
      this.seal?.press();
      this.confirmed.set(nextConfirmed(this.confirmed(), this.disabled()));
    });
  }
}
