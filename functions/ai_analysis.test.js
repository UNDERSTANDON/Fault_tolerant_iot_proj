"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const {
  EVENT_ANALYSIS_COLLECTION,
  MAX_ANALYSIS_ATTEMPTS,
  buildAnalysisPrompt,
  createAnalysisHandler,
  createHazardAnalysisHandler,
  isAuthorizedTestProject,
  parseAnalysisResponse,
  validateHazardNotification,
} = require("./ai_analysis");

/**
 * Creates a valid synthetic notification fixture.
 * @param {Object=} overrides Fixture fields to override.
 * @return {Object} Event envelope.
 */
function makeEvent(overrides = {}) {
  return {
    schema_version: 1,
    kind: "synthetic_notification",
    is_test: true,
    event_id: "aabbccddeeff-0011223344556677-1",
    source: "esp32_mock",
    device_id: "aabbccddeeff",
    test_run_id: "0011223344556677",
    sequence: 1,
    severity: "warning",
    title: "Synthetic warning",
    message: "Synthetic test message",
    timestamp_ms: 1000,
    timestamp_kind: "device_uptime_ms",
    ...overrides,
  };
}

/**
 * Creates a minimal transactional Firestore fake for handler tests.
 * @param {Object=} initialRecords Existing analysis records.
 * @param {string=} expectedCollection Expected Firestore collection name.
 * @return {Object} Fake Firestore client and record map.
 */
function makeFirestore(
    initialRecords = {},
    expectedCollection = EVENT_ANALYSIS_COLLECTION) {
  const records = new Map(Object.entries(initialRecords));
  const clone = (value) => JSON.parse(JSON.stringify(value));
  const firestore = {
    collection(name) {
      assert.equal(name, expectedCollection);
      return {
        doc(id) {
          return {id};
        },
      };
    },
    async runTransaction(operation) {
      return operation({
        async get(reference) {
          const value = records.get(reference.id);
          return {
            exists: value !== undefined,
            data: () => value && clone(value),
          };
        },
        set(reference, value, options = {}) {
          const previous = records.get(reference.id);
          records.set(reference.id, options.merge ?
            {...previous, ...clone(value)} :
            clone(value));
        },
      });
    },
  };
  return {firestore, records};
}

/**
 * Wraps an event in the shape used by a Firestore-created function.
 * @param {Object} event Event envelope.
 * @return {Object} CloudEvent-shaped fixture.
 */
function makeCloudEvent(event) {
  return {
    params: {eventId: event.event_id},
    data: {data: () => event},
  };
}

test("parses only the expected bounded AI response shape", () => {
  const result = parseAnalysisResponse(JSON.stringify({
    summary: "A synthetic warning event was recorded.",
    assessment: "informational",
    recommendation: "Use this event to verify the test path.",
  }));
  assert.equal(result.assessment, "informational");
  assert.throws(() => parseAnalysisResponse(JSON.stringify({
    ...result,
    command: "turn on",
  })), /unexpected fields/);
  assert.throws(() => parseAnalysisResponse("{not-json"), /valid JSON/);
});

test("prompt labels events synthetic and blocks safety conclusions", () => {
  const prompt = buildAnalysisPrompt(makeEvent());
  assert.match(prompt, /synthetic test notification/);
  assert.match(prompt, /not a real sensor reading/);
  assert.match(prompt, /Do not infer physical conditions/);
});

test("analysis requires an exact, non-empty test project match", () => {
  assert.equal(isAuthorizedTestProject("test-project", "test-project"), true);
  assert.equal(isAuthorizedTestProject("production", "test-project"), false);
  assert.equal(isAuthorizedTestProject("", "test-project"), false);
  assert.equal(isAuthorizedTestProject("test-project", ""), false);
});

