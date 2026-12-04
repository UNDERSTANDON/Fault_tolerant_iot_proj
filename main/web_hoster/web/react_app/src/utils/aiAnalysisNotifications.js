const DEFAULT_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;

export function isValidCompletedAnalysisItem(item) {
  return Boolean(
    item
    && item.status === 'COMPLETED'
    && item.analysis
    && typeof item.analysis.summary === 'string'
    && typeof item.analysis.assessment === 'string'
    && typeof item.analysis.recommendation === 'string'
  );
}

export function getAiAnalysisRecordId(item) {
  const noticeStatus = item.status === 'COMPLETED' ? 'completed' : 'failed';
  const safeEventId = String(item.eventId || '').replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 72);
  return `ai-analysis-${safeEventId}-${noticeStatus}`;
}

function getEventKind(eventId) {
  const lower = String(eventId || '').toLowerCase();
  if (/^crit(?:[-_]|[0-9])/.test(lower)) return 'hazard-critical';
  if (/^hw(?:[-_]|[0-9])/.test(lower)) return 'hazard-warning';
  if (/^(toast|notif)(?:[-_]|[0-9])/.test(lower)) return 'hazard-alert';
  return 'synthetic';
}

export function buildAiAnalysisNotice(item) {
  const noticeStatus = item.status === 'COMPLETED' ? 'completed' : 'failed';
  const recordId = getAiAnalysisRecordId(item);
  const eventKind = getEventKind(item.eventId);

  if (eventKind !== 'synthetic') {
    const isCritical = eventKind === 'hazard-critical';
    const isWarning = eventKind === 'hazard-warning';
    const completedTitle = isCritical
      ? 'Critical hazard AI analysis'
      : isWarning
        ? 'Hazard warning AI analysis'
        : 'Hazard alert AI analysis';
    const failedTitle = isCritical
      ? 'Critical hazard AI analysis failed'
      : isWarning
        ? 'Hazard warning AI analysis failed'
        : 'Hazard alert AI analysis failed';

    if (noticeStatus === 'completed') {
      return {
        noticeId: recordId,
        notification: {
          id: recordId,
          type: isCritical || item.analysis.assessment === 'review' ? 'warning' : 'info',
          category: 'system',
          title: completedTitle,
          message: `${item.analysis.assessment === 'review' ? 'Review — ' : ''}${item.analysis.summary} Recommendation: ${item.analysis.recommendation}`,
          source: 'Firebase hazard AI analysis',
          skipHistory: true,
          durationMs: 8000
        }
      };
    }

    return {
      noticeId: recordId,
      notification: {
        id: recordId,
        type: 'warning',
        category: 'system',
        title: failedTitle,
        message: `Hazard AI analysis did not complete (${item.errorCode || 'unknown'}).`,
        source: 'Firebase hazard AI analysis',
        skipHistory: true,
        durationMs: 8000
      }
    };
  }

  if (noticeStatus === 'completed') {
    return {
      noticeId: recordId,
      notification: {
        id: recordId,
        type: item.analysis.assessment === 'review' ? 'warning' : 'info',
        category: 'system',
        title: 'Synthetic event AI analysis',
        message: `Synthetic test only: ${item.analysis.assessment === 'review' ? 'Review — ' : ''}${item.analysis.summary} Recommendation: ${item.analysis.recommendation}`,
        source: 'Firebase synthetic test analysis',
        skipHistory: true,
        durationMs: 8000
      }
    };
  }

  return {
    noticeId: recordId,
    notification: {
      id: recordId,
      type: 'warning',
      category: 'system',
      title: 'Synthetic event AI analysis failed',
      message: `Synthetic test analysis did not complete (${item.errorCode || 'unknown'}).`,
      source: 'Firebase synthetic test analysis',
      skipHistory: true,
      durationMs: 8000
    }
  };
}

export function buildAiAnalysisHistoryRecord(
  item,
  {
    projectId = 'testprojectesp32s3forfirebase',
    retentionMs = DEFAULT_RETENTION_MS,
    now = Date.now()
  } = {}
) {
  const isCompleted = isValidCompletedAnalysisItem(item);
  const isFailed = item && item.status === 'FAILED' && typeof item.eventId === 'string';
  if (!isCompleted && !isFailed) {
    return null;
  }

  const { notification } = buildAiAnalysisNotice(item);
  const createdAtMs = Number.isFinite(item.updatedAtMs) ? Math.trunc(item.updatedAtMs) : now;
  const expiresAtMs = createdAtMs + retentionMs;

  return {
    id: notification.id,
    projectId,
    type: notification.type,
    category: 'system',
    title: notification.title,
    message: notification.message,
    source: notification.source,
    createdAtMs,
    expiresAtMs,
    createdAtIso: new Date(createdAtMs).toISOString(),
    expiresAtIso: new Date(expiresAtMs).toISOString(),
    syncedToFirebase: false
  };
}

/**
 * Processes a polled list of analyses against mutable status/notice tracking state,
 * returning bounded transient notification payloads to display.
 */
export function collectAiAnalysisNotifications(rawAnalyses, state) {
  const analyses = (Array.isArray(rawAnalyses) ? rawAnalyses : []).filter((item) =>
    item
    && typeof item.eventId === 'string'
    && ['PROCESSING', 'COMPLETED', 'FAILED'].includes(item.status));

  const noticesToEmit = [];
  const queueNotice = (item) => {
    const built = buildAiAnalysisNotice(item);
    if (state.shownNotices.has(built.noticeId)) return;
    state.shownNotices.add(built.noticeId);
    noticesToEmit.push(built.notification);
  };

  if (state.statuses === null) {
    state.statuses = new Map(analyses.map((item) => [item.eventId, item.status]));
    const latestCompleted = analyses.find(isValidCompletedAnalysisItem);
    if (latestCompleted) {
      queueNotice(latestCompleted);
    } else {
      const latestFailed = analyses.find((item) => item.status === 'FAILED');
      if (latestFailed) queueNotice(latestFailed);
    }
    return noticesToEmit;
  }

  for (const item of analyses) {
    const previousStatus = state.statuses.get(item.eventId);
    state.statuses.set(item.eventId, item.status);

    if (isValidCompletedAnalysisItem(item) && previousStatus !== 'COMPLETED') {
      queueNotice(item);
    } else if (item.status === 'FAILED' && previousStatus !== 'FAILED') {
      queueNotice(item);
    }
  }

  return noticesToEmit;
}

/**
 * Collects new COMPLETED/FAILED AI analysis records to store under the Hazard Alerts
 * section of Notification History, deduplicated by deterministic record ID.
 */
export function collectAiAnalysisHistoryRecords(rawAnalyses, storedIds, options = {}) {
  const analyses = Array.isArray(rawAnalyses) ? rawAnalyses : [];
  const recordsToStore = [];

  for (const item of analyses) {
    const record = buildAiAnalysisHistoryRecord(item, options);
    if (!record) continue;
    if (storedIds.has(record.id)) continue;
    storedIds.add(record.id);
    recordsToStore.push(record);
  }

  return recordsToStore;
}
