import {
  afterNextRender,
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
import { type InkBleedOptions, mount } from '../core/ink-bleed';

@Component({
  selector: 'sb-ink-bleed',
  template: '<ng-content />',
  styleUrl: '../core/ink-bleed.css',
  // The stylesheet is already scoped by its sb- class prefix and cascade layer.
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'sb-ink-bleed' },
})
export class InkBleedComponent {
  readonly seed = input<number>();
  readonly progress = input<number>();
  readonly intensity = input<number>();

  private readonly options = computed(() => ({
    seed: this.seed(),
    progress: this.progress(),
    intensity: this.intensity(),
  }));

  constructor() {
    const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    let piece: PieceInstance<InkBleedOptions> | undefined;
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
