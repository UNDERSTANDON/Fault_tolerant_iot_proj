import assert from 'node:assert/strict';
import test from 'node:test';
import {
  EVENT_ANALYSIS_COLLECTION,
  listAllEventAnalyses,
  listTestEventAnalyses,
  MAX_TEST_EVENT_ANALYSES,
  TEST_EVENT_ANALYSIS_COLLECTION
} from './firebase_test_analysis.mjs';

const completedAnalysis = {
  summary: 'Synthetic notification received.',
  assessment: 'review',
  recommendation: 'Review the test event pipeline.'
};

function toMillis(value) {
  if (value instanceof Date) return value.getTime();
  if (value && typeof value.toMillis === 'function') return value.toMillis();
  return null;
}

function createFirestore(documents) {
  const queries = [];
  return {
    get queries() {
      return queries;
    },
    collection(name) {
      assert.equal(name, TEST_EVENT_ANALYSIS_COLLECTION);
      const buildQuery = ({ orderField = null, orderDirection = 'asc', limitValue = null } = {}) => ({
        orderBy(field, direction = 'asc') {
          return buildQuery({ orderField: field, orderDirection: direction, limitValue });
        },
        limit(value) {
          return buildQuery({ orderField, orderDirection, limitValue: value });
        },
        async get() {
          queries.push({ orderField, orderDirection, limitValue });
          let list = documents.slice();
          if (orderField) {
            list = list
              .filter(([, data]) => data && data[orderField] !== undefined && data[orderField] !== null)
              .sort(([leftId, leftData], [rightId, rightData]) => {
                const leftMs = toMillis(leftData[orderField]) ?? 0;
                const rightMs = toMillis(rightData[orderField]) ?? 0;
                const delta = orderDirection === 'desc' ? rightMs - leftMs : leftMs - rightMs;
                return delta || (orderDirection === 'desc'
                  ? rightId.localeCompare(leftId)
                  : leftId.localeCompare(rightId));
              });
          } else {
            list.sort(([leftId], [rightId]) => leftId.localeCompare(rightId));
          }
          if (typeof limitValue === 'number') {
            list = list.slice(0, limitValue);
          }
          return {
            docs: list.map(([id, data]) => ({
              id,
              data: () => data
            }))
          };
        }
      });
      return buildQuery();
    }
  };
}

test('lists only bounded, validated synthetic event analysis fields across all statuses', async () => {
  const firestore = createFirestore([
    ['aabbccddeeff-0011223344556677-1', {
      source_event_id: 'aabbccddeeff-0011223344556677-1',
      status: 'COMPLETED',
      attempt: 2,
      analysis: completedAnalysis,
      model: 'test-model',
      claim_token: 'must-not-be-returned',
      analyzed_at: new Date(2000),
      updated_at: new Date(2000)
    }],
    ['aabbccddeeff-0011223344556677-3', {
      source_event_id: 'aabbccddeeff-0011223344556677-3',
      status: 'PROCESSING',
      attempt: 1,
      claim_token: 'secret-claim-token',
      lease_expires_at: new Date(9000),
      updated_at: new Date(3000)
    }],
    ['aabbccddeeff-0011223344556677-2', {
      source_event_id: 'aabbccddeeff-0011223344556677-2',
      status: 'FAILED',
      attempt: 5,
      last_error_code: 'attempt-limit',
      private_error: 'must-not-be-returned'
    }],
    ['not-an-event-id', {
      source_event_id: 'not-an-event-id',
      status: 'COMPLETED',
      analysis: completedAnalysis,
      updated_at: new Date(5000)
    }]
  ]);

  const analyses = await listTestEventAnalyses(firestore);

  assert.deepEqual(firestore.queries[0], {
    orderField: 'updated_at',
    orderDirection: 'desc',
    limitValue: MAX_TEST_EVENT_ANALYSES
  });
  assert.deepEqual(analyses, [
    {
      eventId: 'aabbccddeeff-0011223344556677-3',
      status: 'PROCESSING',
      attempt: 1,
      errorCode: null,
      updatedAtMs: 3000
    },
    {
      eventId: 'aabbccddeeff-0011223344556677-1',
      status: 'COMPLETED',
      attempt: 2,
      errorCode: null,
      updatedAtMs: 2000,
      analysis: completedAnalysis
    },
    {
      eventId: 'aabbccddeeff-0011223344556677-2',
      status: 'FAILED',
      attempt: 5,
      errorCode: 'attempt-limit',
      updatedAtMs: null
    }
  ]);
});

test('selects the newest 50 records across collections larger than 50 documents', async () => {
  const totalDocs = 65;
  const documents = [];
  for (let i = 1; i <= totalDocs; i += 1) {
    const seq = String(i);
    // Use reversed hex run IDs so document-ID order disagrees with timestamp order.
    const runHex = (0x1000000000000000n + BigInt(i)).toString(16).padStart(16, '0');
    const eventId = `aabbccddeeff-${runHex}-${seq}`;
    documents.push([eventId, {
      source_event_id: eventId,
      status: 'COMPLETED',
      attempt: 1,
      analysis: completedAnalysis,
      updated_at: new Date(10000 + i * 1000)
    }]);
  }
  // Add an untimestamped record that should NOT displace any of the newest 50 timestamped records.
  documents.push(['000000000000-0000000000000001-1', {
    source_event_id: '000000000000-0000000000000001-1',
    status: 'FAILED',
    attempt: 1,
    last_error_code: 'missing-timestamp'
  }]);

  const firestore = createFirestore(documents);
  const analyses = await listTestEventAnalyses(firestore);

  assert.equal(analyses.length, MAX_TEST_EVENT_ANALYSES);
  assert.equal(firestore.queries.length, 1, 'should not run fallback scan when 50 timestamped docs exist');
  assert.equal(analyses[0].updatedAtMs, 10000 + totalDocs * 1000);
  assert.equal(analyses[analyses.length - 1].updatedAtMs, 10000 + (totalDocs - MAX_TEST_EVENT_ANALYSES + 1) * 1000);
  for (let i = 1; i < analyses.length; i += 1) {
    assert.ok(analyses[i - 1].updatedAtMs >= analyses[i].updatedAtMs);
  }
});

