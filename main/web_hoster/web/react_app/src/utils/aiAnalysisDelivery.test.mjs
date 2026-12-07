import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getLocalServerConfig,
  normalizeLocalServerUrl,
  setLocalServerUrlOverride
} from './localServerConfig.js';
import {
  collectAiAnalysisHistoryRecords,
  collectAiAnalysisNotifications
} from './aiAnalysisNotifications.js';

function withMockWindow(location, initialStorage = {}) {
  const store = new Map(Object.entries(initialStorage));
  const events = [];
  const previousWindow = globalThis.window;
  globalThis.window = {
    location,
    localStorage: {
      getItem: (key) => (store.has(key) ? store.get(key) : null),
      setItem: (key, value) => store.set(key, String(value)),
      removeItem: (key) => store.delete(key)
    },
    dispatchEvent: (event) => events.push(event),
    addEventListener: () => {},
    removeEventListener: () => {}
  };
  return {
    store,
    events,
    restore: () => {
      globalThis.window = previousWindow;
    }
  };
}

test('normalizeLocalServerUrl enforces HTTPS for non-loopback hosts and strips credentials/paths', () => {
  assert.equal(normalizeLocalServerUrl('https://192.168.137.1:8081/api'), 'https://192.168.137.1:8081');
  assert.equal(normalizeLocalServerUrl('wss://192.168.137.1:8081'), 'https://192.168.137.1:8081');
  assert.equal(normalizeLocalServerUrl('http://localhost:8081'), 'http://localhost:8081');
  assert.equal(normalizeLocalServerUrl('http://127.0.0.1:8081'), 'http://127.0.0.1:8081');
  assert.equal(normalizeLocalServerUrl('http://192.168.137.1:8081'), null);
  assert.equal(normalizeLocalServerUrl('https://user:pass@192.168.137.1:8081'), null);
  assert.equal(normalizeLocalServerUrl('javascript:alert(1)'), null);
});

test('getLocalServerConfig discovers same-host on HTTPS/loopback and stays unconfigured on ESP32 HTTP', () => {
  const httpsEnv = withMockWindow({ protocol: 'https:', hostname: '192.168.137.1' });
  try {
    assert.deepEqual(getLocalServerConfig(), {
      httpBase: 'https://192.168.137.1:8081',
      wsUrl: 'wss://192.168.137.1:8081',
      source: 'same-host',
      hasOverride: false
    });
  } finally {
    httpsEnv.restore();
  }

  const loopbackEnv = withMockWindow({ protocol: 'http:', hostname: 'localhost' });
  try {
    assert.deepEqual(getLocalServerConfig(), {
      httpBase: 'http://localhost:8081',
      wsUrl: 'ws://localhost:8081',
      source: 'same-host',
      hasOverride: false
    });
  } finally {
    loopbackEnv.restore();
  }

  const esp32Env = withMockWindow({ protocol: 'http:', hostname: '192.168.4.1' });
  try {
    assert.deepEqual(getLocalServerConfig(), {
      httpBase: '',
      wsUrl: '',
      source: 'unconfigured',
      hasOverride: false
    });

    const rejected = setLocalServerUrlOverride('http://192.168.137.1:8081');
    assert.equal(rejected.ok, false);

    const saved = setLocalServerUrlOverride('https://192.168.137.1:8081');
    assert.equal(saved.ok, true);
    assert.deepEqual(getLocalServerConfig(), {
      httpBase: 'https://192.168.137.1:8081',
      wsUrl: 'wss://192.168.137.1:8081',
      source: 'runtime-override',
      hasOverride: true
    });
  } finally {
    esp32Env.restore();
  }
});

