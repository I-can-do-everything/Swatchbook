// Pieces import their stylesheet for its side effect. Every bundler the harness apps use
// (Vite, Next.js, Angular) handles that import; this lets the type checker accept it too.
declare module '*.css';
