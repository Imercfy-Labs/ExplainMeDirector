#!/usr/bin/env ts-node
/**
 * Verify renderer service configuration
 * Run with: npx ts-node scripts/verify-renderer-config.ts
 */

import * as dotenv from "dotenv";
import * as path from "path";

// Load environment variables
dotenv.config({ path: path.join(__dirname, "../.env") });

const RENDERER_SERVICE_URL = process.env.RENDERER_SERVICE_URL;
const TIMEOUT_MS = 10000; // 10 seconds for quick connectivity check

async function fetchWithTimeout(
  url: string,
  timeoutMs: number
): Promise<Response> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(url, {
      method: "GET",
      signal: controller.signal,
      headers: {
        "Content-Type": "application/json",
      },
    });
    clearTimeout(timeoutId);
    return response;
  } catch (error) {
    clearTimeout(timeoutId);
    throw error;
  }
}

async function testConnectivity(url: string): Promise<boolean> {
  try {
    const healthUrl = `${url}/health`;
    const response = await fetchWithTimeout(healthUrl, TIMEOUT_MS);
    return response.ok;
  } catch (error) {
    return false;
  }
}

async function verifyConfig(): Promise<void> {
  console.log("\n=== Renderer Service Configuration Check ===\n");

  // Check if RENDERER_SERVICE_URL is set
  if (!RENDERER_SERVICE_URL) {
    console.log("⚠️  RENDERER_SERVICE_URL: NOT SET");
    console.log("\n📋 Configuration Mode: STUB MODE");
    console.log(
      "   The render worker will use stub mode (simulated rendering)"
    );
    console.log("\n💡 To enable Cloud Run mode:");
    console.log(
      "   1. Set RENDERER_SERVICE_URL in .env file (for local development)"
    );
    console.log(
      "   2. Set RENDERER_SERVICE_URL in Firebase Console → Functions → Configuration → Environment Variables (for production)"
    );
    console.log(
      "   3. Redeploy functions: npm run deploy (in apps/functions)"
    );
    process.exit(0);
  }

  console.log(`✅ RENDERER_SERVICE_URL: ${RENDERER_SERVICE_URL}`);
  console.log("\n📋 Configuration Mode: CLOUD RUN MODE");
  console.log("   The render worker will call the Cloud Run service");

  // Test connectivity
  console.log("\n🔍 Testing connectivity to renderer service...");
  const isReachable = await testConnectivity(RENDERER_SERVICE_URL);

  if (isReachable) {
    console.log("✅ Service is reachable");
    console.log(
      "\n💡 Run 'npm run verify:renderer-health' to perform a full health check"
    );
  } else {
    console.log("⚠️  Service connectivity check failed");
    console.log("   This could be due to:");
    console.log("   - Cold start (service may take 10-30 seconds to start)");
    console.log("   - Network issues");
    console.log("   - Incorrect URL");
    console.log(
      "\n💡 Run 'npm run verify:renderer-health' for a full health check with retries"
    );
  }

  console.log("\n=== Summary ===");
  console.log(`Mode: ${RENDERER_SERVICE_URL ? "Cloud Run" : "Stub"}`);
  console.log(
    `Service URL: ${RENDERER_SERVICE_URL || "Not configured (using stub)"}`
  );
  console.log(`Connectivity: ${isReachable ? "✅ Reachable" : "⚠️  Not reachable"}`);

  process.exit(0);
}

// Run verification
verifyConfig().catch((error) => {
  console.error("Fatal error:", error);
  process.exit(1);
});
