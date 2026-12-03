# Error logs

## Log 1

```json
{
  "insertId": "6b0ff41100042a32d8583d36",
  "jsonPayload": {
    "eventId": "aabbccddeeff-d87877785c7aa9ab-1",
    "message": "Error: Synthetic event AI analysis failed.\n    at entryFromArgs (/workspace/node_modules/firebase-functions/lib/logger/index.js:120:13)\n    at Object.error (/workspace/node_modules/firebase-functions/lib/logger/index.js:109:8)\n    at /workspace/ai_analysis.js:347:14",
    "reason": "404"
  },
  "resource": {
    "type": "cloud_run_revision",
    "labels": {
      "location": "us-central1",
      "revision_name": "analyzesyntheticnotification-00003-wib",
      "project_id": "testprojectesp32s3forfirebase",
      "service_name": "analyzesyntheticnotification",
      "configuration_name": "analyzesyntheticnotification"
    }
  },
  "timestamp": "2026-12-02T10:33:53.272946Z",
  "severity": "ERROR",
  "labels": {
    "instanceId": "00e8a408bd5c1993572702ed454dfd9f8f231a468a109148e6939641212ca56cd0144553ab5a156c4bb49531c26f12886afbe8f2ba99899ea3864f3a621f6c95376336ee467d894e53d1a2fd67e3ed9d5feb15cc3c546535d0",
    "goog-managed-by": "cloudfunctions",
    "firebase-functions-hash": "9be481eb7ad533eddedf4927ce960142ad865cb8",
    "goog-drz-cloudfunctions-location": "us-central1",
    "run.googleapis.com/base_image_versions": "us-docker.pkg.dev/serverless-runtimes/google-24-full/runtimes/nodejs24:nodejs24_20261104_24_22_1_RC00",
    "goog-drz-cloudfunctions-id": "analyzesyntheticnotification",
    "execution_id": "5znaz13k8apa"
  },
  "logName": "projects/testprojectesp32s3forfirebase/logs/run.googleapis.com%2Fstderr",
  "trace": "projects/testprojectesp32s3forfirebase/traces/24aee9eac3938571b09820eeecf814a1",
  "receiveTimestamp": "2026-12-02T10:33:53.279875777Z",
  "spanId": "10108358598395336980",
  "errorGroups": [
    {
      "id": "CKqOjv2IqNbkwAE"
    }
  ]
}
```

## Log 2

```js
{
  "insertId": "6b0ff42000066ea6faa5c703",
  "jsonPayload": {
    "eventId": "aabbccddeeff-d87877785c7aa9ab-1",
    "message": "Error: Synthetic event AI analysis failed.\n    at entryFromArgs (/workspace/node_modules/firebase-functions/lib/logger/index.js:120:13)\n    at Object.error (/workspace/node_modules/firebase-functions/lib/logger/index.js:109:8)\n    at /workspace/ai_analysis.js:347:14",
    "reason": "404"
  },
  "resource": {
    "type": "cloud_run_revision",
    "labels": {
      "location": "us-central1",
      "project_id": "testprojectesp32s3forfirebase",
      "revision_name": "analyzesyntheticnotification-00003-wib",
      "configuration_name": "analyzesyntheticnotification",
      "service_name": "analyzesyntheticnotification"
    }
  },
  "timestamp": "2026-12-02T10:34:08.421542Z",
  "severity": "ERROR",
  "labels": {
    "firebase-functions-hash": "9be481eb7ad533eddedf4927ce960142ad865cb8",
    "goog-drz-cloudfunctions-id": "analyzesyntheticnotification",
    "goog-drz-cloudfunctions-location": "us-central1",
    "goog-managed-by": "cloudfunctions",
    "run.googleapis.com/base_image_versions": "us-docker.pkg.dev/serverless-runtimes/google-24-full/runtimes/nodejs24:nodejs24_20261104_24_22_1_RC00",
    "instanceId": "00e8a408bd5c1993572702ed454dfd9f8f231a468a109148e6939641212ca56cd0144553ab5a156c4bb49531c26f12886afbe8f2ba99899ea3864f3a621f6c95376336ee467d894e53d1a2fd67e3ed9d5feb15cc3c546535d0",
    "execution_id": "5znnbzwtgyez"
  },
  "logName": "projects/testprojectesp32s3forfirebase/logs/run.googleapis.com%2Fstderr",
  "trace": "projects/testprojectesp32s3forfirebase/traces/2557abe35aed2db4682befcbe46c64c0",
  "receiveTimestamp": "2026-12-02T10:34:08.428230533Z",
  "spanId": "1884714168068251264",
  "errorGroups": [
    {
      "id": "CKqOjv2IqNbkwAE"
    }
  ]
}
```

