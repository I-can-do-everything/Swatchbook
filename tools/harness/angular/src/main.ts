import {
  type ApplicationRef,
  Component,
  createComponent,
  provideZonelessChangeDetection,
  type Type,
} from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { cancel, eventNames, isMarkup, type Props, startHarness } from '../../shared/harness.js';
import { pieces } from './pieces.generated.js';

@Component({ selector: 'sb-harness-root', template: '' })
class HarnessRoot {}

interface Subscribable {
  subscribe(listener: (value: unknown) => void): unknown;
}

function start(app: ApplicationRef): void {
  void startHarness<Type<unknown>>({
    framework: 'angular',
    pieces,
    mount({ piece, stage, props, children, host, emit }) {
      let content: Node | undefined;
      if (isMarkup(children)) {
        const wrapper = document.createElement('div');
        wrapper.innerHTML = children;
        content = wrapper;
      } else if (children) {
        content = document.createTextNode(children);
      }
      // The element an Angular template would create, with the attributes, class and (click)
      // listener the template puts on it, all in place before the component starts.
      const element = document.createElement(`sb-${piece.meta.slug}`);
      for (const [name, value] of Object.entries(host.attributes ?? {})) {
        element.setAttribute(name, value);
      }
      if (host.className) element.className = host.className;
      if (host.cancelClick) element.addEventListener('click', cancel);
      const ref = createComponent(piece.component, {
        environmentInjector: app.injector,
        hostElement: element,
        projectableNodes: content ? [[content]] : [],
      });
      // On mount only the given props are set, so the others keep the component's defaults.
      // An update sets every prop, so a prop that was removed goes back to its default.
      const setInputs = (values: Props, all: boolean) => {
        for (const prop of piece.meta.props) {
          if (all || prop.name in values) ref.setInput(prop.name, values[prop.name]);
        }
      };
      setInputs(props, false);
      const instance = ref.instance as Record<string, Subscribable | undefined>;
      for (const name of eventNames(piece.meta)) {
        // model() exposes its change output through the model signal itself.
        const bound = piece.meta.props.find((prop) => `${prop.name}Change` === name);
        instance[bound ? bound.name : name]?.subscribe((detail) => emit(name, detail));
      }
      stage.append(ref.location.nativeElement as HTMLElement);
      app.attachView(ref.hostView);
      app.tick();
      return {
        update(next) {
          setInputs(next, true);
          app.tick();
        },
        unmount() {
          app.detachView(ref.hostView);
          ref.destroy();
        },
      };
    },
  });
}

bootstrapApplication(HarnessRoot, { providers: [provideZonelessChangeDetection()] })
  .then(start)
  .catch((error: unknown) => console.error(error));
