import { type ComponentType, createElement } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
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

void startHarness<ComponentType<Record<string, unknown>>>({
  framework: 'react',
  pieces,
  mount({ piece, stage, props, children, host, emit }) {
    const root = createRoot(stage);
    const extra: Record<string, unknown> = { ...host.attributes };
    if (host.className) extra.className = host.className;
    if (host.cancelClick) extra.onClick = cancel;
    let current: Props = { ...props };
    const content = isMarkup(children)
      ? // biome-ignore lint/security/noDangerouslySetInnerHtml: the markup comes from the piece's own piece.json example, not from a visitor.
        createElement('div', { dangerouslySetInnerHTML: { __html: children } })
      : children || undefined;

    const render = () => {
      const listeners: Record<string, (detail: unknown) => void> = {};
      for (const name of eventNames(piece.meta)) {
        listeners[listenerProp(name)] = (detail) => {
          emit(name, detail);
          // A bindable prop is controlled in React, so the harness stores the new value.
          const bound = piece.meta.props.find((prop) => `${prop.name}Change` === name);
          if (bound) {
            current = { ...current, [bound.name]: detail as Props[string] };
            render();
          }
        };
      }
      flushSync(() =>
        root.render(
          createElement(piece.component, { ...extra, ...current, ...listeners }, content),
        ),
      );
    };
    render();

    return {
      update(next) {
        current = { ...next };
        render();
      },
      unmount() {
        root.unmount();
      },
    };
  },
});
