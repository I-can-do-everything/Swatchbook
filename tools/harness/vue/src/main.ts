import { type Component, createApp, h, reactive } from 'vue';
import {
  cancel,
  eventNames,
  isMarkup,
  listenerProp,
  type Props,
  startHarness,
} from '../../shared/harness.js';
import '../../shared/harness.css';
import { pieces } from './pieces.generated.js';

void startHarness<Component>({
  framework: 'vue',
  pieces,
  mount({ piece, stage, props, children, host, emit }) {
    const state = reactive<Props>({ ...props });
    // Attributes, a class and an @click handler, as a Vue template would write them.
    const extra: Record<string, unknown> = { ...host.attributes };
    if (host.className) extra.class = host.className;
    if (host.cancelClick) extra.onClick = cancel;
    const listeners: Record<string, (detail: unknown) => void> = {};
    for (const name of eventNames(piece.meta)) {
      const bound = piece.meta.props.find((prop) => `${prop.name}Change` === name);
      // defineModel reports a bindable prop as update:<prop>, which is v-model's event.
      const key = bound ? `onUpdate:${bound.name}` : listenerProp(name);
      listeners[key] = (detail) => {
        emit(name, detail);
        if (bound) state[bound.name] = detail as Props[string];
      };
    }
    const slot = () =>
      isMarkup(children) ? h('div', { innerHTML: children }) : children || undefined;
    const app = createApp({
      render: () => h(piece.component, { ...extra, ...state, ...listeners }, { default: slot }),
    });
    app.mount(stage);
    return {
      update(next) {
        for (const key of Object.keys(state)) delete state[key];
        Object.assign(state, next);
      },
      unmount() {
        app.unmount();
      },
    };
  },
});
