@layer swatchbook {
  /* Defaults sit on :root so that setting them on the piece, a parent or :root all work. */
  :root {
    --sb-__slug__-ground: light-dark(#f2ede3, #1d1c1a);
    --sb-__slug__-ink: light-dark(#34465a, #cfc6b4);
  }

  .sb-__slug__ {
    position: relative;
    display: block;
    inline-size: 100%;
    block-size: 100%;
    overflow: hidden;
    isolation: isolate;
    background: var(--sb-__slug__-ground);
  }

  .sb-__slug____canvas {
    position: absolute;
    inset: 0;
    z-index: -1;
    display: block;
    inline-size: 100%;
    block-size: 100%;
  }
}
