import { HttpsError, CallableRequest } from "firebase-functions/v2/https";
import { verifyCallableAuth } from "../lib/auth";
import { getVersionDoc } from "../lib/firestore";
import { normalizeDirectorJson, validateDirector } from "../lib/validation";
import { VersionStatus } from "@explainme/shared";
import { FieldValue } from "firebase-admin/firestore";

interface SaveDraftRequest {
  packageId: string;
  version: number;
  directorJson: Record<string, unknown>;
}

export async function saveDraft(
  request: CallableRequest<SaveDraftRequest>,
): Promise<{ ok: boolean; status: string; validation: { ajvErrors: unknown[]; qualityIssues: unknown[] } }> {
  try {
    const auth = await verifyCallableAuth(request);
    
    // Check role: creator or admin
    if (auth.role && auth.role !== "creator" && auth.role !== "admin") {
      throw new HttpsError("permission-denied", "Only creators and admins can save drafts");
    }

    const { packageId, version, directorJson } = request.data;

    if (!packageId || !version || !directorJson) {
      throw new HttpsError("invalid-argument", "Missing required fields: packageId, version, directorJson");
    }

    const { ref, data } = await getVersionDoc(packageId, version);
    
    // Verify status allows editing
    const status = data.status as string;
    if (status !== VersionStatus.DRAFT && status !== VersionStatus.NEEDS_REVIEW) {
      throw new HttpsError("failed-precondition", "Cannot edit APPROVED or PUBLISHED version");
    }

    // Normalize and validate
    const normalized = normalizeDirectorJson(directorJson);
    const validation = validateDirector(normalized);

    const now = new Date();
    await ref.update({
      directorJson: normalized,
      validation: { ajvErrors: validation.ajvErrors, qualityIssues: validation.qualityIssues },
      status: VersionStatus.NEEDS_REVIEW,
      updatedAt: now,
      auditLog: FieldValue.arrayUnion({
        at: now,
        by: auth.uid || "api",
        action: "save-draft",
        details: {},
      }),
    });

    return {
      ok: true,
      status: VersionStatus.NEEDS_REVIEW,
      validation: { ajvErrors: validation.ajvErrors, qualityIssues: validation.qualityIssues },
    };
  } catch (error) {
    if (error instanceof HttpsError) {
      throw error;
    }
    const message = error instanceof Error ? error.message : String(error);
    console.error("[saveDraft] internal error:", error);
    throw new HttpsError("internal", `Save draft failed: ${message}`);
  }
}
