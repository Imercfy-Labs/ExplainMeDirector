#!/usr/bin/env ts-node
/**
 * Diagnostic script to check Firebase Functions configuration
 * Run with: npx ts-node scripts/check-config.ts
 */

import * as dotenv from "dotenv";
import * as path from "path";
import * as fs from "fs";

// Load environment variables
dotenv.config({ path: path.join(__dirname, "../.env") });

interface CheckResult {
  name: string;
  status: "ok" | "warning" | "error";
  message: string;
}

const checks: CheckResult[] = [];

// Check GEMINI_API_KEY
const geminiApiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
if (!geminiApiKey) {
  checks.push({
    name: "GEMINI_API_KEY",
    status: "error",
    message: "Missing GEMINI_API_KEY or GOOGLE_API_KEY. Set it in Firebase Console → Functions → Configuration → Environment Variables",
  });
} else {
  checks.push({
    name: "GEMINI_API_KEY",
    status: "ok",
    message: `Found (length: ${geminiApiKey.length})`,
  });
}

// Check FIREBASE_PROJECT_ID
const projectId = process.env.FIREBASE_PROJECT_ID || process.env.GCLOUD_PROJECT;
if (!projectId) {
  checks.push({
    name: "FIREBASE_PROJECT_ID",
    status: "warning",
    message: "Not set, will use default 'explainmedirector'",
  });
} else {
  checks.push({
    name: "FIREBASE_PROJECT_ID",
    status: "ok",
    message: `Set to: ${projectId}`,
  });
}

// Check prompt files
const promptDirs = [
  path.join(__dirname, "../src/prompts"),
  path.join(__dirname, "../lib/prompts"),
  path.join(__dirname, "../../apps/api/src/prompts"),
];

let promptDirFound = false;
for (const dir of promptDirs) {
  const systemPath = path.join(dir, "director.system.txt");
  if (fs.existsSync(systemPath)) {
    promptDirFound = true;
    checks.push({
      name: "Prompt Files",
      status: "ok",
      message: `Found in: ${dir}`,
    });
    break;
  }
}

if (!promptDirFound) {
  checks.push({
    name: "Prompt Files",
    status: "error",
    message: "Prompt files not found. Expected director.system.txt, director.user.txt, director.repair.txt",
  });
}

// Check Cloud Tasks configuration
const cloudTasksLocation = process.env.CLOUD_TASKS_LOCATION;
if (!cloudTasksLocation) {
  checks.push({
    name: "CLOUD_TASKS_LOCATION",
    status: "warning",
    message: "Not set, will use default 'us-east4'",
  });
} else {
  checks.push({
    name: "CLOUD_TASKS_LOCATION",
    status: "ok",
    message: `Set to: ${cloudTasksLocation}`,
  });
}

// Check Cloud Tasks queue names
const queueNames = [
  "CLOUD_TASKS_QUEUE_GENERATE_DIRECTOR",
  "CLOUD_TASKS_QUEUE_GENERATE_TTS",
  "CLOUD_TASKS_QUEUE_GENERATE_IMAGE",
  "CLOUD_TASKS_QUEUE_REGENERATE_SEGMENT",
  "CLOUD_TASKS_QUEUE_RENDER",
];

for (const queueName of queueNames) {
  const value = process.env[queueName];
  if (!value) {
    checks.push({
      name: queueName,
      status: "warning",
      message: `Not set, will use default queue name`,
    });
  } else {
    checks.push({
      name: queueName,
      status: "ok",
      message: `Set to: ${value}`,
    });
  }
}

// Print results
console.log("\n=== Firebase Functions Configuration Check ===\n");

const errors = checks.filter((c) => c.status === "error");
const warnings = checks.filter((c) => c.status === "warning");
const ok = checks.filter((c) => c.status === "ok");

if (errors.length > 0) {
  console.log("❌ ERRORS:\n");
  errors.forEach((check) => {
    console.log(`  ${check.name}: ${check.message}`);
  });
  console.log();
}

if (warnings.length > 0) {
  console.log("⚠️  WARNINGS:\n");
  warnings.forEach((check) => {
    console.log(`  ${check.name}: ${check.message}`);
  });
  console.log();
}

if (ok.length > 0) {
  console.log("✅ OK:\n");
  ok.forEach((check) => {
    console.log(`  ${check.name}: ${check.message}`);
  });
  console.log();
}

// Summary
console.log("=== Summary ===");
console.log(`Total checks: ${checks.length}`);
console.log(`✅ OK: ${ok.length}`);
console.log(`⚠️  Warnings: ${warnings.length}`);
console.log(`❌ Errors: ${errors.length}`);

if (errors.length > 0) {
  console.log("\n⚠️  Configuration has errors. Fix them before deploying functions.");
  process.exit(1);
} else if (warnings.length > 0) {
  console.log("\n⚠️  Configuration has warnings. Review them before deploying.");
  process.exit(0);
} else {
  console.log("\n✅ Configuration looks good!");
  process.exit(0);
}
