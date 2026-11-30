"use strict";

const {GoogleGenAI} = require("@google/genai");
const {getApps, initializeApp} = require("firebase-admin/app");
const {getFirestore} = require("firebase-admin/firestore");
const {setGlobalOptions} = require("firebase-functions");
const {defineString} = require("firebase-functions/params");
const {onDocumentCreated} = require("firebase-functions/v2/firestore");
const logger = require("firebase-functions/logger");
const {
  TEST_EVENT_COLLECTION,
  buildAnalysisPrompt,
  createAnalysisHandler,
  isAuthorizedTestProject,
  parseAnalysisResponse,
} = require("./ai_analysis");

setGlobalOptions({maxInstances: 10});

if (getApps().length === 0) initializeApp();

const firestore = getFirestore();
const analysisModel = defineString("AI_ANALYSIS_MODEL", {
  default: "gemini-2.5-flash",
});
const analysisTestProject = defineString("AI_ANALYSIS_TEST_PROJECT_ID");
let genAI;

/**
 * Lazily initializes Vertex AI with the function's runtime identity.
 * @return {GoogleGenAI} Vertex AI client.
 */
function getGenAI() {
  if (!genAI) {
    const project = process.env.GCLOUD_PROJECT ||
      process.env.GOOGLE_CLOUD_PROJECT;
    if (!project) {
      const error = new Error(
          "Cloud project ID is unavailable to the function runtime.");
      error.code = "missing-project-id";
      throw error;
    }
    genAI = new GoogleGenAI({
      vertexai: true,
      project,
      location: "us-central1",
    });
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

/**
 * Prevents calls unless the runtime matches the approved test project.
 * @param {Object} cloudEvent Firestore creation event.
 * @return {Promise<void>} Completion of the analysis handler.
 */
async function analyzeOnlyInConfiguredTestProject(cloudEvent) {
  const runtimeProject = process.env.GCLOUD_PROJECT ||
    process.env.GOOGLE_CLOUD_PROJECT;
  const configuredTestProject = analysisTestProject.value();
  if (!isAuthorizedTestProject(runtimeProject, configuredTestProject)) {
    logger.error("Refusing AI analysis outside the configured test project.");
    return;
  }
  return analyzeSyntheticNotification(cloudEvent);
}

exports.analyzeSyntheticNotification = onDocumentCreated({
  document: `${TEST_EVENT_COLLECTION}/{eventId}`,
  region: "us-central1",
  memory: "256MiB",
  timeoutSeconds: 120,
  maxInstances: 2,
  concurrency: 1,
  retry: true,
}, analyzeOnlyInConfiguredTestProject);