test("analyzes a valid event and stores a completed result", async () => {
  const {firestore, records} = makeFirestore();
  let calls = 0;
  const handler = createAnalysisHandler({
    firestore,
    now: () => 2000,
    createToken: () => "test-claim",
    logger: {info() {}, warn() {}, error() {}},
    generateAnalysis: async () => {
      calls += 1;
      return {
        model: "test-model",
        analysis: {
          summary: "Synthetic warning received.",
          assessment: "informational",
          recommendation: "Verify the notification test path.",
        },
      };
    },
  });

  await handler(makeCloudEvent(makeEvent()));
  const analysis = records.get(makeEvent().event_id);
  assert.equal(calls, 1);
  assert.equal(analysis.status, "COMPLETED");
  assert.equal(analysis.source_event_id, makeEvent().event_id);
  assert.equal(analysis.model, "test-model");
  assert.equal(analysis.analysis.assessment, "informational");
  assert.equal(analysis.claim_token, null);
  assert.equal(analysis.updated_at, new Date(2000).toISOString());
});

test("critical test events always receive a review assessment", async () => {
  const {firestore, records} = makeFirestore();
  const criticalEvent = makeEvent({severity: "critical"});
  const handler = createAnalysisHandler({
    firestore,
    createToken: () => "critical-claim",
    logger: {info() {}, warn() {}, error() {}},
    generateAnalysis: async () => ({
      model: "test-model",
      analysis: {
        summary: "Synthetic critical notification received.",
        assessment: "informational",
        recommendation: "Review the test path.",
      },
    }),
  });

  await handler(makeCloudEvent(criticalEvent));
  assert.equal(
      records.get(criticalEvent.event_id).analysis.assessment,
      "review");
});

test("does not call AI for invalid input or completed events", async () => {
  const completed = {
    status: "COMPLETED",
    analysis: {
      summary: "Already analyzed.",
      assessment: "informational",
      recommendation: "No action.",
    },
  };
  const {firestore} = makeFirestore({
    "aabbccddeeff-0011223344556677-1": completed,
  });
  let calls = 0;
  const handler = createAnalysisHandler({
    firestore,
    logger: {info() {}, warn() {}, error() {}},
    generateAnalysis: async () => {
      calls += 1;
      throw new Error("Provider must not be called.");
    },
  });

  await handler(makeCloudEvent(makeEvent({is_test: false})));
  await handler(makeCloudEvent(makeEvent()));
  assert.equal(calls, 0);
});

test("records provider failures and stops at the attempt limit", async () => {
  const {firestore, records} = makeFirestore();
  const logger = {info() {}, warn() {}, error() {}};
  const handler = createAnalysisHandler({
    firestore,
    createToken: () => "failure-claim",
    logger,
    generateAnalysis: async () => {
      const error = new Error("Provider unavailable.");
      error.code = "UNAVAILABLE";
      throw error;
    },
  });
  await assert.rejects(
      handler(makeCloudEvent(makeEvent())),
      /Provider unavailable/);
  assert.equal(records.get(makeEvent().event_id).status, "FAILED");
  assert.equal(
      records.get(makeEvent().event_id).last_error_code,
      "unavailable");

  records.set(makeEvent().event_id, {
    status: "FAILED",
    attempt: MAX_ANALYSIS_ATTEMPTS,
  });
  await handler(makeCloudEvent(makeEvent()));
  assert.equal(records.get(makeEvent().event_id).status, "FAILED");
  assert.equal(
      records.get(makeEvent().event_id).last_error_code,
      "attempt-limit");
});

