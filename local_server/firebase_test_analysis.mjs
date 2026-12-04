export const TEST_EVENT_ANALYSIS_COLLECTION = 'testEventAnalyses';
export const EVENT_ANALYSIS_COLLECTION = 'eventAnalyses';
export const MAX_TEST_EVENT_ANALYSES = 50;

const SYNTHETIC_EVENT_ID_PATTERN = /^[0-9a-f]{12}-[0-9a-f]{16}-[1-9][0-9]{0,9}$/i;
const HAZARD_EVENT_ID_PATTERN = /^(hw|crit|toast|notif)(?:[-_][a-z0-9_-]{1,60}|[0-9][a-z0-9_-]{0,59})$/i;
const ANALYSIS_FIELDS = ['summary', 'assessment', 'recommendation'];

function isSupportedEventId(documentId) {
  return typeof documentId === 'string'
    && (SYNTHETIC_EVENT_ID_PATTERN.test(documentId)
      || HAZARD_EVENT_ID_PATTERN.test(documentId));
}

function timestampToMillis(value) {
  if (value instanceof Date) {
    const ms = value.getTime();
    return Number.isFinite(ms) ? ms : null;
  }
  if (value && typeof value.toMillis === 'function') {
    const ms = value.toMillis();
    return Number.isFinite(ms) ? ms : null;
  }
  return null;
}

function compareAnalysesNewestFirst(left, right) {
  const leftHasTime = left.updatedAtMs !== null;
  const rightHasTime = right.updatedAtMs !== null;
  if (leftHasTime !== rightHasTime) {
    return rightHasTime ? 1 : -1;
  }
  if (leftHasTime && rightHasTime && right.updatedAtMs !== left.updatedAtMs) {
    return right.updatedAtMs - left.updatedAtMs;
  }
  return right.eventId.localeCompare(left.eventId);
}

function normalizeAnalysis(documentId, raw) {
  if (!isSupportedEventId(documentId)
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

async function listAnalysesFromCollection(firestore, collectionName) {
  if (!firestore || typeof firestore.collection !== 'function') {
    throw new TypeError('A Firestore client is required.');
  }

  const collection = firestore.collection(collectionName);
  const orderedSnapshot = await collection
    .orderBy('updated_at', 'desc')
    .limit(MAX_TEST_EVENT_ANALYSES)
    .get();

  const byEventId = new Map();
  for (const document of orderedSnapshot.docs) {
    const normalized = normalizeAnalysis(document.id, document.data());
    if (normalized) {
      byEventId.set(normalized.eventId, normalized);
    }
  }

  if (byEventId.size < MAX_TEST_EVENT_ANALYSES) {
    const fallbackSnapshot = await collection
      .limit(MAX_TEST_EVENT_ANALYSES)
      .get();
    for (const document of fallbackSnapshot.docs) {
      if (byEventId.has(document.id)) continue;
      const normalized = normalizeAnalysis(document.id, document.data());
      if (normalized) {
        byEventId.set(normalized.eventId, normalized);
      }
    }
  }

  return [...byEventId.values()]
    .sort(compareAnalysesNewestFirst)
    .slice(0, MAX_TEST_EVENT_ANALYSES);
}

export async function listTestEventAnalyses(firestore) {
  return listAnalysesFromCollection(firestore, TEST_EVENT_ANALYSIS_COLLECTION);
}

export async function listEventAnalyses(firestore) {
  return listAnalysesFromCollection(firestore, EVENT_ANALYSIS_COLLECTION);
}

export async function listAllEventAnalyses(firestore) {
  const [eventAnalyses, testAnalyses] = await Promise.all([
    listEventAnalyses(firestore),
    listTestEventAnalyses(firestore)
  ]);

  const merged = new Map();
  for (const item of testAnalyses) {
    merged.set(item.eventId, item);
  }
  for (const item of eventAnalyses) {
    merged.set(item.eventId, item);
  }

  return [...merged.values()]
    .sort(compareAnalysesNewestFirst)
    .slice(0, MAX_TEST_EVENT_ANALYSES);
}