test('collectAiAnalysisNotifications surfaces initial latest once, handles PROCESSING->COMPLETED/FAILED, deduplicates, and sets skipHistory', () => {
  const state = { statuses: null, shownNotices: new Set() };

  const existingCompleted = {
    eventId: 'aabbccddeeff-0011223344556677-1',
    status: 'COMPLETED',
    attempt: 1,
    errorCode: null,
    updatedAtMs: 2000,
    analysis: {
      summary: 'Synthetic test event.',
      assessment: 'informational',
      recommendation: 'No physical action.'
    }
  };
  const olderCompleted = {
    eventId: 'aabbccddeeff-0011223344556677-2',
    status: 'COMPLETED',
    attempt: 1,
    errorCode: null,
    updatedAtMs: 1000,
    analysis: {
      summary: 'Older synthetic event.',
      assessment: 'informational',
      recommendation: 'Ignore.'
    }
  };

  // Initial load: only latest completed is surfaced once, with skipHistory: true
  const initial = collectAiAnalysisNotifications([existingCompleted, olderCompleted], state);
  assert.equal(initial.length, 1);
  assert.equal(initial[0].id, 'ai-analysis-aabbccddeeff-0011223344556677-1-completed');
  assert.equal(initial[0].type, 'ai');
  assert.equal(initial[0].category, 'ai');
  assert.equal(initial[0].title, 'Synthetic event AI analysis');
  assert.ok(initial[0].message.includes('Synthetic test only:'));
  assert.equal(initial[0].skipHistory, true);

  // Repeated poll with same items: zero duplicates
  assert.deepEqual(collectAiAnalysisNotifications([existingCompleted, olderCompleted], state), []);

  // Fresh event arrives in PROCESSING: must NOT be presented as completed
  const processingEvent = {
    eventId: 'aabbccddeeff-1111222233334444-1',
    status: 'PROCESSING',
    attempt: 1,
    errorCode: null,
    updatedAtMs: 3000
  };
  assert.deepEqual(
    collectAiAnalysisNotifications([processingEvent, existingCompleted, olderCompleted], state),
    []
  );

  // Same event transitions PROCESSING -> COMPLETED: surfaced once without refresh
  const completedFresh = {
    ...processingEvent,
    status: 'COMPLETED',
    updatedAtMs: 3500,
    analysis: {
      summary: 'Fresh synthetic warning analyzed.',
      assessment: 'review',
      recommendation: 'Acknowledge test result only.'
    }
  };
  const afterComplete = collectAiAnalysisNotifications([completedFresh, existingCompleted], state);
  assert.equal(afterComplete.length, 1);
  assert.equal(afterComplete[0].id, 'ai-analysis-aabbccddeeff-1111222233334444-1-completed');
  assert.equal(afterComplete[0].type, 'ai');
  assert.equal(afterComplete[0].skipHistory, true);

  // Repeated poll after completion: no duplicate
  assert.deepEqual(collectAiAnalysisNotifications([completedFresh, existingCompleted], state), []);

  // Failed event produces bounded failure notice with skipHistory: true
  const failedEvent = {
    eventId: 'aabbccddeeff-5555666677778888-1',
    status: 'FAILED',
    attempt: 5,
    errorCode: 'attempt-limit',
    updatedAtMs: 4000
  };
  const afterFail = collectAiAnalysisNotifications([failedEvent, completedFresh], state);
  assert.equal(afterFail.length, 1);
  assert.equal(afterFail[0].title, 'Synthetic event AI analysis failed');
  assert.ok(afterFail[0].message.includes('attempt-limit'));
  assert.equal(afterFail[0].skipHistory, true);
});