test("validates warning/error toasts and hw/crit hazard notifications", () => {
  const warning = validateHazardNotification("hw-mq2-alert-1700000000", {
    category: "hazard",
    type: "warning",
    title: "MQ-2 Smoke Warning",
    message: "MQ-2 reading elevated.",
    source: "ESP32-S3 Live (MQ-2)",
    createdAtMs: 1700000000,
  });
  assert.equal(warning.severity, "warning");
  assert.equal(warning.kind, "hazard_notification");

  const critical = validateHazardNotification("crit-abc123-1", {
    category: "hazard",
    type: "error",
    title: "CRITICAL HAZARD: Smoke Detected (MQ-2)",
    message: "Live MQ-2 reading exceeded threshold.",
    source: "ESP32-S3 Live (MQ-2)",
    createdAtMs: 1700000001,
  });
  assert.equal(critical.severity, "critical");

  const toastError = validateHazardNotification("toast-1700000002-ab12", {
    category: "hazard",
    type: "error",
    title: "CRITICAL HAZARD: Smoke Detected (MQ-2)",
    message: "Live MQ-2 ADC reading on GPIO1 exceeded threshold.",
    source: "SafeHaven Local-First",
    createdAtMs: 1700000002,
  });
  assert.equal(toastError.severity, "critical");

  const toastWarning = validateHazardNotification("toast-1700000003-cd34", {
    category: "network",
    type: "warning",
    title: "LOCAL FALLBACK ACTIVE",
    message: "Switched to Local LAN.",
    source: "SafeHaven Local-First",
    createdAtMs: 1700000003,
  });
  assert.equal(toastWarning.severity, "warning");

  assert.throws(() => validateHazardNotification(
      "ai-analysis-toast-1700000002-ab12-completed",
      {category: "hazard", type: "warning", title: "AI", message: "AI"}),
  /not eligible/);
  assert.throws(() => validateHazardNotification(
      "toast-1700000004-ef56",
      {category: "device", type: "success", title: "Light", message: "On"}),
  /not warning or error/);
  assert.throws(() => validateHazardNotification(
      "toast-1700000005-gh78",
      {category: "system", type: "info", title: "Theme", message: "Dark"}),
  /not warning or error/);
  assert.throws(() => validateHazardNotification(
      "hw-mq2-alert-1700000000",
      {
        category: "hazard",
        type: "warning",
        source: "Firebase hazard AI analysis",
      }),
  /cannot re-trigger/);
});

test("hazard handler analyzes hw/crit events into eventAnalyses",
    async () => {
      const {firestore, records} = makeFirestore({}, EVENT_ANALYSIS_COLLECTION);
      let calls = 0;
      const handler = createHazardAnalysisHandler({
        firestore,
        now: () => 5000,
        createToken: () => "hazard-claim",
        logger: {info() {}, warn() {}, error() {}},
        generateAnalysis: async (event) => {
          calls += 1;
          return {
            model: "test-model",
            analysis: {
              summary: `Hazard (${event.severity}) detected.`,
              assessment: "informational",
              recommendation: "Inspect the room safely.",
            },
          };
        },
      });

      await handler({
        params: {notificationId: "ai-analysis-hw-1-completed"},
        data: {data: () => ({category: "hazard", title: "Loop guard"})},
      });
      assert.equal(calls, 0);

      await handler({
        params: {notificationId: "hw-mq2-alert-123"},
        data: {
          data: () => ({
            category: "hazard",
            title: "Smoke Warning",
            message: "Elevated MQ-2 reading.",
            source: "ESP32-S3 Live (MQ-2)",
            createdAtMs: 4000,
          }),
        },
      });
      assert.equal(calls, 1);
      assert.equal(records.get("hw-mq2-alert-123").status, "COMPLETED");
      assert.equal(
          records.get("hw-mq2-alert-123").analysis.assessment,
          "informational");

      await handler({
        params: {notificationId: "crit-mq2-999"},
        data: {
          data: () => ({
            category: "hazard",
            title: "CRITICAL HAZARD: Smoke Detected",
            message: "Threshold exceeded.",
            source: "ESP32-S3 Live (MQ-2)",
            createdAtMs: 4500,
          }),
        },
      });
      assert.equal(calls, 2);
      assert.equal(records.get("crit-mq2-999").status, "COMPLETED");
      assert.equal(
          records.get("crit-mq2-999").analysis.assessment,
          "review");
    });
