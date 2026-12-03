# Fault-Tolerant IoT Project

An ESP32-based IoT project focused on maintaining reliable device operation when connectivity or a supporting service is interrupted. The project brings together embedded control, network communication, and fault-handling strategies.

## Project overview

The ESP32 serves as the device controller. It can collect data from connected hardware, communicate with configured network services, and respond to interruptions according to the firmware's recovery logic. The specific sensors, services, and recovery mechanisms depend on the implementation in this repository.

## Objectives

- Detect communication or service failures.
- Handle interruptions without leaving the device in an undefined state.
- Restore normal operation when the failed connection or service becomes available again.
- Make fault scenarios straightforward to test and observe.

## Getting started

1. Open the firmware in the development environment used by the project.
2. Install the ESP32 board support and libraries required by the source code.
3. Configure network credentials and any project-specific settings; do not commit private credentials.
4. Build and upload the firmware to an ESP32 board.
5. Start the local MQTT broker and bridge (see below) if you want to test broker connectivity instead of relying only on the built-in dashboard simulation.
6. Monitor the device output, interrupt a relevant connection or service, and verify the firmware's behavior during failure and recovery.

## Local MQTT broker and LAN bridge

Initialize the local development broker from the repository root:

```powershell
.\local_server\Initialize-LocalBroker.ps1
```

By default, the broker's MQTT/TLS and WSS ports are bound to `127.0.0.1`
only. The script creates a local CA, broker certificate, topic-limited test
accounts, and a new `fault-tolerant-iot-mosquitto` container. Private keys
and generated credentials are kept under `%LOCALAPPDATA%\FaultTolerantIoT`,
outside the OneDrive repository. The previous stopped broker container and
its volumes are left untouched.

The initializer generates separate random passwords for the `esp32_test` and
`dashboard_bridge` accounts. For ESP32 setup, retrieve the `ESP32_MQTT_USERNAME`
and `ESP32_MQTT_PASSWORD` values from
`%LOCALAPPDATA%\FaultTolerantIoT\mosquitto\bridge.env`; do not commit this file
or paste the password into source code, a broker URI, or logs.

The default broker binding (`127.0.0.1`) is for laptop-only testing. To let an
ESP32 on the laptop hotspot connect, initialize the broker with the hotspot
host IP before creating it. For example, replace `192.168.137.1` with the
verified hotspot interface address:

```powershell
.\local_server\Initialize-LocalBroker.ps1 `
  -BrokerDnsName 192.168.137.1 `
  -BrokerIpAddress 192.168.137.1 `
  -BindAddress 192.168.137.1
```

The broker certificate must include the same address, and Windows firewall
access must be narrowly scoped to the hotspot network. The initializer refuses
to overwrite existing local broker configuration or credentials; do not delete
those files to change the binding without first reviewing and preserving them.

For the ESP32 to verify the broker's TLS certificate, copy the public CA
certificate into the firmware path:

```powershell
Copy-Item "$env:LOCALAPPDATA\FaultTolerantIoT\mosquitto\certs\ca.crt" `
  .\main\mqtt_connectivity\broker_ca.pem
```

`broker_ca.pem` is the project-expected filename for the CA certificate: this
copies `ca.crt` there; it does not create another certificate. The ESP32 embeds
this PEM file in its firmware when **Trust a local MQTT broker CA certificate**
is enabled, and uses it to verify the broker. It is public and safe to copy;
never copy `ca.key` or `server.key` into the project.

Open `idf.py menuconfig`, then under **ESP32 MQTT connectivity demo** set the
broker URI to `mqtts://<hotspot-host-ip>:8883`, the MQTT username and password
to the `esp32_test` values from `bridge.env`, and enable **Trust a local MQTT
broker CA certificate**. Configure the Wi-Fi credentials there as well, then
build and flash the firmware. These build-time credentials are embedded in the
firmware image; keep `sdkconfig` local and rebuild/reflash if they change.
The custom-CA option defaults to disabled. Before building, verify it is
enabled in `sdkconfig`:

```powershell
Select-String .\sdkconfig -Pattern '^CONFIG_CONNECTIVITY_MQTT_USE_CUSTOM_CA=y$'
```

If this prints no match, reopen `idf.py menuconfig`, enable the option, save,
then build and flash again. Editing `sdkconfig` alone does not update firmware
already flashed to the ESP32.

### ESP32 fallback access point

