#!/bin/bash
# Bash deployment script for Cloud Run renderer service
# Usage: ./deploy.sh --project-id "your-project-id" --region "us-east4"

set -e

PROJECT_ID=""
REGION="us-east4"
SERVICE_NAME="explainme-renderer"
STORAGE_BUCKET="explainmedirector.firebasestorage.app"

# Parse command line arguments
while [[ $# -gt 0 ]]; do
    case $1 in
        --project-id)
            PROJECT_ID="$2"
            shift 2
            ;;
        --region)
            REGION="$2"
            shift 2
            ;;
        --service-name)
            SERVICE_NAME="$2"
            shift 2
            ;;
        --storage-bucket)
            STORAGE_BUCKET="$2"
            shift 2
            ;;
        *)
            echo "Unknown option: $1"
            echo "Usage: $0 --project-id PROJECT_ID [--region REGION] [--service-name NAME] [--storage-bucket BUCKET]"
            exit 1
            ;;
    esac
done

if [ -z "$PROJECT_ID" ]; then
    echo "Error: --project-id is required"
    echo "Usage: $0 --project-id PROJECT_ID [--region REGION] [--service-name NAME] [--storage-bucket BUCKET]"
    exit 1
fi

echo "Deploying Cloud Run renderer service..."
echo "Project: $PROJECT_ID"
echo "Region: $REGION"
echo "Service: $SERVICE_NAME"

# Set the project
gcloud config set project "$PROJECT_ID"

# Build and deploy to Cloud Run
echo ""
echo "Building and deploying to Cloud Run..."

# Copy shared package into renderer directory for Docker build
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"
SHARED_SRC="$REPO_ROOT/packages/shared"
SHARED_DEST="$SCRIPT_DIR/packages/shared"

echo "Copying shared package for build..."
rm -rf "$SHARED_DEST"
mkdir -p "$(dirname "$SHARED_DEST")"
cp -r "$SHARED_SRC" "$SHARED_DEST"

# Cleanup function
cleanup() {
    rm -rf "$SHARED_DEST"
}
trap cleanup EXIT

gcloud run deploy "$SERVICE_NAME" \
    --source . \
    --region "$REGION" \
    --allow-unauthenticated \
    --set-env-vars FIREBASE_STORAGE_BUCKET="$STORAGE_BUCKET" \
    --memory 2Gi \
    --cpu 2 \
    --timeout 3600 \
    --max-instances 10 \
    --quiet

if [ $? -eq 0 ]; then
    echo ""
    echo "✓ Deployment successful!"
    
    # Get the service URL
    SERVICE_URL=$(gcloud run services describe "$SERVICE_NAME" --region "$REGION" --format "value(status.url)")
    echo ""
    echo "Service URL: $SERVICE_URL"
    echo ""
    echo "Next steps:"
    echo "1. Set RENDERER_SERVICE_URL=$SERVICE_URL in apps/functions/.env"
    echo "2. Redeploy Firebase Functions to pick up the new environment variable"
else
    echo ""
    echo "✗ Deployment failed!"
    exit 1
fi
