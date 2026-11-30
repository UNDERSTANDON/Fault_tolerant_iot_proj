import test from 'node:test';
import assert from 'node:assert/strict';
import { getSmokeSummaryStatus } from './sensorSummary.js';

test('does not report clear when telemetry is missing or stale', () => {
  assert.equal(getSmokeSummaryStatus([{ status: 'NO DATA' }], false), 'NO_DATA');
  assert.equal(getSmokeSummaryStatus([{ status: 'NORMAL' }], false), 'NO_DATA');
  assert.equal(getSmokeSummaryStatus([], true), 'NO_DATA');
});

test('reports clear only when all live smoke sensors are normal', () => {
  assert.equal(
    getSmokeSummaryStatus([{ status: 'NORMAL' }, { status: 'NORMAL' }], true),
    'CLEAR'
  );
  assert.equal(
    getSmokeSummaryStatus([{ status: 'NORMAL' }, { status: 'NO DATA' }], true),
    'NO_DATA'
  );
});

test('prioritizes a live alert and exposes preheating as not clear', () => {
  assert.equal(
    getSmokeSummaryStatus([{ status: 'ALERT' }, { status: 'NO DATA' }], true),
    'ALERT'
  );
  assert.equal(getSmokeSummaryStatus([{ status: 'PREHEATING' }], true), 'PREHEATING');
});
