@layer swatchbook {
  /* Defaults sit on :root so that setting them on the piece, a parent or :root all work. */
  :root {
    --sb-__slug__-rule: light-dark(#8c5a3a, #d9a882);
  }

  .sb-__slug__ {
    display: grid;
    place-content: center;
    justify-items: center;
    gap: 1.5rem;
    min-block-size: 70vh;
    padding: 2rem;
    /* The piece's way through the viewport, which its parts animate along. */
    view-timeline: --sb-__slug__-view block;
  }

  /*
   * Each part rises into place as the piece enters and drifts on as it leaves. The duration is
   * nominal: the scroll timeline, or the script where there is none, maps scroll progress onto
   * it, so 0 to 1 of the way through the viewport is 0 to 1 second of the animation.
   */
  .sb-__slug__ > * {
    animation: sb-__slug__-rise 1s linear both;
  }

  .sb-__slug____rule {
    inline-size: min(24rem, 80%);
    block-size: 2px;
    background: var(--sb-__slug__-rule);
    animation-name: sb-__slug__-draw;
  }

  @supports (animation-timeline: view()) {
    .sb-__slug__:not([data-sb-scroll]) > * {
      animation-timeline: --sb-__slug__-view;
    }
  }

  /* The still state is the designed resting place: content in place, the rule drawn. */
  @media (prefers-reduced-motion: reduce) {
    .sb-__slug__ > * {
      animation: none;
    }
  }

  @keyframes sb-__slug__-rise {
    0% {
      translate: 0 var(--sb-__slug__-lift, 2.4rem);
    }
    50% {
      translate: 0 0;
    }
    100% {
      translate: 0 calc(var(--sb-__slug__-lift, 2.4rem) * -0.5);
    }
  }

  @keyframes sb-__slug__-draw {
    0%,
    15% {
      scale: 0 1;
    }
    55%,
    100% {
      scale: 1 1;
    }
  }
}
