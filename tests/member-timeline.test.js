import test from 'node:test';
import assert from 'node:assert/strict';
import { memberTimeline } from '../src/utils/memberTimeline.js';

test('member timeline: documented events only, newest first, no duplicate renewal', () => {
  const events = memberTimeline({ created_at: '2026-01-01T10:00:00Z' }, {
    priv: null,
    history: [{ id: 'h', season: '2026/2027', paid_at: '2026-09-02T10:00:00Z' }],
    logs: [{ id: 1, action: 'ADMIN_RECORDED_MEMBERSHIP', created_at: '2026-09-02T10:00:01Z' }, { id: 2, action: 'ADMIN_UPDATED_MEMBER', created_at: '2026-10-01T10:00:00Z' }],
  });
  assert.deepEqual(events.map((e) => e.key), ['a-2', 'm-h', 'created']);
});
