/** Serialize snapshot writes and discard queued writes superseded by newer ones. */
export function createLatestSaveQueue() {
  let tail: Promise<void> = Promise.resolve();
  let generation = 0;

  return (write: () => Promise<void>): Promise<void> => {
    const current = ++generation;
    const result = tail.then(async () => {
      if (current === generation) await write();
    });
    // A failed write must not prevent later saves.
    tail = result.catch(() => {});
    return result;
  };
}
