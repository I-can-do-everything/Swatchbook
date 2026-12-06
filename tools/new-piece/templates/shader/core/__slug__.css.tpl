@layer swatchbook {
  /* Defaults sit on :root so that setting them on the piece, a parent or :root all work. */
  :root {
    --sb-__slug__-ground: light-dark(#efe9dd, #1b1a18);
    --sb-__slug__-ink: light-dark(#2f4a63, #c4cdd6);
  }

  .sb-__slug__ {
    position: relative;
    display: block;
    inline-size: 100%;
    block-size: 100%;
    overflow: hidden;
    isolation: isolate;
    /* Shown before the first frame and wherever WebGL2 is not available. */
    background: var(--sb-__slug__-ground);
  }

  .sb-__slug__ > canvas {
    z-index: -1;
  }
}
