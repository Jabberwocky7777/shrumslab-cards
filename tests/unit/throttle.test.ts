import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import { throttle } from '../../src/lib/throttle.ts';

test('a dragged slider sends the first value, one per interval, and always the last', () => {
  mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  try {
    const sent: number[] = [];
    const send = throttle((v: number) => sent.push(v), 200);
    for (let i = 1; i <= 50; i++) { // half a second of pointer events
      send(i);
      mock.timers.tick(10);
    }
    mock.timers.tick(1000);
    assert.equal(sent[0], 1);
    assert.equal(sent.at(-1), 50);
    assert.ok(sent.length <= 4, `${sent.length} calls`);
  } finally {
    mock.timers.reset();
  }
});

test('flush sends what waits, once; cancel drops it', () => {
  const sent: number[] = [];
  const send = throttle((v: number) => sent.push(v), 60_000);
  send(1);
  send(2);
  send.flush();
  send.flush();
  send(3);
  send.cancel();
  send.flush();
  assert.deepEqual(sent, [1, 2]);
});
