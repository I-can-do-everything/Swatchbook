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
import { mount, type ThroughLineOptions, type ThroughLineSide } from '../core/through-line';

@Component({
  selector: 'sb-through-line',
  template: '<ng-content />',
  styleUrl: '../core/through-line.css',
  // The stylesheet is already scoped by its sb- class prefix and cascade layer.
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'sb-through-line' },
})
export class ThroughLineComponent {
  readonly progress = input<number>();
  readonly side = input<ThroughLineSide>();

  private readonly options = computed(() => ({
    progress: this.progress(),
    side: this.side(),
  }));

  constructor() {
    const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    let piece: PieceInstance<ThroughLineOptions> | undefined;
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
