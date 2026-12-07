import { type Component, mount, unmount } from 'svelte';
import { cancel, eventNames, type Props, startHarness } from '../../shared/harness.js';
import '../../shared/harness.css';
import Host from './Host.svelte';
import { pieces } from './pieces.generated.js';

void startHarness<Component<Record<string, unknown>>>({
  framework: 'svelte',
  pieces,
  mount({ piece, stage, props, children, host, emit }) {
    // A $state object makes later prop changes reach the mounted component.
    const state = $state<Record<string, unknown>>({ ...host.attributes, ...props });
    if (host.className) state.class = host.className;
    if (host.cancelClick) state.onclick = cancel;
    for (const name of eventNames(piece.meta)) {
      state[`on${name.toLowerCase()}`] = (detail: unknown) => emit(name, detail);
    }
    const instance = mount(Host, {
      target: stage,
      props: { piece: piece.component, props: state, content: children || undefined },
    });
    return {
      update(next: Props) {
        for (const prop of piece.meta.props) state[prop.name] = next[prop.name];
      },
      unmount() {
        return unmount(instance);
      },
    };
  },
});
