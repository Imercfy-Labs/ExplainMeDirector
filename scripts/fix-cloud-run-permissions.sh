#!/bin/bash

# Script to grant Cloud Run Invoker permissions to Functions service account
# This fixes the authentication errors when Cloud Tasks invokes worker functions

PROJECT_ID="explainmedirector"
REGION="us-east4"
SERVICE_ACCOUNT="explainmedirector@appspot.gserviceaccount.com"

WORKER_FUNCTIONS=(
  "generatedirectorworkerhandler"
  "generateimageworkerhandler"
  "generatettsworkerhandler"
  "regeneratesegmentworkerhandler"
  "renderworkerhandler"
)

echo "Granting Cloud Run Invoker permissions to $SERVICE_ACCOUNT"
echo "Project: $PROJECT_ID"
echo "Region: $REGION"
echo ""

for FUNCTION in "${WORKER_FUNCTIONS[@]}"; do
  echo "Processing: $FUNCTION"
  gcloud run services add-iam-policy-binding "$FUNCTION" \
    --region="$REGION" \
    --member="serviceAccount:$SERVICE_ACCOUNT" \
    --role="roles/run.invoker" \
    --project="$PROJECT_ID"
  
  if [ $? -eq 0 ]; then
    echo "✅ Successfully granted permissions for $FUNCTION"
  else
    echo "❌ Failed to grant permissions for $FUNCTION"
  fi
  echo ""
done

echo "Done! Verify permissions with:"
echo "gcloud run services get-iam-policy generateDirectorWorkerHandler --region=$REGION --project=$PROJECT_ID"