test('orders records with analyzed_at fallback and untimestamped records after updated_at records', async () => {
  const firestore = createFirestore([
    ['aabbccddeeff-0011223344556677-1', {
      source_event_id: 'aabbccddeeff-0011223344556677-1',
      status: 'COMPLETED',
      attempt: 1,
      analysis: completedAnalysis,
      analyzed_at: new Date(1500)
    }],
    ['aabbccddeeff-0011223344556677-2', {
      source_event_id: 'aabbccddeeff-0011223344556677-2',
      status: 'FAILED',
      attempt: 2,
      last_error_code: 'provider-error'
    }],
    ['aabbccddeeff-0011223344556677-3', {
      source_event_id: 'aabbccddeeff-0011223344556677-3',
      status: 'COMPLETED',
      attempt: 1,
      analysis: completedAnalysis,
      updated_at: new Date(2500)
    }]
  ]);

  const analyses = await listTestEventAnalyses(firestore);

  assert.deepEqual(
    analyses.map((item) => [item.eventId, item.updatedAtMs]),
    [
      ['aabbccddeeff-0011223344556677-3', 2500],
      ['aabbccddeeff-0011223344556677-1', 1500],
      ['aabbccddeeff-0011223344556677-2', null]
    ]
  );
});

test('marks malformed completed analysis as failed without exposing model data', async () => {
  const firestore = createFirestore([
    ['aabbccddeeff-0011223344556677-1', {
      source_event_id: 'aabbccddeeff-0011223344556677-1',
      status: 'COMPLETED',
      attempt: 1,
      model: 'private-model-detail',
      analysis: { ...completedAnalysis, unexpected: 'field' }
    }]
  ]);

  assert.deepEqual(await listTestEventAnalyses(firestore), [{
    eventId: 'aabbccddeeff-0011223344556677-1',
    status: 'FAILED',
    attempt: 1,
    errorCode: 'invalid-analysis-result',
    updatedAtMs: null
  }]);
});

test('accepts hw, crit, and toast hazard analysis IDs alongside synthetic IDs', async () => {
  const firestore = createFirestore([
    ['hw-mq2-alert-1700000000', {
      source_event_id: 'hw-mq2-alert-1700000000',
      status: 'COMPLETED',
      attempt: 1,
      analysis: {
        summary: 'MQ-2 warning threshold observed.',
        assessment: 'informational',
        recommendation: 'Monitor local air quality.'
      },
      updated_at: new Date(3000)
    }],
    ['crit-mq2-smoke-42', {
      source_event_id: 'crit-mq2-smoke-42',
      status: 'COMPLETED',
      attempt: 1,
      analysis: completedAnalysis,
      updated_at: new Date(4000)
    }],
    ['toast-1700000002-ab12', {
      source_event_id: 'toast-1700000002-ab12',
      status: 'COMPLETED',
      attempt: 1,
      analysis: completedAnalysis,
      updated_at: new Date(4500)
    }],
    ['ai-analysis-hw-mq2-alert-1700000000-completed', {
      source_event_id: 'ai-analysis-hw-mq2-alert-1700000000-completed',
      status: 'COMPLETED',
      attempt: 1,
      analysis: completedAnalysis,
      updated_at: new Date(5000)
    }]
  ]);

  const analyses = await listTestEventAnalyses(firestore);
  assert.deepEqual(analyses.map((item) => item.eventId), [
    'toast-1700000002-ab12',
    'crit-mq2-smoke-42',
    'hw-mq2-alert-1700000000'
  ]);
});

test('listAllEventAnalyses merges eventAnalyses and testEventAnalyses newest-first', async () => {
  const collections = {
    [EVENT_ANALYSIS_COLLECTION]: [
      ['toast-1700000002-ab12', {
        source_event_id: 'toast-1700000002-ab12',
        status: 'COMPLETED',
        attempt: 1,
        analysis: completedAnalysis,
        updated_at: new Date(6000)
      }]
    ],
    [TEST_EVENT_ANALYSIS_COLLECTION]: [
      ['aabbccddeeff-0011223344556677-1', {
        source_event_id: 'aabbccddeeff-0011223344556677-1',
        status: 'COMPLETED',
        attempt: 1,
        analysis: completedAnalysis,
        updated_at: new Date(5000)
      }]
    ]
  };
  const multiFirestore = {
    collection(name) {
      const docs = collections[name] || [];
      const buildQuery = ({ limitValue = null } = {}) => ({
        orderBy() { return buildQuery({ limitValue }); },
        limit(v) { return buildQuery({ limitValue: v }); },
        async get() {
          const slice = typeof limitValue === 'number' ? docs.slice(0, limitValue) : docs;
          return { docs: slice.map(([id, data]) => ({ id, data: () => data })) };
        }
      });
      return buildQuery();
    }
  };

  const merged = await listAllEventAnalyses(multiFirestore);
  assert.deepEqual(merged.map((item) => item.eventId), [
    'toast-1700000002-ab12',
    'aabbccddeeff-0011223344556677-1'
  ]);
});
