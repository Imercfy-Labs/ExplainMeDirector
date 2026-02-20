import * as admin from "firebase-admin";
import { readFileSync } from "fs";
import { join } from "path";
import type { DirectorJson } from "@explainme/shared";

let firebaseInitialized = false;

function initializeFirebase(): void {
  if (firebaseInitialized) return;

  const serviceAccountPath = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  const bucketName = process.env.FIREBASE_STORAGE_BUCKET;

  if (!serviceAccountPath || !bucketName) {
    console.log("Skipping Firebase upload (FIREBASE_SERVICE_ACCOUNT_JSON or FIREBASE_STORAGE_BUCKET not set)");
    return;
  }

  try {
    const serviceAccount = JSON.parse(readFileSync(serviceAccountPath, "utf-8"));
    admin.initializeApp({
      credential: admin.credential.cert(serviceAccount),
      storageBucket: bucketName,
    });
    firebaseInitialized = true;
    console.log("✓ Firebase initialized");
  } catch (error) {
    console.warn(`Failed to initialize Firebase: ${error instanceof Error ? error.message : String(error)}`);
  }
}

async function uploadFile(
  localPath: string,
  storagePath: string,
  contentType: string
): Promise<string> {
  if (!firebaseInitialized) {
    throw new Error("Firebase not initialized");
  }

  const bucket = admin.storage().bucket();
  const file = bucket.file(storagePath);
  
  const buffer = readFileSync(localPath);
  
  await file.save(buffer, {
    metadata: {
      contentType,
      cacheControl: "public, max-age=3600",
    },
  });

  await file.makePublic();
  const publicUrl = `https://storage.googleapis.com/${bucket.name}/${storagePath}`;
  return publicUrl;
}

async function updateFirestore(
  packageId: string,
  version: number,
  previewMp4Url: string,
  captionsVttUrl: string,
  thumbnailUrl: string
): Promise<void> {
  if (!firebaseInitialized) return;

  const db = admin.firestore();
  const versionRef = db.collection("explainme_packages").doc(packageId).collection("versions").doc(version.toString());

  await versionRef.update({
    previewMp4Url,
    captionsVttUrl,
    thumbnailUrl,
    status: "PUBLISHED",
    updatedAt: admin.firestore.FieldValue.serverTimestamp(),
  });

  console.log(`✓ Updated Firestore for ${packageId}/v${version}`);
}

export async function uploadToFirebase(
  packageId: string,
  version: number,
  finalMp4Path: string,
  captionsVttPath: string,
  thumbnailPath: string
): Promise<{
  previewMp4Url: string;
  captionsVttUrl: string;
  thumbnailUrl: string;
}> {
  initializeFirebase();

  if (!firebaseInitialized) {
    throw new Error("Firebase not initialized. Set FIREBASE_SERVICE_ACCOUNT_JSON and FIREBASE_STORAGE_BUCKET");
  }

  const basePath = `explainme/${packageId}/v${version}/preview`;

  console.log("Uploading files to Firebase Storage...");
  
  const previewMp4Url = await uploadFile(finalMp4Path, `${basePath}/preview.mp4`, "video/mp4");
  console.log(`✓ Uploaded preview.mp4: ${previewMp4Url}`);

  const captionsVttUrl = await uploadFile(captionsVttPath, `${basePath}/captions.vtt`, "text/vtt");
  console.log(`✓ Uploaded captions.vtt: ${captionsVttUrl}`);

  const thumbnailUrl = await uploadFile(thumbnailPath, `${basePath}/thumb.jpg`, "image/jpeg");
  console.log(`✓ Uploaded thumb.jpg: ${thumbnailUrl}`);

  await updateFirestore(packageId, version, previewMp4Url, captionsVttUrl, thumbnailUrl);

  return {
    previewMp4Url,
    captionsVttUrl,
    thumbnailUrl,
  };
}