The ESP32 starts its own secured fallback access point when the station SSID is
missing, station setup fails, or an established station connection is lost.
Set **Fallback access point SSID** and a unique **Fallback access point
password** (8-63 characters) in `idf.py menuconfig` before building. An empty
or invalid password is rejected; the firmware will not create an open AP.

Connect directly to that SSID and open `http://192.168.4.1/`. The fallback AP
stays active after station Wi-Fi reconnects so local access is not dropped.
Station retries use bounded delays of 5, 10, 20, then 30 seconds, repeating at
30 seconds until a connection succeeds. `http://192.168.4.1/api/network/status`
reports observed station/AP state. The embedded dashboard also labels that
firmware network state separately from its simulated room readings and MQTT
bridge status. The AP does not route clients to the laptop, Docker, the broker,
the Internet, or cloud services; device control and GPIO hardware are not
implemented by this fallback.

Install the local service dependencies once, then verify certificate
validation, authentication, ACLs, and delivery:

```powershell
cd .\local_server
npm ci
node .\verify-broker.mjs
cd ..
docker compose --env-file .\local_server\.env -f .\local_server\docker-compose.yml ps
```

The verifier checks whether messages are actually delivered to identities
that should have write-only access; a successful MQTT subscription
acknowledgement alone does not establish read access. It does not reload or
restart Mosquitto. After changing a bind-mounted broker configuration or ACL,
verify the effective permissions after deliberately reloading or restarting
the broker during planned maintenance.

For phone/ESP32 hotspot testing, configure the Windows firewall from an
elevated PowerShell session. First identify the active hotspot interface:

```powershell
Get-NetIPAddress -AddressFamily IPv4 |
  Select-Object InterfaceAlias, IPAddress, PrefixLength
```

Preview the rules using the exact hotspot interface alias (the alias below is
the currently observed one; it may change):

```powershell
.\local_server\Configure-HotspotFirewall.ps1 `
  -HotspotInterfaceAlias "Local Area Connection* 2" `
  -ScopeDockerBackend `
  -WhatIf
```

If the preview shows the intended hotspot address and subnet, run the same
command without `-WhatIf` from elevated PowerShell. It creates hotspot-scoped
inbound rules for Vite HTTPS (TCP 5173), authenticated dashboard bridge WSS
(TCP 8081), and ESP32 MQTT/TLS (TCP 8883). It also narrows Docker Desktop's
inbound allowance to the selected hotspot address and subnet. That Docker
rule applies to every Docker-published port on this laptop; other Docker
workloads will also become hotspot-only. The original Docker rule address
scopes and edge-traversal policies are backed up outside the repository under
`%LOCALAPPDATA%\FaultTolerantIoT\firewall`.

Docker Desktop's existing inbound rules may use `DeferToUser` edge traversal,
which Windows does not permit together with an address restriction. The helper
changes that policy to `Block` before applying the hotspot address scope and
verifies each updated rule. The original edge-traversal policy is included in
the backup and restored by `-RestoreDockerBackend`.

Configure the local HTTPS dashboard and authenticated WSS bridge using the
same active interface:

```powershell
.\local_server\Configure-LanDashboard.ps1 `
  -HotspotInterfaceAlias "Local Area Connection* 2"
```

This verifies the local server certificate includes the hotspot IP and updates
ignored local environment files. The browser does not receive a reusable
bridge token. Instead, the dashboard uses an HttpOnly session cookie issued by
the local server.

Before opening `https://<hotspot-host-ip>:5173`, install the public
`%LOCALAPPDATA%\FaultTolerantIoT\mosquitto\certs\ca.crt` as a trusted root CA
on each browser device. Do not import `server.crt`: that is the server's leaf
certificate, not the CA to trust. In the Windows Certificate Import Wizard,
select **Current User** and **Place all certificates in the following store**,
then choose **Trusted Root Certification Authorities**. Do not place this
self-signed CA in **Intermediate Certification Authorities** or **Other
People**. The trusted-root entry should be the self-issued **Fault Tolerant IoT
Local CA** certificate; server certificates issued to `localhost` or the
hotspot IP are not that CA. Browser-specific or phone certificate stores may
use different menus, but the CA must be trusted for identifying websites.
Never copy `ca.key` or `server.key` to a browser device, and do not bypass
certificate warnings.

Before first login, create the administrator from a terminal on the laptop:

