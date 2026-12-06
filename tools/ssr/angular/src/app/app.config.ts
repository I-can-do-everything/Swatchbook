import { type ApplicationConfig, provideZonelessChangeDetection } from '@angular/core';
import { provideRouter } from '@angular/router';

// No client hydration: the pieces are created dynamically with projected text, which Angular's
// hydration does not support. This app only checks the HTML the server renders.
export const appConfig: ApplicationConfig = {
  providers: [provideZonelessChangeDetection(), provideRouter([])],
};