## Log 3

```js
{
  "insertId": "6b0ff431000604b6ec001ff1",
  "jsonPayload": {
    "reason": "404",
    "message": "Error: Synthetic event AI analysis failed.\n    at entryFromArgs (/workspace/node_modules/firebase-functions/lib/logger/index.js:120:13)\n    at Object.error (/workspace/node_modules/firebase-functions/lib/logger/index.js:109:8)\n    at /workspace/ai_analysis.js:347:14",
    "eventId": "aabbccddeeff-d87877785c7aa9ab-1"
  },
  "resource": {
    "type": "cloud_run_revision",
    "labels": {
      "project_id": "testprojectesp32s3forfirebase",
      "location": "us-central1",
      "service_name": "analyzesyntheticnotification",
      "revision_name": "analyzesyntheticnotification-00003-wib",
      "configuration_name": "analyzesyntheticnotification"
    }
  },
  "timestamp": "2026-12-02T10:34:25.394422Z",
  "severity": "ERROR",
  "labels": {
    "firebase-functions-hash": "9be481eb7ad533eddedf4927ce960142ad865cb8",
    "goog-drz-cloudfunctions-id": "analyzesyntheticnotification",
    "instanceId": "00e8a408bd5c1993572702ed454dfd9f8f231a468a109148e6939641212ca56cd0144553ab5a156c4bb49531c26f12886afbe8f2ba99899ea3864f3a621f6c95376336ee467d894e53d1a2fd67e3ed9d5feb15cc3c546535d0",
    "goog-drz-cloudfunctions-location": "us-central1",
    "run.googleapis.com/base_image_versions": "us-docker.pkg.dev/serverless-runtimes/google-24-full/runtimes/nodejs24:nodejs24_20261104_24_22_1_RC00",
    "goog-managed-by": "cloudfunctions",
    "execution_id": "5zo0jabhz8oe"
  },
  "logName": "projects/testprojectesp32s3forfirebase/logs/run.googleapis.com%2Fstderr",
  "trace": "projects/testprojectesp32s3forfirebase/traces/0d87ce2e35dae287764b127e0178bfc8",
  "receiveTimestamp": "2026-12-02T10:34:25.403903898Z",
  "spanId": "6546453281804270969",
  "errorGroups": [
    {
      "id": "CKqOjv2IqNbkwAE"
    }
  ]
}
```

## Log 4

```js
{
  "insertId": "6b0ff447000667aca3bc1100",
  "jsonPayload": {
    "message": "Error: Synthetic event AI analysis failed.\n    at entryFromArgs (/workspace/node_modules/firebase-functions/lib/logger/index.js:120:13)\n    at Object.error (/workspace/node_modules/firebase-functions/lib/logger/index.js:109:8)\n    at /workspace/ai_analysis.js:347:14",
    "reason": "404",
    "eventId": "aabbccddeeff-d87877785c7aa9ab-1"
  },
  "resource": {
    "type": "cloud_run_revision",
    "labels": {
      "configuration_name": "analyzesyntheticnotification",
      "location": "us-central1",
      "revision_name": "analyzesyntheticnotification-00003-wib",
      "service_name": "analyzesyntheticnotification",
      "project_id": "testprojectesp32s3forfirebase"
    }
  },
  "timestamp": "2026-12-02T10:34:47.419756Z",
  "severity": "ERROR",
  "labels": {
    "goog-drz-cloudfunctions-location": "us-central1",
    "execution_id": "5zohj8xipwje",
    "goog-drz-cloudfunctions-id": "analyzesyntheticnotification",
    "firebase-functions-hash": "9be481eb7ad533eddedf4927ce960142ad865cb8",
    "goog-managed-by": "cloudfunctions",
    "run.googleapis.com/base_image_versions": "us-docker.pkg.dev/serverless-runtimes/google-24-full/runtimes/nodejs24:nodejs24_20261104_24_22_1_RC00",
    "instanceId": "00e8a408bd5c1993572702ed454dfd9f8f231a468a109148e6939641212ca56cd0144553ab5a156c4bb49531c26f12886afbe8f2ba99899ea3864f3a621f6c95376336ee467d894e53d1a2fd67e3ed9d5feb15cc3c546535d0"
  },
  "logName": "projects/testprojectesp32s3forfirebase/logs/run.googleapis.com%2Fstderr",
  "trace": "projects/testprojectesp32s3forfirebase/traces/d86196cef78be0787afb359f313fd7ce",
  "receiveTimestamp": "2026-12-02T10:34:47.430904084Z",
  "spanId": "5131202879371952648",
  "errorGroups": [
    {
      "id": "CKqOjv2IqNbkwAE"
    }
  ]
}
```

