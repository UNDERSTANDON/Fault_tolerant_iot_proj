# Plan: Hardware-Free Firebase AI Model Smoke Test

## Status

Approved. Also, the current project: `testprojectesp32s3forfirebase`
is the test project with upgraded plan on. Do not use production proj.

## Goal

Verify that the deployed Firestore trigger:

1. accepts a schema-valid synthetic notification,
2. calls the explicitly configured Vertex AI Gemini model, and
3. writes the structured response to `testEventAnalyses`.

The test checks the selected model and the deployed request path. It does not
validate ESP32 hardware, MQTT delivery, physical sensors, or production
behavior.

Record the evidence in `.\specs\log_evidence\firebase_ai_test`

## Existing behavior and boundaries

- `analyzeSyntheticNotification` runs on document creation under
  `testEventNotifications/{eventId}`. It validates the synthetic event before
  calling Vertex AI and requires `AI_ANALYSIS_TEST_PROJECT_ID` to match the
  runtime Firebase project.
- `AI_ANALYSIS_MODEL` selects the model; the code default is
  `gemini-2.5-flash`. The Vertex AI location is `us-central1`.
- The existing `local_server` Firestore emulator smoke test verifies a
  Firestore write/read and duplicate handling. It does not call the Functions
  trigger or Vertex AI, and removes its temporary document.
- The model call may be retried, up to the handler's five-attempt limit. A
  test event can therefore cause more than one billable model request.

## Preconditions

- Use a dedicated test Firebase project that is distinct from production.
- Confirm the exact model ID is supported by Vertex AI for that project and
  `us-central1`; do not assume that a configured string or code default proves
  availability.
- Set `AI_ANALYSIS_MODEL` to the chosen model and
  `AI_ANALYSIS_TEST_PROJECT_ID` to the dedicated test project. Keep credentials
  and secret values out of this plan, event payloads, and screenshots.
- Enable the required Firestore and Vertex AI APIs, deploy the Functions
  trigger to the test project, and grant its runtime identity the required
  Vertex AI permission.
- Verify the deployment target before creating the test document. Do not
  deploy or write a test event to production.

## Test procedure

1. Record the chosen model ID and confirm its regional availability in
   `us-central1`.
2. Configure the two parameters above for the test project and deploy only
   `analyzeSyntheticNotification` there.
3. In the test project's Firestore console, create one new document in
   `testEventNotifications`. Use the document ID shown in `event_id` below and
   these exact fields and types; the handler rejects missing or extra fields.

   ```json
   {
     "schema_version": 1,
     "kind": "synthetic_notification",
     "is_test": true,
     "event_id": "aabbccddeeff-0123456789abcdef-1",
     "source": "esp32_mock",
     "device_id": "aabbccddeeff",
     "test_run_id": "0123456789abcdef",
     "sequence": 1,
     "severity": "warning",
     "title": "Synthetic AI model smoke test",
     "message": "Synthetic test event only; no physical sensor reading.",
     "timestamp_ms": 0,
     "timestamp_kind": "device_uptime_ms"
   }
   ```

4. Inspect `testEventAnalyses/{event_id}` and the Functions logs in the test
   project. Record the result without copying credentials or other sensitive
   values.
5. Optionally, verify the dashboard displays the result when the local server
   is configured for the same test project and the browser has an authenticated
   session. Dashboard verification is not required to establish that the model
   call succeeded.
6. Preserve the minimal test evidence, then delete the synthetic source and
   analysis documents from the test project if they are no longer needed.

For another attempt, generate a fresh `test_run_id` and matching `event_id`.
The trigger is create-only; editing an existing document does not start a new
analysis.

## Expected results

- A matching `testEventAnalyses/{event_id}` document reaches `COMPLETED`.
- Its `model` field equals the configured `AI_ANALYSIS_MODEL`.
- Its `analysis` contains `summary`, `assessment`, and `recommendation` within
  the handler's validation limits.
- No corresponding document is created in the production project.
- The event is clearly identified as synthetic and is not treated as a real
  sensor reading or safety determination.

## Failure handling

- If analysis fails, capture the status, `last_error_code`, event ID, and
  relevant test-project Functions log details. `attempt-limit` means retries
  were exhausted; by itself it does not identify whether the model ID,
  permissions, API enablement, or another provider issue caused the failure.
- Do not repeatedly create test events while diagnosing a failure. Each new
  event can trigger additional model calls.
- Keep failed test documents until their failure evidence is recorded. Use a
  fresh event ID for a subsequent run rather than assuming edits will retrigger
  the function.

## Out of scope

- ESP32 firmware changes, GPIO work, MQTT transport validation, and physical
  sensor testing.
- Production deployment, production Firestore writes, and production model
  selection.
- Changes to the analysis prompt, model response schema, retry policy, or
  notification UI.
