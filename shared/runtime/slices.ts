/**
 * Runs a generator of work in slices, one task each, so no task holds the main thread for long.
 * Each slice steps the generator until `budget` milliseconds have passed, then gives the browser
 * the thread back with a zero-delay timeout before the next slice, which lets input, frames and
 * other pages' work run in between. A step should be small, a few milliseconds at most, because
 * a slice cannot stop in the middle of one.
 *
 * `done` gets the generator's return value. The returned function cancels the work; nothing runs
 * after it is called.
 */
export function runInSlices<T>(
  steps: Iterator<unknown, T>,
  done: (value: T) => void,
  budget = 10,
): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const slice = () => {
    const start = performance.now();
    do {
      const step = steps.next();
      if (step.done) {
        timer = undefined;
        done(step.value);
        return;
      }
    } while (performance.now() - start < budget);
    timer = setTimeout(slice, 0);
  };
  timer = setTimeout(slice, 0);
  return () => {
    if (timer !== undefined) clearTimeout(timer);
    timer = undefined;
  };
}
