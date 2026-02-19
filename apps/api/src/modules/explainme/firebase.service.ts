import { Injectable, OnModuleInit } from '@nestjs/common';
import * as admin from 'firebase-admin';

const PACKAGES_COLLECTION = 'explainme_packages';

@Injectable()
export class FirebaseService implements OnModuleInit {
  private firestore: admin.firestore.Firestore;

  onModuleInit() {
    if (admin.apps.length === 0) {
      if (process.env.GOOGLE_APPLICATION_CREDENTIALS) {
        admin.initializeApp({ credential: admin.credential.applicationDefault() });
      } else if (process.env.FIREBASE_PROJECT_ID) {
        admin.initializeApp({ projectId: process.env.FIREBASE_PROJECT_ID });
      } else {
        admin.initializeApp({ projectId: 'demo-explainme' });
          }
    }
    this.firestore = admin.firestore();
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
