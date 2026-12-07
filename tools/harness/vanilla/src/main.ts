import { attributeName } from '../../../../shared/runtime/element.js';
import {
  cancel,
  domEventName,
  eventNames,
  isMarkup,
  type Props,
  startHarness,
} from '../../shared/harness.js';
import '../../shared/harness.css';
import { pieces } from './pieces.generated.js';

// Plain HTML pages set options as attributes, so the harness does too.
function apply(element: HTMLElement, props: Props, previous: Props): void {
  for (const name of new Set([...Object.keys(previous), ...Object.keys(props)])) {
    const value = props[name];
    const attribute = attributeName(name);
    if (value === undefined || value === false) element.removeAttribute(attribute);
    else element.setAttribute(attribute, value === true ? '' : String(value));
  }
}

void startHarness<string>({
  framework: 'vanilla',
  pieces,
  mount({ piece, stage, props, children, host, emit }) {
    const element = document.createElement(piece.component);
    for (const [name, value] of Object.entries(host.attributes ?? {})) {
      element.setAttribute(name, value);
    }
    if (host.className) element.className = host.className;
    if (isMarkup(children)) {
      const wrapper = document.createElement('div');
      wrapper.innerHTML = children;
      element.append(wrapper);
    } else if (children) {
      element.textContent = children;
    }
    for (const name of eventNames(piece.meta)) {
      element.addEventListener(domEventName(name), (event) => {
        emit(name, (event as CustomEvent).detail);
      });
    }
    let current: Props = {};
    apply(element, props, current);
    current = props;
    stage.append(element);
    // A page script usually finds an element that is already on the page, so the handler is
    // added after the element has set itself up.
    if (host.cancelClick) element.addEventListener('click', cancel);
    return {
      update(next) {
        apply(element, next, current);
        current = next;
      },
      unmount() {
        element.remove();
      },
    };
  },
});
