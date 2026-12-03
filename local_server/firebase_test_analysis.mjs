export const TEST_EVENT_ANALYSIS_COLLECTION = 'testEventAnalyses';
export const MAX_TEST_EVENT_ANALYSES = 50;

const EVENT_ID_PATTERN = /^[0-9a-f]{12}-[0-9a-f]{16}-[1-9][0-9]{0,9}$/i;
const ANALYSIS_FIELDS = ['summary', 'assessment', 'recommendation'];

function timestampToMillis(value) {
  if (value instanceof Date) return value.getTime();
  if (value && typeof value.toMillis === 'function') return value.toMillis();
  return null;
}

function normalizeAnalysis(documentId, raw) {
  if (!EVENT_ID_PATTERN.test(documentId)
    || !raw
    || typeof raw !== 'object'
    || raw.source_event_id !== documentId
    || !['PROCESSING', 'COMPLETED', 'FAILED'].includes(raw.status)) {
    return null;
  }

  const analysis = raw.analysis;
  const hasValidAnalysis = analysis
    && typeof analysis === 'object'
    && !Array.isArray(analysis)
    && Object.keys(analysis).sort().join(',') === ANALYSIS_FIELDS.slice().sort().join(',')
    && typeof analysis.summary === 'string'
    && analysis.summary.length > 0
    && analysis.summary.length <= 320
    && ['informational', 'review'].includes(analysis.assessment)
    && typeof analysis.recommendation === 'string'
    && analysis.recommendation.length > 0
    && analysis.recommendation.length <= 240;

  const status = raw.status === 'COMPLETED' && !hasValidAnalysis
    ? 'FAILED'
    : raw.status;
  const errorCode = typeof raw.last_error_code === 'string'
    && /^[a-z0-9_-]{1,64}$/i.test(raw.last_error_code)
    ? raw.last_error_code
    : (status === 'FAILED' && raw.status === 'COMPLETED'
      ? 'invalid-analysis-result'
      : null);

  return {
    eventId: documentId,
    status,
    attempt: Number.isSafeInteger(raw.attempt) && raw.attempt >= 0
      ? raw.attempt
      : 0,
    errorCode,
    updatedAtMs: timestampToMillis(raw.updated_at)
      ?? timestampToMillis(raw.analyzed_at),
    ...(status === 'COMPLETED' ? {
      analysis: {
        summary: analysis.summary,
        assessment: analysis.assessment,
        recommendation: analysis.recommendation
      }
    } : {})
  };
}

export async function listTestEventAnalyses(firestore) {
  if (!firestore || typeof firestore.collection !== 'function') {
    throw new TypeError('A Firestore client is required.');
  }

  const snapshot = await firestore
    .collection(TEST_EVENT_ANALYSIS_COLLECTION)
    .limit(MAX_TEST_EVENT_ANALYSES)
    .get();
  return snapshot.docs
    .map((document) => normalizeAnalysis(document.id, document.data()))
    .filter(Boolean)
    .sort((left, right) => {
      const leftTime = left.updatedAtMs ?? 0;
      const rightTime = right.updatedAtMs ?? 0;
      return rightTime - leftTime || right.eventId.localeCompare(left.eventId);
    });
}
