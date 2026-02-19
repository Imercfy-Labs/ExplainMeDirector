import { HttpsError, CallableRequest } from "firebase-functions/v2/https";
import { verifyCallableAuth, initializeFirebaseAdmin } from "../lib/auth";
import { getVersionDoc } from "../lib/firestore";
import { createJob, generateJobId, JOB_STATUS, updateJobStatus } from "../lib/jobs";
import { createCloudTask, getWorkerUrl } from "../lib/cloud-tasks";
import { VersionStatus } from "@explainme/shared";
import { isGeminiAvailable } from "../lib/gemini";
import * as admin from "firebase-admin";

interface GenerateDirectorRequest {
  packageId: string;
  version: number;
  subject: string;
  grade: number;
  lessonTitle: string;
  conceptTitle: string;
  language: string;
  targetDurationSec: number;
  conceptText: string;
}

export async function generateDirector(
  request: CallableRequest<GenerateDirectorRequest>,
): Promise<{ ok: boolean; jobId: string }> {
  try {
    // Ensure Firebase Admin is initialized before proceeding
    initializeFirebaseAdmin();
    
    console.error("[generateDirector] Function called", {
      hasData: !!request.data,
      packageId: request.data?.packageId,
      version: request.data?.version,
      hasAuth: !!request.auth,
      authUid: request.auth?.uid,
      appsInitialized: admin.apps.length,
    });
    
    const auth = await verifyCallableAuth(request);
    console.error("[generateDirector] Auth verified", {
      uid: auth.uid,
      role: auth.role,
      email: auth.email,
    });
    
    // Check role: creator or admin
    if (auth.role && auth.role !== "creator" && auth.role !== "admin") {
      throw new HttpsError("permission-denied", "Only creators and admins can generate director");
    }

    const { packageId, version, subject, grade, lessonTitle, conceptTitle, language, targetDurationSec, conceptText } = request.data;

    // Detailed validation logging
    const missingFields: string[] = [];
    const invalidTypes: string[] = [];
    
    if (!packageId) missingFields.push("packageId");
    if (version === undefined || version === null) missingFields.push("version");
    else if (typeof version !== "number") invalidTypes.push("version (expected number, got " + typeof version + ")");
    
    if (!subject) missingFields.push("subject");
    if (grade === undefined || grade === null) missingFields.push("grade");
    else if (typeof grade !== "number") invalidTypes.push("grade (expected number, got " + typeof grade + ")");
    
    if (!lessonTitle) missingFields.push("lessonTitle");
    if (!conceptTitle) missingFields.push("conceptTitle");
    if (!language) missingFields.push("language");
    
    if (targetDurationSec === undefined || targetDurationSec === null) missingFields.push("targetDurationSec");
    else if (typeof targetDurationSec !== "number") invalidTypes.push("targetDurationSec (expected number, got " + typeof targetDurationSec + ")");
    
    if (!conceptText) missingFields.push("conceptText");
    
    console.error("[generateDirector] Field validation", {
      receivedFields: {
        packageId: !!packageId,
        version: version !== undefined && version !== null,
        subject: !!subject,
        grade: grade !== undefined && grade !== null,
        lessonTitle: !!lessonTitle,
        conceptTitle: !!conceptTitle,
        language: !!language,
        targetDurationSec: targetDurationSec !== undefined && targetDurationSec !== null,
        conceptText: !!conceptText,
      },
      fieldTypes: {
        packageId: typeof packageId,
        version: typeof version,
        subject: typeof subject,
        grade: typeof grade,
        lessonTitle: typeof lessonTitle,
        conceptTitle: typeof conceptTitle,
        language: typeof language,
        targetDurationSec: typeof targetDurationSec,
        conceptText: typeof conceptText,
      },
      missingFields,
      invalidTypes,
      actualValues: {
        packageId,
        version,
        subject,
        grade,
        lessonTitle,
        conceptTitle,
        language,
        targetDurationSec,
        conceptText: conceptText ? `${conceptText.substring(0, 50)}...` : undefined,
      },
    });

    if (missingFields.length > 0) {
      throw new HttpsError("invalid-argument", `Missing required fields: ${missingFields.join(", ")}`);
    }
    
    if (invalidTypes.length > 0) {
      throw new HttpsError("invalid-argument", `Invalid field types: ${invalidTypes.join(", ")}`);
    }

    // Verify version exists and is in correct status (allow regeneration from NEEDS_REVIEW)
    console.error("[generateDirector] Checking version status", { packageId, version });
    let versionData;
    try {
      const result = await getVersionDoc(packageId, version);
      versionData = result.data;
      console.error("[generateDirector] Version doc retrieved", {
        packageId,
        version,
        status: versionData?.status,
        hasData: !!versionData,
      });
    } catch (versionError) {
      const versionErrMsg = versionError instanceof Error ? versionError.message : String(versionError);
      console.error("[generateDirector] Failed to get version doc", {
        packageId,
        version,
        error: versionErrMsg,
      });
      throw new HttpsError("failed-precondition", `Version ${packageId}/v${version} not found: ${versionErrMsg}`);
    }
    
    const status = versionData?.status as string;
    console.error("[generateDirector] Version status check", {
      packageId,
      version,
      status,
      allowedStatuses: [VersionStatus.DRAFT, VersionStatus.NEEDS_REVIEW],
      isValid: status === VersionStatus.DRAFT || status === VersionStatus.NEEDS_REVIEW,
    });
    
    if (status !== VersionStatus.DRAFT && status !== VersionStatus.NEEDS_REVIEW) {
      throw new HttpsError("failed-precondition", `Version status is "${status}", but only DRAFT or NEEDS_REVIEW versions can generate director`);
    }

    // Check Gemini availability
    const geminiApiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
    const geminiAvailable = isGeminiAvailable();
    console.error("[generateDirector] Gemini availability check", {
      hasGeminiApiKey: !!geminiApiKey,
      geminiApiKeyLength: geminiApiKey?.length || 0,
      geminiAvailable,
      envVars: {
        GEMINI_API_KEY: !!process.env.GEMINI_API_KEY,
        GOOGLE_API_KEY: !!process.env.GOOGLE_API_KEY,
      },
    });
    
    if (!geminiAvailable) {
      let reason: string;
      let fixInstructions: string;
      
      if (!geminiApiKey) {
        reason = "GEMINI_API_KEY or GOOGLE_API_KEY environment variable not set";
        fixInstructions = "\n\nTo fix this:\n" +
          "1. Go to: https://console.firebase.google.com/project/explainmedirector/functions/config\n" +
          "2. Navigate to 'Environment Variables' section\n" +
          "3. Add GEMINI_API_KEY with your Gemini API key value\n" +
          "4. Redeploy functions: cd apps/functions && npm run deploy\n" +
          "\nOr set it locally for emulator: Add GEMINI_API_KEY=your-key to apps/functions/.env";
      } else {
        reason = "Gemini prompts not loaded (check prompt files exist)";
        fixInstructions = "\n\nTo fix this:\n" +
          "1. Ensure prompt files exist in apps/functions/src/prompts/\n" +
          "2. Files needed: director.system.txt, director.user.txt, director.repair.txt\n" +
          "3. Rebuild functions: cd apps/functions && npm run build";
      }
      
      throw new HttpsError("failed-precondition", `Gemini API not configured: ${reason}${fixInstructions}`);
    }

    // Create job
    const jobId = generateJobId("gen");
    await createJob(packageId, version, jobId, "DIRECTOR_GENERATE", JOB_STATUS.QUEUED);
    console.error("[generateDirector] Job created:", jobId);

    // Create Cloud Task
    const queueName = process.env.CLOUD_TASKS_QUEUE_GENERATE_DIRECTOR || "generate-director-queue";
    const workerUrl = getWorkerUrl("generateDirectorWorkerHandler");
    const isEmulator = process.env.FUNCTIONS_EMULATOR === "true";
    
    console.error("[generateDirector] Creating Cloud Task", {
      queueName,
      workerUrl,
      projectId: process.env.FIREBASE_PROJECT_ID,
      location: process.env.CLOUD_TASKS_LOCATION,
      isEmulator,
      jobId,
      packageId,
      version,
    });
    // #region agent log
    fetch('http://127.0.0.1:7243/ingest/76338fb3-294a-4389-908a-b033d8c9f6df',{method:'POST',headers:{'Content-Type':'application/json','X-Debug-Session-Id':'e5f555'},body:JSON.stringify({sessionId:'e5f555',location:'generate-director.ts:197',message:'About to create Cloud Task',data:{queueName,workerUrl,projectId:process.env.FIREBASE_PROJECT_ID,location:process.env.CLOUD_TASKS_LOCATION,jobId,packageId,version,isEmulator},timestamp:Date.now(),hypothesisId:'B'})}).catch(()=>{});
    // #endregion
  
    try {
      const taskPayload = {
        packageId,
        version,
        jobId,
        subject,
        grade,
        lessonTitle,
        conceptTitle,
        language,
        targetDurationSec,
        conceptText,
      };
      
      console.error("[generateDirector] Calling createCloudTask with payload", {
        jobId,
        packageId,
        version,
        payloadKeys: Object.keys(taskPayload),
        workerUrl,
        isEmulator,
      });

      const taskId = await createCloudTask(queueName, taskPayload, workerUrl);
      console.error("[generateDirector] Cloud Task created successfully", {
        taskId,
        queueName,
        jobId,
        packageId,
        version,
        workerUrl,
        isEmulator,
      });
      // #region agent log
      fetch('http://127.0.0.1:7243/ingest/76338fb3-294a-4389-908a-b033d8c9f6df',{method:'POST',headers:{'Content-Type':'application/json','X-Debug-Session-Id':'0b4405'},body:JSON.stringify({sessionId:'0b4405',location:'generate-director.ts:221',message:'Cloud Task created successfully in generateDirector',data:{taskId,queueName,jobId,packageId,version,isEmulator},timestamp:Date.now(),hypothesisId:'C',runId:'test-queue-setup'})}).catch(()=>{});
      // #endregion
    } catch (taskError) {
      const taskErrMsg = taskError instanceof Error ? taskError.message : String(taskError);
      const taskErrStack = taskError instanceof Error ? taskError.stack : undefined;
      console.error("[generateDirector] Cloud Task creation failed", {
        error: taskErrMsg,
        stack: taskErrStack,
        queueName,
        workerUrl,
        projectId: process.env.FIREBASE_PROJECT_ID,
        location: process.env.CLOUD_TASKS_LOCATION,
        isEmulator,
        jobId,
        packageId,
        version,
        envVars: {
          FUNCTIONS_EMULATOR: process.env.FUNCTIONS_EMULATOR,
          CLOUD_TASKS_LOCATION: process.env.CLOUD_TASKS_LOCATION,
          FIREBASE_PROJECT_ID: process.env.FIREBASE_PROJECT_ID,
        },
      });
      // #region agent log
      const errorCode = (taskError as any)?.code;
      fetch('http://127.0.0.1:7243/ingest/76338fb3-294a-4389-908a-b033d8c9f6df',{method:'POST',headers:{'Content-Type':'application/json','X-Debug-Session-Id':'0b4405'},body:JSON.stringify({sessionId:'0b4405',location:'generate-director.ts:236',message:'Cloud Task creation error caught',data:{error:taskErrMsg,errorCode,queueName,projectId:process.env.FIREBASE_PROJECT_ID,location:process.env.CLOUD_TASKS_LOCATION,envVars:{CLOUD_TASKS_LOCATION:process.env.CLOUD_TASKS_LOCATION,CLOUD_TASKS_QUEUE_GENERATE_DIRECTOR:process.env.CLOUD_TASKS_QUEUE_GENERATE_DIRECTOR}},timestamp:Date.now(),hypothesisId:'C',runId:'test-queue-setup'})}).catch(()=>{});
      // #endregion
      // Update job status to failed
      try {
        await updateJobStatus(packageId, version, jobId, JOB_STATUS.FAILED, {
          error: taskErrMsg,
        });
      } catch (jobErr) {
        console.error("[generateDirector] Failed to update job status:", jobErr);
      }
      // Provide more helpful error message
      if (isEmulator) {
        // Emulator-specific error messages
        if (taskErrMsg.includes("ECONNREFUSED") || taskErrMsg.includes("connect")) {
          throw new HttpsError("failed-precondition",
            `Failed to connect to worker in emulator mode.\n\n` +
            `The worker URL "${workerUrl}" is not accessible.\n\n` +
            `To fix this:\n` +
            `1. Ensure Firebase Functions emulator is running: cd apps/functions && npm run serve\n` +
            `2. Verify the emulator is listening on port 5001\n` +
            `3. Check that the worker function "generateDirectorWorkerHandler" is exported in apps/functions/src/index.ts\n` +
            `4. Verify FUNCTIONS_EMULATOR=true is set in your environment\n\n` +
            `Worker URL attempted: ${workerUrl}`
          );
        }
        if (taskErrMsg.includes("timeout")) {
          throw new HttpsError("deadline-exceeded",
            `Timeout calling worker in emulator mode.\n\n` +
            `The worker at "${workerUrl}" did not respond within 5 seconds.\n\n` +
            `This may indicate:\n` +
            `1. The worker function is not responding\n` +
            `2. The emulator is overloaded\n` +
            `3. Network connectivity issues\n\n` +
            `Worker URL: ${workerUrl}`
          );
        }
      }
      
      if (taskErrMsg.includes("not found") || taskErrMsg.includes("does not exist")) {
        const projectId = process.env.FIREBASE_PROJECT_ID || 'explainmedirector';
        const location = process.env.CLOUD_TASKS_LOCATION || 'us-east4';
        const consoleLink = `https://console.cloud.google.com/cloudtasks/queue/add?project=${projectId}&location=${location}`;
        throw new HttpsError("failed-precondition", 
          `Cloud Tasks queue "${queueName}" does not exist in region "${location}".\n\n` +
          `To fix this:\n` +
          `1. Open Cloud Console: ${consoleLink}\n` +
          `2. Create a new queue with name: "${queueName}"\n` +
          `3. Ensure the queue is created in region: ${location}\n` +
          `4. Grant the Functions service account (${projectId}@appspot.gserviceaccount.com) the "Cloud Tasks Enqueuer" role\n` +
          `5. Verify the queue exists: gcloud tasks queues describe ${queueName} --location=${location} --project=${projectId}\n\n` +
          `See apps/functions/SETUP_CLOUD_TASKS.md for detailed instructions.`
        );
      }
      if (taskErrMsg.includes("permission") || taskErrMsg.includes("IAM")) {
        throw new HttpsError("permission-denied", `Cloud Tasks permission error: ${taskErrMsg}. Ensure the Functions service account has Cloud Tasks Enqueuer role.`);
      }
      throw new HttpsError("internal", `Failed to create Cloud Task: ${taskErrMsg}`);
    }

    return { ok: true, jobId };
  } catch (error) {
    if (error instanceof HttpsError) {
      throw error;
    }
    const message = error instanceof Error ? error.message : String(error);
    console.error("[generateDirector] internal error:", error);
    throw new HttpsError("internal", `Generate director failed: ${message}`);
  }
}