## Log 5

```js
{
  "insertId": "6b0ff46100092b89d4e589ca",
  "jsonPayload": {
    "reason": "404",
    "message": "Error: Synthetic event AI analysis failed.\n    at entryFromArgs (/workspace/node_modules/firebase-functions/lib/logger/index.js:120:13)\n    at Object.error (/workspace/node_modules/firebase-functions/lib/logger/index.js:109:8)\n    at /workspace/ai_analysis.js:347:14",
    "eventId": "aabbccddeeff-d87877785c7aa9ab-1"
  },
  "resource": {
    "type": "cloud_run_revision",
    "labels": {
      "service_name": "analyzesyntheticnotification",
      "location": "us-central1",
      "project_id": "testprojectesp32s3forfirebase",
      "revision_name": "analyzesyntheticnotification-00003-wib",
      "configuration_name": "analyzesyntheticnotification"
    }
  },
  "timestamp": "2026-12-02T10:35:13.600969Z",
  "severity": "ERROR",
  "labels": {
    "goog-drz-cloudfunctions-id": "analyzesyntheticnotification",
    "run.googleapis.com/base_image_versions": "us-docker.pkg.dev/serverless-runtimes/google-24-full/runtimes/nodejs24:nodejs24_20261104_24_22_1_RC00",
    "firebase-functions-hash": "9be481eb7ad533eddedf4927ce960142ad865cb8",
    "goog-drz-cloudfunctions-location": "us-central1",
    "execution_id": "5zp1m6o3refh",
    "goog-managed-by": "cloudfunctions",
    "instanceId": "00e8a408bd5c1993572702ed454dfd9f8f231a468a109148e6939641212ca56cd0144553ab5a156c4bb49531c26f12886afbe8f2ba99899ea3864f3a621f6c95376336ee467d894e53d1a2fd67e3ed9d5feb15cc3c546535d0"
  },
  "logName": "projects/testprojectesp32s3forfirebase/logs/run.googleapis.com%2Fstderr",
  "trace": "projects/testprojectesp32s3forfirebase/traces/7db90c1fb187a05d569c6c5f73ba93d1",
  "receiveTimestamp": "2026-12-02T10:35:13.608665567Z",
  "spanId": "2856007630468149621",
  "errorGroups": [
    {
      "id": "CKqOjv2IqNbkwAE"
    }
  ]
}
```

## Log 6

```js
{
  "insertId": "6b0ff47900064c0de8d78911",
  "jsonPayload": {
    "eventId": "aabbccddeeff-d87877785c7aa9ab-1",
    "message": "Error: Synthetic event analysis exhausted its retry limit.\n    at entryFromArgs (/workspace/node_modules/firebase-functions/lib/logger/index.js:120:13)\n    at Object.error (/workspace/node_modules/firebase-functions/lib/logger/index.js:109:8)\n    at /workspace/ai_analysis.js:274:14"
  },
  "resource": {
    "type": "cloud_run_revision",
    "labels": {
      "service_name": "analyzesyntheticnotification",
      "revision_name": "analyzesyntheticnotification-00003-wib",
      "configuration_name": "analyzesyntheticnotification",
      "location": "us-central1",
      "project_id": "testprojectesp32s3forfirebase"
    }
  },
  "timestamp": "2026-12-02T10:35:37.412685Z",
  "severity": "ERROR",
  "labels": {
    "goog-drz-cloudfunctions-location": "us-central1",
    "goog-managed-by": "cloudfunctions",
    "goog-drz-cloudfunctions-id": "analyzesyntheticnotification",
    "firebase-functions-hash": "9be481eb7ad533eddedf4927ce960142ad865cb8",
    "run.googleapis.com/base_image_versions": "us-docker.pkg.dev/serverless-runtimes/google-24-full/runtimes/nodejs24:nodejs24_20261104_24_22_1_RC00",
    "execution_id": "5zpk8lofanar",
    "instanceId": "00e8a408bd5c1993572702ed454dfd9f8f231a468a109148e6939641212ca56cd0144553ab5a156c4bb49531c26f12886afbe8f2ba99899ea3864f3a621f6c95376336ee467d894e53d1a2fd67e3ed9d5feb15cc3c546535d0"
  },
  "logName": "projects/testprojectesp32s3forfirebase/logs/run.googleapis.com%2Fstderr",
  "trace": "projects/testprojectesp32s3forfirebase/traces/212446d291e584f387b0fe7d399b5bd9",
  "receiveTimestamp": "2026-12-02T10:35:37.419272362Z",
  "spanId": "12514659861552664352",
  "errorGroups": [
    {
      "id": "CKqOjv2IqNbkwAE"
    }
  ]
}
```
