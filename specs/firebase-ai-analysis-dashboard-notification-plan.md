# Plan: Deliver Firebase AI Analysis to Web Notifications

## Status

Approved for implementation. Gemini Developer API analysis has returned successful results
in the dedicated test project, as recorded in
`firebase-ai-model-smoke-test-plan.md`. The local server's authenticated
analysis endpoint and dashboard polling/toast path already exist in source.
The remaining goal is to make the result path work and be verifiable in the
intended web-hosting mode, including the embedded production build.

## Goal

After a synthetic test event is analyzed, display its bounded AI response in
the web dashboard's notification area without requiring an ESP32, exposing
Firebase credentials, or treating the analysis as a real sensor reading or
safety determination.

Record the evidence in `.\specs\log_evidence\firebase_ai_delivery`

## Current implementation findings

- The local server exposes authenticated
  `GET /api/notifications/ai-analysis`. It reads only the synthetic
  `testEventAnalyses` collection, returns up to 50 sanitized records, and
  rejects unauthenticated access or a disabled/unavailable test feed.
- The reader currently applies a 50-document Firestore limit before sorting
  the returned records in memory. Verify that the API actually selects the
  newest 50 across the collection, including how records without timestamps
  are handled.
- The dashboard polls that endpoint every 15 seconds while authenticated. It
  displays completed summaries and failed-analysis notices as transient
  notifications, deduplicates notices by event/status, and excludes AI output
  from persistent notification history.
- The browser does not query Firestore directly; Firebase credentials remain
  on the server.
- `vite.config.js` currently sets `VITE_LAN_BRIDGE_URL` to an empty value for
  production builds. This can remove the bridge-dependent polling path from
  the embedded bundle. A local development build alone does not prove that the
  ESP32-hosted/production web assets can reach the local server.
- Existing backend and frontend behavior must be verified against a completed
  analysis in the dedicated test project. The browser should use an
  authenticated session with the local server configured for that same test
  project.

## Scope and working assumptions

- “Web notification” means a transient dashboard notification/toast, not a
  durable item in notification history. AI responses remain out of general
  notification history unless that product decision is explicitly changed.
- Only synthetic test analysis is in scope. No production Firestore feed,
  physical sensor interpretation, device command, or control action is added.
- The browser communicates with the authenticated local server over the
  existing TLS/session mechanism; it never receives the Gemini API key or
  accesses Firestore directly.
- No ESP32 is required. Existing completed analysis documents or one newly
  generated test event can verify delivery.

## Plan

1. **Confirm delivery destination and audience**
   - Confirm transient toast behavior is the intended notification UX.
   - Confirm which authenticated roles should see the synthetic test result.
   - Keep the UI label explicit that the result is synthetic test analysis.

2. **Resolve endpoint discovery for the embedded web build**
   - Trace how the dashboard, ESP32 web assets, and local server are hosted
     during the intended test.
   - Select a safe way for the embedded bundle to discover/configure the local
     server endpoint at runtime. Do not silently hardcode a laptop/hotspot IP
     in checked-in source or production assets.
   - Preserve TLS, allowed-origin checks, and session-cookie authentication.
     Do not broaden listener binding or CORS as a shortcut.
   - Ensure production compilation does not tree-shake the analysis-fetch
     path when it is intended to be available.

3. **Verify the authenticated server feed**
   - With the test server configured for the dedicated test project, request
     the endpoint using an authenticated session.
   - Confirm completed, processing, and failed statuses serialize only
     approved fields; verify the 50-record bound and that it selects the
     newest 50 records before returning them newest-first. Define handling for
     records without timestamps. Confirm there are no claim tokens, raw
     provider errors, or credentials.
   - Confirm unauthenticated requests are denied and disabled/unavailable
     Firestore returns an explicit unavailable response.

4. **Verify dashboard notification behavior**
   - Sign in and confirm an existing completed result is surfaced once on
     initial load.
   - Create or use a fresh synthetic test event and confirm its completed
     result appears after polling without refreshing the page.
   - Confirm a failed result produces a bounded failure notice and a
     `PROCESSING` result is not presented as completed.
   - Confirm repeated polls do not duplicate notices; sign-out stops polling.
   - Confirm AI notices do not enter persistent notification history and
     ordinary notification history remains unchanged.

5. **Build and verify the actual web-hosting mode**
   - Build the React assets using the selected endpoint-discovery approach.
   - Inspect the resulting embedded bundle to ensure the analysis-fetch path
     remains present, no unintended server address or key is embedded, and
     ordinary dashboard behavior is preserved.
   - Validate delivery in the intended hosted mode. If an ESP32 is still
     unavailable, use a local static/host simulation and record the boundary;
     do not claim ESP32-hosted verification.

6. **Record results and unresolved limits**
   - Record the test project identifier, model label, event ID(s), endpoint
     response status, notification behavior, and build/hosting mode without
     including secrets.
   - Record any remaining restrictions, including the test-only data scope
     and lack of physical-device verification.

## Acceptance criteria

- A completed synthetic analysis from the dedicated test project appears in
  the authenticated dashboard notification area without manual refresh.
- The result is clearly marked as synthetic and is not represented as a live
  sensor measurement or hazard determination.
- No duplicate toast is produced by repeated polling or repeated delivery of
  the same status.
- Unauthorized users cannot fetch the analysis feed; Firebase credentials
  and raw provider details are not returned to the browser.
- AI output is not persisted to general notification history under the
  current UX decision.
- The intended production/embedded build retains the fetch behavior without
  embedding an unintended host address or secret.
- No production Firebase data or ESP32 hardware is required for the planned
  validation.

## Out of scope

- Changing the Gemini model, prompt, API key handling, or Functions retry
  policy.
- Implementing production AI analysis or permanent notification-history
  storage for AI output.
- ESP32 sensor, GPIO, MQTT, and actuator behavior.
