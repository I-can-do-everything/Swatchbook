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
import { type __Pascal__Options, mount } from '../core/__slug__';

@Component({
  selector: 'sb-__slug__',
  template: '<ng-content />',
  styleUrl: '../core/__slug__.css',
  // The stylesheet is already scoped by its sb- class prefix and cascade layer.
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'sb-__slug__' },
})
export class __Pascal__Component {
  readonly seed = input<number>();
  readonly time = input<number>();
  readonly paused = input(false, { transform: booleanAttribute });
  readonly speed = input<number>();
  readonly intensity = input<number>();

  private readonly options = computed(() => ({
    seed: this.seed(),
    time: this.time(),
    paused: this.paused(),
    speed: this.speed(),
    intensity: this.intensity(),
  }));

  constructor() {
    const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    let piece: PieceInstance<__Pascal__Options> | undefined;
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
