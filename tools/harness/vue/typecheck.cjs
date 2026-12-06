// vue-tsc is hoisted to the repository root, where `typescript` is version 7, which has no
// compiler API. Point it at the TypeScript 6 compiler installed for this package instead.
require('vue-tsc').run(require.resolve('typescript/lib/tsc'));
