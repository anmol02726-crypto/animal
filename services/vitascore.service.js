/**
 * filename: services/vitascore.service.js
 * purpose: AI-powered photo triage (VitaScore Engine) with OpenAI Vision fallback.
 * key functions: analyzeAnimalPhoto, getMockVitaScore
 * author: RESQ Backend Team
 */

const fs = require("fs");
const path = require("path");
const dotenv = require("dotenv");
const { OpenAI } = require("openai");
const { logInfo, logError } = require("../utils/logger");

dotenv.config();

const openaiApiKey = process.env.OPENAI_API_KEY;
let openaiClient = null;

if (openaiApiKey) {
  openaiClient = new OpenAI({ apiKey: openaiApiKey });
  logInfo("VITASCORE", "INIT", "OpenAI client configured");
} else {
  logInfo("VITASCORE", "INIT_MOCK", "OPENAI_API_KEY not set; VitaScore will use mock values.");
}

const getMockVitaScore = (species) => {
  const s = (species || "").toLowerCase();
  switch (s) {
    case "dog":
      return { vitaScore: 82, severity: "CRITICAL", aiNotes: "Mock: suspected car impact; prioritize stabilization." };
    case "cat":
      return { vitaScore: 68, severity: "URGENT", aiNotes: "Mock: fall risk and potential fractures." };
    case "bird":
      return { vitaScore: 44, severity: "STABLE", aiNotes: "Mock: wing injury; low immediate risk." };
    case "cattle":
      return { vitaScore: 75, severity: "URGENT", aiNotes: "Mock: limb injury; requires vehicle-equipped unit." };
    default:
      return { vitaScore: 55, severity: "URGENT", aiNotes: "Mock: manual triage recommended." };
  }
};

const analyzeAnimalPhoto = async (imagePath) => {
  try {
    const absolutePath = path.resolve(imagePath);
    const buffer = fs.readFileSync(absolutePath);
    const base64 = buffer.toString("base64");

    if (!openaiClient) {
      const mock = getMockVitaScore("dog");
      return {
        vitaScore: mock.vitaScore,
        severity: mock.severity,
        species: "dog",
        injuryDescription: "Mock analysis only (OpenAI API key not configured).",
        aiNotes: mock.aiNotes,
        recommendedActions: ["Contact nearest NGO", "Keep animal calm", "Avoid moving the spine"],
        error: true,
      };
    }

    const response = await openaiClient.chat.completions.create({
      model: "gpt-4.1-mini",
      messages: [
        {
          role: "system",
          content:
            "You are a veterinary triage AI. Analyze the animal in this image. Return ONLY a JSON object with exactly these fields: { species: string, injury_description: string, severity: 'CRITICAL'|'URGENT'|'STABLE', vita_score: number (0-100), ai_notes: string, recommended_actions: string[] }. vita_score should reflect injury severity: 80-100 for life-threatening, 50-79 for urgent, 0-49 for stable. Be conservative — when in doubt, score higher.",
        },
        {
          role: "user",
          content: [
            {
              type: "input_image",
              image_url: {
                url: `data:image/jpeg;base64,${base64}`,
              },
            },
          ],
        },
      ],
      max_tokens: 400,
      temperature: 0.2,
    });

    const rawContent = response.choices[0]?.message?.content || "";
    let parsed;
    try {
      parsed = JSON.parse(rawContent);
    } catch (err) {
      logError("VITASCORE", "JSON_PARSE_FAILED", { rawContent });
      const mock = getMockVitaScore("dog");
      return {
        vitaScore: mock.vitaScore,
        severity: mock.severity,
        species: "dog",
        injuryDescription: "Parse error, using mock analysis.",
        aiNotes: mock.aiNotes,
        recommendedActions: ["Manual triage required"],
        error: true,
      };
    }

    const {
      species,
      injury_description,
      severity,
      vita_score,
      ai_notes,
      recommended_actions,
    } = parsed;

    if (
      typeof species !== "string" ||
      typeof injury_description !== "string" ||
      !["CRITICAL", "URGENT", "STABLE"].includes(severity) ||
      typeof vita_score !== "number" ||
      typeof ai_notes !== "string" ||
      !Array.isArray(recommended_actions)
    ) {
      throw new Error("Invalid VitaScore AI response shape");
    }

    return {
      vitaScore: Math.round(vita_score),
      severity,
      species,
      injuryDescription: injury_description,
      aiNotes: ai_notes,
      recommendedActions: recommended_actions,
      error: false,
    };
  } catch (err) {
    logError("VITASCORE", "ANALYZE_FAILED", err.message);
    return {
      vitaScore: 50,
      severity: "URGENT",
      species: "unknown",
      injuryDescription: "Automatic triage failed.",
      aiNotes: "Manual triage required — AI analysis unavailable",
      recommendedActions: ["Contact nearest NGO", "Provide basic first aid if safe"],
      error: true,
    };
  }
};

module.exports = {
  analyzeAnimalPhoto,
  getMockVitaScore,
};

