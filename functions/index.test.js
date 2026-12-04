"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const {
  analyzeHazardNotification,
  analyzeSyntheticNotification,
} = require("./index");

test(
    "AI trigger is test-event-only and binds the Developer API key secret",
    () => {
      const endpoint = analyzeSyntheticNotification.__endpoint;

      assert.equal(
          endpoint.eventTrigger.eventType,
          "google.cloud.firestore.document.v1.created");
      assert.equal(
          endpoint.eventTrigger.eventFilterPathPatterns.document,
          "testEventNotifications/{eventId}");
      assert.deepEqual(
          endpoint.secretEnvironmentVariables.map(({key}) => key),
          ["GEMINI_API_KEY"]);
    });

test(
    "hazard AI trigger watches notificationHistory and binds GEMINI_API_KEY",
    () => {
      const endpoint = analyzeHazardNotification.__endpoint;

      assert.equal(
          endpoint.eventTrigger.eventType,
          "google.cloud.firestore.document.v1.created");
      assert.equal(
          endpoint.eventTrigger.eventFilterPathPatterns.document,
          "notificationHistory/{notificationId}");
      assert.deepEqual(
          endpoint.secretEnvironmentVariables.map(({key}) => key),
          ["GEMINI_API_KEY"]);
    });
