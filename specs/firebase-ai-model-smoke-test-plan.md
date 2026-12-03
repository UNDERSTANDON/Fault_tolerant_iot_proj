# Plan: Hardware-Free Firebase AI Model Smoke Test

## Status

Smoke test successful: the user reports three Gemini Developer API calls
returned responses in the dedicated test project. The shared Firestore
screenshot shows completed analysis documents using
`gemini-3.5-flash-lite`. The deployed implementation is now using the Gemini
Developer API rather than Vertex AI. Keep the prior failed Vertex AI attempt
as historical evidence; it does not describe the current provider path.
Current test project: `testprojectesp32s3forfirebase`. Do not use production.

## Goal

Verify that the deployed Firestore trigger:

1. accepts a schema-valid synthetic notification,
2. calls the explicitly configured Gemini Developer API model, and
3. writes the structured response to `testEventAnalyses`.

The test checks the selected model and the deployed request path. It does not
validate ESP32 hardware, MQTT delivery, physical sensors, or production
behavior.

Record the evidence in `.\specs\log_evidence\firebase_ai_test`

## Existing behavior and boundaries

- `analyzeSyntheticNotification` runs on document creation under
  `testEventNotifications/{eventId}`. It validates the synthetic event before
  calling Gemini and requires `AI_ANALYSIS_TEST_PROJECT_ID` to match the
  runtime Firebase project.
- `AI_ANALYSIS_MODEL` selects the model; the code default is
  `gemini-3.5-flash-lite`. The Developer API is not routed through Vertex AI
  and does not use a Vertex AI region.
- The existing `local_server` Firestore emulator smoke test verifies a
  Firestore write/read and duplicate handling. It does not call the Functions
  trigger or Gemini Developer API, and removes its temporary document.
- The model call may be retried, up to the handler's five-attempt limit. A
  test event can therefore cause more than one billable model request.

## Preconditions

- Use a dedicated test Firebase project that is distinct from production.
- Confirm the exact model ID is currently supported by the Gemini Developer
  API; do not assume that a configured string or code default proves
  availability.
- Set `AI_ANALYSIS_MODEL` to the chosen model and
  `AI_ANALYSIS_TEST_PROJECT_ID` to the dedicated test project. Keep credentials
  and secret values out of this plan, event payloads, and screenshots.
- Create an API key in Google AI Studio and store it as the Firebase Functions
  secret `GEMINI_API_KEY`. Do not put the key in `.env`, source, event data,
  logs, screenshots, or chat. Developer API quota/billing is separate from
  Google Cloud Blaze billing.
- Deploy the Functions trigger to the test project after setting the secret.
- Verify the deployment target before creating the test document. Do not
  deploy or write a test event to production.

## Test procedure

1. Record the chosen model ID and confirm it is available through the Gemini
   Developer API.
2. Configure the two parameters above in the test project's Functions
   parameter file. Store the API key in Secret Manager through the Firebase
   CLI, which prompts for it without adding it to the repository:

   ```powershell
   firebase functions:secrets:set GEMINI_API_KEY --project testprojectesp32s3forfirebase
   ```

3. Deploy only `analyzeSyntheticNotification` to the confirmed test project:

   ```powershell
   firebase deploy --only functions:analyzeSyntheticNotification --project testprojectesp32s3forfirebase
   ```

4. **Only after the secret is set and the updated function deploys
   successfully**, create one new document in Firestore. This create operation
   triggers the model request and may incur Developer API usage.

   - Open the [test project's Firestore Data page](https://console.firebase.google.com/project/testprojectesp32s3forfirebase/firestore/databases/-default-/data).
   - Confirm the project shown in the console is
     `testprojectesp32s3forfirebase`; do not use production.
   - Click **Start collection** (or **Add collection**), enter
     `testEventNotifications` as the Collection ID, then click **Next**.
   - For Document ID, choose **Custom ID** instead of Auto-ID. Enter
     `aabbccddeeff-0123456789abcdef-1`. It must exactly match the `event_id`
     field below.
   - Add all 13 fields below. Enter each field name, select its type, and enter
     the value. In particular, use **boolean** for `is_test` and **number**
     for `schema_version`, `sequence`, and `timestamp_ms`; the rest are
     **strings**. Do not add extra fields.
   - Click **Save** once, and do not edit the document to try to retrigger it.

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

5. In Firestore Data, look for the new `testEventAnalyses` collection and open
   the document with the same ID. The trigger may take a short time to finish.
   A successful run has `status: COMPLETED`, the configured model in `model`,
   and `summary`, `assessment`, and `recommendation` under `analysis`. If it
   does not complete, inspect the Functions logs and record the status,
   `last_error_code`, and event ID without copying credentials or secret
   values.
6. Optionally, verify the dashboard displays the result when the local server
   is configured for the same test project and the browser has an authenticated
   session. Dashboard verification is not required to establish that the model
   call succeeded.
7. Preserve the minimal test evidence, then delete the synthetic source and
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