```powershell
cd .\local_server
npm run setup:admin
```

The command prompts for a username and hidden password, refuses to overwrite an
existing account file, and creates the first administrator locally. The server
does not expose administrator bootstrap over HTTP. The runtime does not ship a
default administrator account. Once signed in, administrators can create
visitor accounts and enable or disable them from **User accounts**; public
visitor registration is not available. Disabling a visitor revokes their active
sessions. Browser-session cookies have no persistent lifetime; the server
expires sessions after six hours by default. Browser session restore may retain
a session cookie after a restart.
The password is hashed in the account file and cannot be recovered from
`%LOCALAPPDATA%\FaultTolerantIoT\local-server\users.json`. If an existing
administrator password is unknown, the current implementation has no password
recovery flow; do not delete or edit the account file as a workaround.
Keep credentials outside source control and never paste them into screenshots
or logs.

Restart the two development processes after configuring them:

```powershell
cd .\main\web_hoster\web\react_app
npm run dev
```

```powershell
cd .\local_server
npm run dev
```

The Vite server and bridge bind to the current hotspot IP, not every host
interface. The bridge uses TLS, validates the HTTPS dashboard Origin, and only
forwards the allowlisted connectivity-test topic. Browser access is authorized
by the server-side session cookie; the bridge does not expose a shared browser
credential or require the browser to store a token. The browser connection does
not support device commands.

The dashboard reports bridge status and the last ESP32 connectivity-test
message; a test message becomes stale after 70 seconds. It does not update
simulated room readings or device state. Keep the hotspot active and verify
its IP/certificate SAN when it changes. Do not bind services to `0.0.0.0` as
an access workaround.
The hotspot-specific `.env` settings are for `npm run dev`; production
`npm run build` intentionally omits the local bridge URL so the laptop's
address is not embedded in the ESP32 web assets.

### Isolated Firestore notification test

The optional Firestore path is only for synthetic notification tests. It is
disabled by default, uses the `test/esp32/notifications/v1` MQTT topic and the
`testEventNotifications` collection, and does not forward these events to the
dashboard or production Firebase. The ESP32 publisher is a separate build-time
option; enabling it sends four test notifications (Warning, Critical, Warning,
Critical) 60 seconds apart after MQTT connects.
The local server requires Node.js 22 or newer for its Firebase Admin SDK.

#### Recommended first run: local Firestore emulator

The emulator was missing from the local setup: `firebase.json` only enabled
single-project mode, without configuring a Firestore emulator or its port.
The portable config is [firebase.emulator.json](firebase.emulator.json), which
binds Firestore and the Emulator UI to loopback only. Install Firebase CLI and
Java 21 or newer, then start the emulator from the repository root in its own
terminal:

```powershell
npm install --global firebase-tools
java -version
firebase emulators:start --only firestore --project demo-fault-tolerant-iot --config firebase.emulator.json
```

Keep that terminal open. Firestore listens on `127.0.0.1:8080`; the Emulator
UI is at `http://127.0.0.1:4000/`. The explicit `demo-` project ID prevents
the CLI from selecting a real Firebase project. The rules file denies
untrusted client access; the local Admin SDK connects directly to the emulator
and needs no service-account JSON.

Set these local-only values in `local_server/.env` (or the bridge process
environment). The emulator path requires the test flag, loopback host, and
`demo-` project ID; credentials and production project ID can be left blank:

```text
FIRESTORE_TEST_ENABLED=true
FIRESTORE_TEST_EMULATOR=true
FIREBASE_TEST_PROJECT_ID=demo-fault-tolerant-iot
FIREBASE_PRODUCTION_PROJECT_ID=
FIRESTORE_EMULATOR_HOST=127.0.0.1:8080
GOOGLE_APPLICATION_CREDENTIALS=
```

The emulator host must be just `host:port` (no `http://`), and the bridge
rejects non-loopback hosts in emulator mode. With the emulator running, run
this smoke test from the repository root before starting the bridge or flashing
the ESP32:

```powershell
npm --prefix local_server run test:firebase-emulator
```

It verifies a Firestore write, readback, and duplicate protection, then deletes
its temporary document. Next, start the bridge with the existing `npm run dev`
instructions. After running the ESP32 mock test, inspect the
`testEventNotifications` collection in the Emulator UI and the local queue at
`%LOCALAPPDATA%\FaultTolerantIoT\local-server\test-event-outbox`. Emulator data
is local test data; it is not uploaded to Firebase. After changing broker
ACLs, restart the local Mosquitto container so the new test-topic permissions
take effect.

