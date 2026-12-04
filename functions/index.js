"use strict";

const {GoogleGenAI} = require("@google/genai");
const {getApps, initializeApp} = require("firebase-admin/app");
const {getFirestore} = require("firebase-admin/firestore");
const {setGlobalOptions} = require("firebase-functions");
const {defineSecret, defineString} = require("firebase-functions/params");
const {onDocumentCreated} = require("firebase-functions/v2/firestore");
const logger = require("firebase-functions/logger");
const {
  NOTIFICATION_HISTORY_COLLECTION,
  TEST_EVENT_COLLECTION,
  buildAnalysisPrompt,
  createAnalysisHandler,
  createHazardAnalysisHandler,
  isAuthorizedTestProject,
  parseAnalysisResponse,
} = require("./ai_analysis");

setGlobalOptions({maxInstances: 10});

if (getApps().length === 0) initializeApp();

const firestore = getFirestore();
const analysisModel = defineString("AI_ANALYSIS_MODEL", {
  default: "gemini-3.5-flash-lite",
});
const analysisTestProject = defineString("AI_ANALYSIS_TEST_PROJECT_ID");
const geminiApiKey = defineSecret("GEMINI_API_KEY");
let genAI;

/**
 * Lazily initializes Gemini Developer API with its bound Secret Manager key.
 * @return {GoogleGenAI} Gemini Developer API client.
 */
function getGenAI() {
  if (!genAI) {
    genAI = new GoogleGenAI({apiKey: geminiApiKey.value()});
  }
  return genAI;
}

/**
 * Calls Gemini with structured output and no client-supplied credentials.
 * @param {Object} event Validated synthetic event.
 * @return {Promise<Object>} Model and validated analysis response.
 */
async function generateEventAnalysis(event) {
  const model = analysisModel.value();
  const response = await getGenAI().models.generateContent({
    model,
    contents: buildAnalysisPrompt(event),
    config: {
      maxOutputTokens: 256,
      responseMimeType: "application/json",
      responseSchema: {
        type: "OBJECT",
        required: ["summary", "assessment", "recommendation"],
        properties: {
          summary: {type: "STRING"},
          assessment: {
            type: "STRING",
            enum: ["informational", "review"],
          },
          recommendation: {type: "STRING"},
        },
      },
      temperature: 0.1,
    },
  });
  return {
    model,
    analysis: parseAnalysisResponse(response.text),
  };
}

const analyzeSyntheticNotification = createAnalysisHandler({
  firestore,
  generateAnalysis: generateEventAnalysis,
  logger,
});

const analyzeHazardNotificationHandler = createHazardAnalysisHandler({
  firestore,
  generateAnalysis: generateEventAnalysis,
  logger,
});

/**
 * Prevents calls unless the runtime matches the approved test project.
 * @param {Function} handler Analysis handler to invoke.
 * @return {Function} Guarded Firestore cloud event handler.
 */
function guardConfiguredTestProject(handler) {
  return async (cloudEvent) => {
    const runtimeProject = process.env.GCLOUD_PROJECT ||
      process.env.GOOGLE_CLOUD_PROJECT;
    const configuredTestProject = analysisTestProject.value();
    if (!isAuthorizedTestProject(runtimeProject, configuredTestProject)) {
      logger.error("Refusing AI analysis outside the configured test project.");
      return;
    }
    return handler(cloudEvent);
  };
}

exports.analyzeSyntheticNotification = onDocumentCreated({
  document: `${TEST_EVENT_COLLECTION}/{eventId}`,
  region: "us-central1",
  secrets: [geminiApiKey],
  memory: "256MiB",
  timeoutSeconds: 120,
  maxInstances: 2,
  concurrency: 1,
  retry: true,
}, guardConfiguredTestProject(analyzeSyntheticNotification));

exports.analyzeHazardNotification = onDocumentCreated({
  document: `${NOTIFICATION_HISTORY_COLLECTION}/{notificationId}`,
  region: "us-central1",
  secrets: [geminiApiKey],
  memory: "256MiB",
  timeoutSeconds: 120,
  maxInstances: 2,
  concurrency: 1,
  retry: true,
}, guardConfiguredTestProject(analyzeHazardNotificationHandler));

