import { NgComponentOutlet } from '@angular/common';
import { Component, DOCUMENT, inject } from '@angular/core';
import { pieces } from './pieces.generated';

@Component({
  selector: 'sb-ssr-check',
  imports: [NgComponentOutlet],
  template: `
    <main>
      @if (entries.length === 0) {
        <p>No pieces yet.</p>
      }
      @for (entry of entries; track entry.id) {
        <section [attr.data-piece]="entry.id">
          <ng-container
            *ngComponentOutlet="entry.component; inputs: entry.inputs; content: entry.content"
          />
        </section>
      }
    </main>
  `,
})
export class App {
  // Child text is projected as nodes, which on the server come from Angular's own document.
  private readonly document = inject(DOCUMENT);
  protected readonly entries = pieces.map(({ id, meta, component }) => ({
    id,
    component,
    inputs: { ...meta.example?.props },
    content: meta.example?.children ? [[this.document.createTextNode(meta.example.children)]] : [],
  }));
}