#### Optional cloud test project

For a real Firebase write test, create a dedicated test project, enable
Firestore, and create a server-side service identity for that project. Keep
its JSON credential outside the repository and Docker directories, restrict
access to the local-server account, and never use a Firebase web-app config as
a server credential. Set emulator mode off and configure:

```text
FIRESTORE_TEST_ENABLED=true
FIRESTORE_TEST_EMULATOR=false
FIREBASE_TEST_PROJECT_ID=<test-project-id>
FIREBASE_PRODUCTION_PROJECT_ID=<different-production-project-id>
FIRESTORE_EMULATOR_HOST=
GOOGLE_APPLICATION_CREDENTIALS=C:/Users/<your-name>/AppData/Local/FaultTolerantIoT/firebase-test/service-account.json
```

The credential's `project_id` must match the test project. The bridge rejects
credentials stored inside the repository and requires distinct test and
production project IDs in cloud mode. `FIRESTORE_TEST_ENABLED=false` leaves
both test destinations off.

In `idf.py menuconfig`, enable **Publish synthetic warning/critical
notifications for testing** under **ESP32 MQTT connectivity demo**, then build
and flash. This defaults off; do not enable it in normal firmware. The mock
events identify themselves as synthetic and use device uptime timestamps,
not wall-clock times or sensor measurements. The bridge stores a test event
under `%LOCALAPPDATA%\FaultTolerantIoT\local-server\test-event-outbox`
before acknowledging its QoS-1 MQTT delivery. Firestore writes use the event
ID as the document ID. Transient errors are retried with bounded backoff;
permanent Firestore errors are quarantined. The outbox holds up to 500 pending
events; a full or unavailable outbox is reported and the MQTT delivery is not
acknowledged as accepted.

Administrators can inspect the non-secret status at
`GET /api/admin/test-events/status`. This reports whether test mode is enabled,
whether the Firebase writer initialized, and pending/quarantined counts. It
does not claim that a queued event has reached Firestore. Automated local
checks run with `npm --prefix local_server test`. A live cloud write still
requires the user-configured test project and service identity; no Firebase
credentials are included in this repository.

#### Synthetic notification AI analysis

The Firebase Functions code includes a Firestore `onDocumentCreated` trigger
for `testEventNotifications/{eventId}` only. It accepts only the versioned
`esp32_mock` synthetic envelope and writes its bounded result to the separate
`testEventAnalyses/{eventId}` collection. It calls the Gemini Developer API
using an API key bound from Firebase Secret Manager to this function only. The
key is not in source, event payloads, firmware, or browser code. Model output
is advisory test analysis only, not a sensor reading, hazard determination, or
device command.

Run the local handler tests with:

```powershell
npm --prefix functions test
```

For a cloud deployment, use a dedicated test Firebase project with Firestore
and Cloud Functions enabled. Create a Gemini API key in Google AI Studio, then
store it as a Firebase Functions secret. The CLI prompts for the value; enter
it in the terminal and do not paste it into source code, `.env` files, or chat. Here is an example for the bash:

```powershell
firebase functions:secrets:set GEMINI_API_KEY --project testprojectesp32s3forfirebase
```

Set `AI_ANALYSIS_TEST_PROJECT_ID` to exactly the test project's ID in its
project-specific Functions parameter file; the function refuses model calls
if the runtime project differs. `AI_ANALYSIS_MODEL` defaults to
`gemini-3.5-flash-lite`; select a model supported by the Gemini Developer API.
The Developer API has its own quotas and billing, separate from Google Cloud
Blaze billing. Deploy only to the confirmed test project:

```powershell
firebase deploy --only functions:analyzeSyntheticNotification --project testprojectesp32s3forfirebase
```

The deployed test function must be redeployed after setting the secret to use
this provider. Provider retries stop after five attempts per event to bound
repeated calls; review Gemini Developer API pricing and quota before testing.
Analysis documents have no automatic TTL and must be retained or cleaned up
according to the test project's data policy.

### 30-minute LAN stability test

Before starting, make sure the phone trusts the local CA. Start the HTTPS
dashboard and authenticated bridge as described above, connect the ESP32 to
the hotspot, and sign in on the phone with a local account. Keep the phone
dashboard visible during the run.

