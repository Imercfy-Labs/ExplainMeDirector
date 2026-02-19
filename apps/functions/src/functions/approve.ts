import { HttpsError, CallableRequest } from "firebase-functions/v2/https";
import { verifyCallableAuth, verifyCreatorOrAdmin } from "../lib/auth";
import { getVersionDoc } from "../lib/firestore";
import { VersionStatus } from "@explainme/shared";
import { FieldValue } from "firebase-admin/firestore";

interface ApproveRequest {
  packageId: string;
  version: number;
  approvedBy: string;
}

export async function approve(
  request: CallableRequest<ApproveRequest>,
): Promise<{ ok: boolean; status: string }> {
  try {
    const auth = await verifyCallableAuth(request);
    verifyCreatorOrAdmin(auth);

    const { packageId, version, approvedBy } = request.data;

    if (!packageId || !version || !approvedBy) {
      throw new HttpsError("invalid-argument", "Missing required fields: packageId, version, approvedBy");
    }

    const { ref, data } = await getVersionDoc(packageId, version);
    
    // Verify status is NEEDS_REVIEW
    const status = data.status as string;
    if (status !== VersionStatus.NEEDS_REVIEW) {
      throw new HttpsError("failed-precondition", "Only NEEDS_REVIEW versions can be approved");
    }

    // Check for Ajv errors
    const validation = (data.validation as { ajvErrors: unknown[] }) ?? {};
    if (Array.isArray(validation.ajvErrors) && validation.ajvErrors.length > 0) {
      throw new HttpsError("failed-precondition", "Cannot approve: fix Ajv errors first");
    }

    const now = new Date();
    await ref.update({
      status: VersionStatus.APPROVED,
      approvedBy,
      approvedAt: now,
      updatedAt: now,
      auditLog: FieldValue.arrayUnion({
        at: now,
        by: approvedBy,
        action: "approve",
        details: {},
      }),
    });

    return { ok: true, status: VersionStatus.APPROVED };
  } catch (error) {
    if (error instanceof HttpsError) {
      throw error;
    }
    const message = error instanceof Error ? error.message : String(error);
    console.error("[approve] internal error:", error);
    throw new HttpsError("internal", `Approve failed: ${message}`);
  }
}
