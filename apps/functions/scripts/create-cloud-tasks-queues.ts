#!/usr/bin/env npx ts-node

/**
 * Script to create all required Cloud Tasks queues in the us-east4 region
 * 
 * Usage:
 *   npx ts-node scripts/create-cloud-tasks-queues.ts
 * 
 * Prerequisites:
 *   - gcloud CLI installed and authenticated
 *   - Project set: gcloud config set project explainmedirector
 *   - Permissions: roles/cloudtasks.admin
 */

import { execSync } from 'child_process';

const PROJECT_ID = process.env.FIREBASE_PROJECT_ID || 'explainmedirector';
const LOCATION = process.env.CLOUD_TASKS_LOCATION || 'us-east4';

const QUEUES = [
  'generate-director-queue',
  'generate-tts-queue',
  'generate-image-queue',
  'regenerate-segment-queue',
  'render-queue',
];

function runCommand(command: string): { success: boolean; output: string; error?: string } {
  try {
    const output = execSync(command, { encoding: 'utf-8', stdio: 'pipe' });
    return { success: true, output: output.trim() };
  } catch (error: any) {
    return { 
      success: false, 
      output: error.stdout?.toString() || '', 
      error: error.stderr?.toString() || error.message 
    };
  }
}

function checkQueueExists(queueName: string): boolean {
  const command = `gcloud tasks queues describe ${queueName} --location=${LOCATION} --project=${PROJECT_ID} 2>&1`;
  const result = runCommand(command);
  return result.success;
}

function createQueue(queueName: string): boolean {
  console.log(`Creating queue: ${queueName}...`);
  const command = `gcloud tasks queues create ${queueName} --location=${LOCATION} --project=${PROJECT_ID}`;
  const result = runCommand(command);
  
  if (result.success) {
    console.log(`✅ Created queue: ${queueName}`);
    return true;
  } else {
    if (result.error?.includes('already exists')) {
      console.log(`⚠️  Queue ${queueName} already exists`);
      return true;
    }
    console.error(`❌ Failed to create queue ${queueName}:`, result.error);
    return false;
  }
}

function grantPermissions(): boolean {
  const SERVICE_ACCOUNT = `${PROJECT_ID}@appspot.gserviceaccount.com`;
  console.log(`\nGranting Cloud Tasks Enqueuer role to ${SERVICE_ACCOUNT}...`);
  
  const command = `gcloud projects add-iam-policy-binding ${PROJECT_ID} --member="serviceAccount:${SERVICE_ACCOUNT}" --role="roles/cloudtasks.enqueuer"`;
  const result = runCommand(command);
  
  if (result.success) {
    console.log(`✅ Granted permissions to ${SERVICE_ACCOUNT}`);
    return true;
  } else {
    if (result.error?.includes('already exists') || result.error?.includes('duplicate')) {
      console.log(`⚠️  Permissions already granted`);
      return true;
    }
    console.error(`❌ Failed to grant permissions:`, result.error);
    return false;
  }
}

function main() {
  console.log(`Creating Cloud Tasks queues in ${LOCATION} for project ${PROJECT_ID}\n`);
  
  let created = 0;
  let skipped = 0;
  let failed = 0;
  
  for (const queueName of QUEUES) {
    if (checkQueueExists(queueName)) {
      console.log(`⏭️  Queue ${queueName} already exists, skipping...`);
      skipped++;
    } else {
      if (createQueue(queueName)) {
        created++;
      } else {
        failed++;
      }
    }
  }
  
  console.log(`\n📊 Summary:`);
  console.log(`   Created: ${created}`);
  console.log(`   Skipped: ${skipped}`);
  console.log(`   Failed: ${failed}`);
  
  if (failed === 0) {
    grantPermissions();
    console.log(`\n✅ Setup complete!`);
    console.log(`\nVerify queues:`);
    console.log(`   gcloud tasks queues list --location=${LOCATION} --project=${PROJECT_ID}`);
  } else {
    console.log(`\n❌ Some queues failed to create. Please check the errors above.`);
    process.exit(1);
  }
}

main();
