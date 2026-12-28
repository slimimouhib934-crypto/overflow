import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createLatestSaveQueue } from './saveQueue';

test('writes are serialized and obsolete queued snapshots are skipped', async () => {
  const enqueue = createLatestSaveQueue();
  const events: string[] = [];
  let release!: () => void;
  let started!: () => void;
  const ready = new Promise<void>((resolve) => { started = resolve; });
  const first = enqueue(async () => {
    events.push('first start');
    started();
    await new Promise<void>((resolve) => { release = resolve; });
    events.push('first end');
  });
  await ready;
  const second = enqueue(async () => { events.push('second'); });
  const third = enqueue(async () => { events.push('third'); });
  release();
  await Promise.all([first, second, third]);
  assert.deepEqual(events, ['first start', 'first end', 'third']);
});

test('a failed save does not block subsequent saves', async () => {
  const enqueue = createLatestSaveQueue();
  await assert.rejects(enqueue(async () => { throw new Error('offline'); }), /offline/);
  let saved = false;
  await enqueue(async () => { saved = true; });
  assert.equal(saved, true);
});
