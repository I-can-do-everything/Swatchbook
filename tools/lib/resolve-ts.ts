import { registerHooks } from 'node:module';

// Shared code imports its siblings without an extension, as bundlers expect. Node needs the
// extension, so tools that run shared code directly add it when a plain lookup fails.
registerHooks({
  resolve(specifier, context, nextResolve) {
    try {
      return nextResolve(specifier, context);
    } catch (error) {
      if (!specifier.startsWith('.') || /\.[a-z]+$/.test(specifier)) throw error;
      return nextResolve(`${specifier}.ts`, context);
    }
  },
});
