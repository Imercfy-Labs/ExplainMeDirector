import { Injectable, OnModuleInit } from '@nestjs/common';
import * as admin from 'firebase-admin';

const PACKAGES_COLLECTION = 'explainme_packages';

@Injectable()
export class FirebaseService implements OnModuleInit {
  private firestore: admin.firestore.Firestore;

  onModuleInit() {
    try {
      if (admin.apps.length === 0) {
        if (process.env.GOOGLE_APPLICATION_CREDENTIALS) {
          admin.initializeApp({ credential: admin.credential.applicationDefault() });
          console.log('[FirebaseService] Initialized with credentials from GOOGLE_APPLICATION_CREDENTIALS');
        } else if (process.env.FIREBASE_PROJECT_ID) {
          admin.initializeApp({ projectId: process.env.FIREBASE_PROJECT_ID });
          console.log(`[FirebaseService] Initialized with project ID: ${process.env.FIREBASE_PROJECT_ID}`);
        } else {
          admin.initializeApp({ projectId: 'demo-explainme' });
          console.log('[FirebaseService] Initialized with default project ID: demo-explainme');
        }
      }
      this.firestore = admin.firestore();
      
      // Configure Firestore emulator if specified
      if (process.env.FIRESTORE_EMULATOR_HOST) {
        this.firestore.settings({
          host: process.env.FIRESTORE_EMULATOR_HOST,
          ssl: false,
        });
        console.log(`[FirebaseService] Using Firestore emulator at ${process.env.FIRESTORE_EMULATOR_HOST}`);
      }
      
      console.log('[FirebaseService] Firebase initialized successfully');
    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : String(error);
      console.error('[FirebaseService] Failed to initialize Firebase:', errorMsg);
      throw error;
    }
  }

  getFirestore(): admin.firestore.Firestore {
    return this.firestore;
  }

  packagesCol(): admin.firestore.CollectionReference {
    return this.firestore.collection(PACKAGES_COLLECTION);
  }

  packageRef(packageId: string): admin.firestore.DocumentReference {
    return this.firestore.collection(PACKAGES_COLLECTION).doc(packageId);
  }

  versionsCol(packageId: string): admin.firestore.CollectionReference {
    return this.packageRef(packageId).collection('versions');
  }

  versionRef(packageId: string, version: number): admin.firestore.DocumentReference {
    return this.versionsCol(packageId).doc(String(version));
  }

  jobsCol(packageId: string, version: number): admin.firestore.CollectionReference {
    return this.versionRef(packageId, version).collection('jobs');
  }

  jobRef(packageId: string, version: number, jobId: string): admin.firestore.DocumentReference {
    return this.jobsCol(packageId, version).doc(jobId);
  }
}