test('collectAiAnalysisHistoryRecords maps all COMPLETED/FAILED analyses to hazard alerts with valid deterministic IDs', () => {
  const storedIds = new Set();
  const now = 50000;
  const records = collectAiAnalysisHistoryRecords([
    {
      eventId: 'aabbccddeeff-0011223344556677-1',
      status: 'COMPLETED',
      attempt: 1,
      errorCode: null,
      updatedAtMs: 40000,
      analysis: {
        summary: 'Synthetic critical warning.',
        assessment: 'review',
        recommendation: 'Acknowledge synthetic alert.'
      }
    },
    {
      eventId: 'aabbccddeeff-0011223344556677-2',
      status: 'PROCESSING',
      attempt: 1,
      errorCode: null,
      updatedAtMs: 45000
    },
    {
      eventId: 'aabbccddeeff-0011223344556677-3',
      status: 'FAILED',
      attempt: 5,
      errorCode: 'attempt-limit',
      updatedAtMs: null
    }
  ], storedIds, { now });

  assert.equal(records.length, 2);
  for (const record of records) {
    assert.equal(record.type, 'ai');
    assert.equal(record.category, 'ai');
    assert.match(record.id, /^[a-zA-Z0-9_-]{4,96}$/);
    assert.equal(record.source, 'Firebase synthetic test analysis');
  }
  assert.equal(records[0].id, 'ai-analysis-aabbccddeeff-0011223344556677-1-completed');
  assert.equal(records[0].createdAtMs, 40000);
  assert.equal(records[1].id, 'ai-analysis-aabbccddeeff-0011223344556677-3-failed');
  assert.equal(records[1].createdAtMs, now);

  // Repeated poll with the same records yields zero new writes
  const secondPass = collectAiAnalysisHistoryRecords([
    {
      eventId: 'aabbccddeeff-0011223344556677-1',
      status: 'COMPLETED',
      attempt: 1,
      errorCode: null,
      updatedAtMs: 40000,
      analysis: {
        summary: 'Synthetic critical warning.',
        assessment: 'review',
        recommendation: 'Acknowledge synthetic alert.'
      }
    }
  ], storedIds, { now: 60000 });
  assert.deepEqual(secondPass, []);
});

test('formats hw (warning) and crit (critical) hazard AI analyses with non-looping ai-analysis IDs', () => {
  const storedIds = new Set();
  const records = collectAiAnalysisHistoryRecords([
    {
      eventId: 'hw-mq2-alert-1700000000',
      status: 'COMPLETED',
      attempt: 1,
      errorCode: null,
      updatedAtMs: 50000,
      analysis: {
        summary: 'MQ-2 warning level detected.',
        assessment: 'informational',
        recommendation: 'Inspect sensor area.'
      }
    },
    {
      eventId: 'crit-mq2-smoke-42',
      status: 'COMPLETED',
      attempt: 1,
      errorCode: null,
      updatedAtMs: 51000,
      analysis: {
        summary: 'Critical smoke alert detected.',
        assessment: 'review',
        recommendation: 'Review hazard alert immediately.'
      }
    },
    {
      eventId: 'toast-1700000002-ab12',
      status: 'COMPLETED',
      attempt: 1,
      errorCode: null,
      updatedAtMs: 52000,
      analysis: {
        summary: 'Test lab smoke alarm triggered.',
        assessment: 'review',
        recommendation: 'Verify alarm handling.'
      }
    }
  ], storedIds);

  assert.equal(records.length, 3);
  assert.equal(records[0].id, 'ai-analysis-hw-mq2-alert-1700000000-completed');
  assert.equal(records[0].title, 'Hazard warning AI analysis');
  assert.equal(records[0].type, 'ai');
  assert.equal(records[0].category, 'ai');
  assert.equal(records[0].source, 'Firebase hazard AI analysis');

  assert.equal(records[1].id, 'ai-analysis-crit-mq2-smoke-42-completed');
  assert.equal(records[1].title, 'Critical hazard AI analysis');
  assert.equal(records[1].type, 'ai');
  assert.equal(records[1].category, 'ai');

  assert.equal(records[2].id, 'ai-analysis-toast-1700000002-ab12-completed');
  assert.equal(records[2].title, 'Hazard alert AI analysis');
  assert.equal(records[2].type, 'ai');
  assert.equal(records[2].category, 'ai');
});
