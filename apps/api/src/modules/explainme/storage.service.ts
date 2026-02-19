import { Injectable } from '@nestjs/common';
import * as admin from 'firebase-admin';

const STORAGE_PREFIX = 'explainme';

type StorageBucket = ReturnType<admin.storage.Storage['bucket']>;

@Injectable()
export class StorageService {
  private bucket: StorageBucket | null = null;

  constructor() {
    try {
      const app = admin.app();
      let bucketName = process.env.STORAGE_BUCKET ?? process.env.FIREBASE_STORAGE_BUCKET ?? process.env.GCLOUD_PROJECT;
      // Firebase default bucket is {projectId}.appspot.com; if only project ID was set (no dot), use that
      if (bucketName && !bucketName.includes('.')) {
        bucketName = `${bucketName}.appspot.com`;
      }

      // Warn if emulator is set when using production storage
      const emulatorHost = process.env.FIREBASE_STORAGE_EMULATOR_HOST;
      if (emulatorHost) {
        console.warn(`[StorageService] WARNING: FIREBASE_STORAGE_EMULATOR_HOST is set to "${emulatorHost}". Storage will use emulator instead of production GCS.`);
      } else {
        console.log(`[StorageService] Using production GCP Storage`);
      }
      
      if (bucketName) {
        this.bucket = app.storage().bucket(bucketName);
        console.log(`[StorageService] Initialized with bucket: ${bucketName}`);
      } else {
        console.error(`[StorageService] ERROR: No bucket name configured. Set STORAGE_BUCKET, FIREBASE_STORAGE_BUCKET, or GCLOUD_PROJECT.`);
      }
    } catch (error) {
      console.error(`[StorageService] Failed to initialize:`, error);
      this.bucket = null;
    }
  }

  isAvailable(): boolean {
    return this.bucket !== null;
  }

  path(packageId: string, version: number, ...segments: string[]): string {
    return [STORAGE_PREFIX, packageId, `v${version}`, ...segments].join('/');
  }

  previewPath(packageId: string, version: number, file: string): string {
    return this.path(packageId, version, 'preview', file);
  }

  async uploadBuffer(storagePath: string, buffer: Buffer, contentType?: string): Promise<void> {
    if (!this.bucket) throw new Error('Firebase Storage bucket not configured');
    const file = this.bucket.file(storagePath);
    await file.save(buffer, {
      contentType: contentType ?? 'application/octet-stream',
      metadata: { cacheControl: 'public, max-age=3600' },
    });
  }

  async getSignedUrl(storagePath: string, expiresInSeconds: number = 3600): Promise<string> {
    if (!this.bucket) throw new Error('Firebase Storage bucket not configured');
    const [url] = await this.bucket.file(storagePath).getSignedUrl({
      action: 'read',
      expires: Date.now() + expiresInSeconds * 1000,
    });
    return url;
  }

  async getPublicUrl(storagePath: string): Promise<string> {
    if (!this.bucket) throw new Error('Firebase Storage bucket not configured');

    const emulatorHost = process.env.FIREBASE_STORAGE_EMULATOR_HOST;
    if (emulatorHost) {
      const encodedPath = encodeURIComponent(storagePath);
      return `http://${emulatorHost}/v0/b/${this.bucket.name}/o/${encodedPath}?alt=media`;
    }

    // Production GCS: make file public and return public URL
    const file = this.bucket.file(storagePath);
    try {
      await file.makePublic();
      const publicUrl = `https://storage.googleapis.com/${this.bucket.name}/${storagePath}`;
      console.log(`[StorageService] Generated public URL for ${storagePath}: ${publicUrl}`);
      return publicUrl;
    } catch (error) {
      console.error(`[StorageService] Failed to make file public: ${storagePath}`, error);
      throw new Error(`Failed to make file public: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
}
