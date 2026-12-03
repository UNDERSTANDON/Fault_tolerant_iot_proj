import assert from 'node:assert/strict';
import test from 'node:test';
import {
  listTestEventAnalyses,
  MAX_TEST_EVENT_ANALYSES,
  TEST_EVENT_ANALYSIS_COLLECTION
} from './firebase_test_analysis.mjs';

const completedAnalysis = {
  summary: 'Synthetic notification received.',
  assessment: 'review',
  recommendation: 'Review the test event pipeline.'
};

function createFirestore(documents) {
  let requestedLimit;
  return {
    get requestedLimit() {
      return requestedLimit;
    },
    collection(name) {
      assert.equal(name, TEST_EVENT_ANALYSIS_COLLECTION);
      return {
        limit(value) {
          requestedLimit = value;
          return {
            async get() {
              return {
                docs: documents.map(([id, data]) => ({
                  id,
                  data: () => data
                }))
              };
            }
          };
        }
      };
    }
  };
}

test('lists only bounded, validated synthetic event analysis fields', async () => {
  const firestore = createFirestore([
    ['aabbccddeeff-0011223344556677-1', {
      source_event_id: 'aabbccddeeff-0011223344556677-1',
      status: 'COMPLETED',
      attempt: 2,
      analysis: completedAnalysis,
      model: 'test-model',
      claim_token: 'must-not-be-returned',
      analyzed_at: new Date(2000)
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
      analysis: completedAnalysis
    }]
  ]);

  const analyses = await listTestEventAnalyses(firestore);

  assert.equal(firestore.requestedLimit, MAX_TEST_EVENT_ANALYSES);
  assert.deepEqual(analyses, [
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
