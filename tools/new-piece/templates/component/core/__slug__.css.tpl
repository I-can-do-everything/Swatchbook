@layer swatchbook {
  /* Defaults sit on :root so that setting them on the piece, a parent or :root all work. */
  :root {
    --sb-__slug__-surface: light-dark(#f3eee4, #262421);
    --sb-__slug__-text: light-dark(#26231f, #ede6d8);
    --sb-__slug__-pressed: light-dark(#d9e2ea, #3a4654);
    --sb-__slug__-edge: light-dark(#6f675b, #a39a8a);
    --sb-__slug__-focus: light-dark(#1f5f99, #8cc2f2);
  }

  .sb-__slug__ {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-block-size: 2.75rem;
    min-inline-size: 2.75rem;
    padding-block: 0.5rem;
    padding-inline: 1rem;
    border: 1px solid var(--sb-__slug__-edge);
    border-radius: 0.5rem;
    background: var(--sb-__slug__-surface);
    color: var(--sb-__slug__-text);
    font: inherit;
    cursor: pointer;
    transition:
      background-color 160ms ease,
      transform 160ms ease;
  }

  .sb-__slug__[aria-pressed='true'] {
    background: var(--sb-__slug__-pressed);
    transform: translateY(1px);
  }

  .sb-__slug__:focus-visible {
    outline: 2px solid var(--sb-__slug__-focus);
    outline-offset: 2px;
  }

  .sb-__slug__:disabled {
    cursor: not-allowed;
    opacity: 0.55;
  }

  @media (prefers-reduced-motion: reduce) {
    .sb-__slug__ {
      transition: none;
    }
  }
}
