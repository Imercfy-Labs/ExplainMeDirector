#!/usr/bin/env ts-node
/**
 * Verify Cloud Run renderer service health endpoint
 * Run with: npx ts-node scripts/verify-renderer-health.ts
 */

import * as dotenv from "dotenv";
import * as path from "path";

// Load environment variables
dotenv.config({ path: path.join(__dirname, "../.env") });

const RENDERER_SERVICE_URL = process.env.RENDERER_SERVICE_URL;
const MAX_RETRIES = 3;
const TIMEOUT_MS = 30000; // 30 seconds per attempt
const RETRY_DELAY_MS = 2000; // 2 seconds base delay

interface HealthResponse {
  status: string;
  [key: string]: unknown;
}

async function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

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

async function checkHealthEndpoint(
  url: string,
  attempt: number
): Promise<HealthResponse> {
  const healthUrl = `${url}/health`;
  console.log(
    `Attempt ${attempt}/${MAX_RETRIES}: Checking health endpoint: ${healthUrl}`
  );

  try {
    const response = await fetchWithTimeout(healthUrl, TIMEOUT_MS);

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(
        `HTTP ${response.status} ${response.statusText}: ${errorText}`
      );
    }

    const data = await response.json();

    // Validate response structure
    if (typeof data !== "object" || data === null) {
      throw new Error("Invalid response: expected JSON object");
    }

    if (data.status !== "ok") {
      throw new Error(`Unexpected status: ${data.status}`);
    }

    return data as HealthResponse;
  } catch (error) {
    if (error instanceof Error) {
      if (error.name === "AbortError") {
        throw new Error(`Request timed out after ${TIMEOUT_MS}ms`);
      }
      throw error;
    }
    throw new Error(`Unknown error: ${String(error)}`);
  }
}

async function verifyHealth(): Promise<void> {
  console.log("\n=== Cloud Run Renderer Health Check ===\n");

  if (!RENDERER_SERVICE_URL) {
    console.error("❌ ERROR: RENDERER_SERVICE_URL is not set");
    console.error(
      "   Set it in .env file or Firebase Console → Functions → Configuration → Environment Variables"
    );
    process.exit(1);
  }

  console.log(`Renderer Service URL: ${RENDERER_SERVICE_URL}`);
  console.log(`Max retries: ${MAX_RETRIES}`);
  console.log(`Timeout per attempt: ${TIMEOUT_MS}ms`);
  console.log("");

  let lastError: Error | null = null;

  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    try {
      const healthData = await checkHealthEndpoint(
        RENDERER_SERVICE_URL,
        attempt
      );

      console.log("✅ Health check passed!");
      console.log(`   Response: ${JSON.stringify(healthData, null, 2)}`);
      console.log(
        "\n✅ Cloud Run renderer service is healthy and responding correctly."
      );
      process.exit(0);
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error));
      console.error(`❌ Attempt ${attempt} failed: ${lastError.message}`);

      if (attempt < MAX_RETRIES) {
        const delay = RETRY_DELAY_MS * Math.pow(2, attempt - 1); // Exponential backoff
        console.log(
          `   Waiting ${delay}ms before retry (handling potential cold start)...`
        );
        await sleep(delay);
      }
    }
  }

  console.error("\n❌ All health check attempts failed");
  console.error(`   Last error: ${lastError?.message}`);
  console.error("\nTroubleshooting:");
  console.error("   1. Verify RENDERER_SERVICE_URL is correct");
  console.error("   2. Check if Cloud Run service is deployed");
  console.error("   3. Verify service has /health endpoint");
  console.error("   4. Check Cloud Run logs for errors");
  console.error(
    "   5. Cold starts can take 10-30 seconds - wait and retry manually"
  );

  process.exit(1);
}

// Run verification
verifyHealth().catch((error) => {
  console.error("Fatal error:", error);
  process.exit(1);
});
