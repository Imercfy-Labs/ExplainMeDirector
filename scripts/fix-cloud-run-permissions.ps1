# PowerShell script to grant Cloud Run Invoker permissions to Functions service account
# This fixes the authentication errors when Cloud Tasks invokes worker functions

$PROJECT_ID = "explainmedirector"
$REGION = "us-east4"
$SERVICE_ACCOUNT = "explainmedirector@appspot.gserviceaccount.com"

$WORKER_FUNCTIONS = @(
  "generatedirectorworkerhandler",
  "generateimageworkerhandler",
  "generatettsworkerhandler",
  "regeneratesegmentworkerhandler",
  "renderworkerhandler"
)

Write-Host "Granting Cloud Run Invoker permissions to $SERVICE_ACCOUNT" -ForegroundColor Cyan
Write-Host "Project: $PROJECT_ID"
Write-Host "Region: $REGION"
Write-Host ""

foreach ($FUNCTION in $WORKER_FUNCTIONS) {
    Write-Host "Processing: $FUNCTION" -ForegroundColor Yellow
    
    gcloud run services add-iam-policy-binding $FUNCTION `
        --region=$REGION `
        --member="serviceAccount:$SERVICE_ACCOUNT" `
        --role="roles/run.invoker" `
        --project=$PROJECT_ID
    
    if ($LASTEXITCODE -eq 0) {
        Write-Host "✅ Successfully granted permissions for $FUNCTION" -ForegroundColor Green
    } else {
        Write-Host "❌ Failed to grant permissions for $FUNCTION" -ForegroundColor Red
    }
    Write-Host ""
}

Write-Host "Done! Verify permissions with:" -ForegroundColor Cyan
Write-Host "gcloud run services get-iam-policy generateDirectorWorkerHandler --region=$REGION --project=$PROJECT_ID"
