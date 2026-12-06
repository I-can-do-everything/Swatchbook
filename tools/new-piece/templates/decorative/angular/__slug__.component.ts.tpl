import { __angularImports__ } from '@angular/core';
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
__angularInputs__

  private readonly options = computed(() => ({
__angularOptions__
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
