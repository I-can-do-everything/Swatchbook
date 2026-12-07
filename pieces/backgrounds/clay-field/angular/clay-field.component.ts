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
  ViewEncapsulation,
} from '@angular/core';
import type { PieceInstance } from '../../../../shared/runtime/options';
import { type ClayFieldOptions, mount } from '../core/clay-field';

@Component({
  selector: 'sb-clay-field',
  template: '<ng-content />',
  styleUrl: '../core/clay-field.css',
  // The stylesheet is already scoped by its sb- class prefix and cascade layer.
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'sb-clay-field' },
})
export class ClayFieldComponent {
  readonly seed = input<number>();
  readonly time = input<number>();
  readonly paused = input(false, { transform: booleanAttribute });
  readonly speed = input<number>();
  readonly intensity = input<number>();
  readonly nudgeEvery = input<number>();

  private readonly options = computed(() => ({
    seed: this.seed(),
    time: this.time(),
    paused: this.paused(),
    speed: this.speed(),
    intensity: this.intensity(),
    nudgeEvery: this.nudgeEvery(),
  }));

  constructor() {
    const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    let piece: PieceInstance<ClayFieldOptions> | undefined;
    // afterNextRender never runs during server rendering, so the piece only mounts in a browser.
    afterNextRender(() => {
      piece = mount(host, this.options());
    });
    effect(() => {
      const options = this.options();
      piece?.update(options);
    });
    inject(DestroyRef).onDestroy(() => {
      piece?.destroy();
      piece = undefined;
    });
  }
}