In a third PowerShell terminal, run:

```powershell
cd .\local_server
$env:LOCAL_AUTH_ADMIN_USERNAME = Read-Host "Administrator username"
$securePassword = Read-Host "Administrator password" -AsSecureString
$env:LOCAL_AUTH_ADMIN_PASSWORD = (New-Object System.Net.NetworkCredential('', $securePassword)).Password
npm run test:lan -- --duration-minutes 30
Remove-Item Env:\LOCAL_AUTH_ADMIN_USERNAME, Env:\LOCAL_AUTH_ADMIN_PASSWORD
```

The monitor verifies the dashboard HTTPS certificate against the local CA,
checks the HTTPS page every 10 seconds, opens an authenticated WSS client,
confirms a WebSocket handshake without a valid session is rejected, tracks
broker status and the bridge topic allowlist, tracks ESP32 connectivity-test
freshness, and reconnects its monitoring client if the bridge restarts. It
does not restart Docker or other services automatically. You may shorten a
trial with `--duration-minutes 1` or adjust sampling with
`--sample-seconds 5` (allowed range: 5-60 seconds).

Keep the phone on the dashboard and note the time if its connection visibly
drops or returns. For a recovery test, optionally restart only the bridge
mid-run and wait for both the monitor and phone dashboard to reconnect before
testing another component. Broker/Docker and hotspot restarts interrupt
services; do those only as separate, deliberate tests, one at a time. A
laptop restart cannot be monitored by a process running on that laptop.

The script writes a timestamped CSV and summary under
`%LOCALAPPDATA%\FaultTolerantIoT\test-runs`. The report contains health
states and counts, not passwords, session cookies, MQTT payload, or device
identifier.
`PASS` means no observed interruption during the run; a recovered outage is
reported separately and should be reviewed alongside the timestamps. This
laptop-side monitor cannot inspect the phone UI or prove that Android trusts
the CA, so retain a phone screenshot after the run. It tests only the
connectivity-test topic, not sensors or device commands.

To restore the saved Docker firewall scopes and remove the project rules,
run these commands from an elevated PowerShell session:

```powershell
.\local_server\Configure-HotspotFirewall.ps1 -RestoreDockerBackend
.\local_server\Configure-HotspotFirewall.ps1 -Remove
```

The ESP32 demo supports trusting the local CA through the custom-CA menuconfig
option above. Do not disable TLS certificate validation to work around a
certificate or hostname mismatch.

Do not treat simulated dashboard state or broker connectivity test traffic
as live sensor or device-state evidence.

## Hardware and configuration

Use the ESP32-S3 board and any peripherals specified by the firmware. Check the source and configuration files for pin assignments, dependencies, network settings, and supported fault-recovery behavior.

Configure the station Wi-Fi SSID/password, MQTT broker URI, and MQTT credentials in **ESP32 MQTT connectivity demo** using `idf.py menuconfig`. For the local broker, use the generated `esp32_test` username and password described above. These build-time values are embedded in the firmware image and are not secure provisioning. Keep the local `sdkconfig` out of source control; never put credentials in the broker URI, source code, or logs. Configure a fallback AP password there as well if the fallback access point is needed.

The MQTT test client starts only after station Wi-Fi receives an IP address. It publishes to `demo/esp32-mqtt-connectivity/test` immediately after connecting and every 30 seconds. The versioned test payload is `{"schema_version":1,"kind":"connectivity_test","device_id":"<station-mac>","sequence":1}`; it is test data, not sensor telemetry or device state. Publications use QoS 0, and a local client acceptance log is not proof of broker receipt. Verify delivery with an independent subscriber.

The local broker uses MQTT/TLS on port 8883 and WSS on port 8084. It is
loopback-bound by default and not reachable from the ESP32. Do not use
`localhost` from another device or assume the ESP32 fallback AP routes to the
host. Hotspot access requires an active hotspot, a verified interface
address, an appropriate certificate SAN, and a narrow Windows firewall rule.
Do not disable TLS validation or forward broker ports from the router.

The React web interface is embedded in the ESP32 firmware and served over HTTP
at `http://esp32-lan.local/` when the client is connected to the same network
and supports mDNS.

## Status

This overview is intentionally implementation-neutral. Update it with the project's exact hardware, setup commands, implemented fault-tolerance features, and test results as those details are established.
