# PowerShell deployment script for Cloud Run renderer service
# Usage: .\deploy.ps1 -ProjectId "your-project-id" -Region "us-east4"

param(
    [Parameter(Mandatory=$true)]
    [string]$ProjectId,
    
    [Parameter(Mandatory=$false)]
    [string]$Region = "us-east4",
    
    [Parameter(Mandatory=$false)]
    [string]$ServiceName = "explainme-renderer",
    
    [Parameter(Mandatory=$false)]
    [string]$StorageBucket = "explainmedirector.firebasestorage.app"
)

Write-Host "Deploying Cloud Run renderer service..." -ForegroundColor Green
Write-Host "Project: $ProjectId" -ForegroundColor Cyan
Write-Host "Region: $Region" -ForegroundColor Cyan
Write-Host "Service: $ServiceName" -ForegroundColor Cyan

# Set the project
gcloud config set project $ProjectId

# Build and deploy to Cloud Run
Write-Host "`nBuilding and deploying to Cloud Run..." -ForegroundColor Yellow

# Copy shared package into renderer directory for Docker build
$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$repoRoot = Split-Path -Parent (Split-Path -Parent $scriptDir)
$sharedSrc = Join-Path $repoRoot "packages\shared"
$sharedDest = Join-Path $scriptDir "packages\shared"

Write-Host "Copying shared package for build..." -ForegroundColor Yellow
if (Test-Path $sharedDest) {
    Remove-Item $sharedDest -Recurse -Force
}
New-Item -ItemType Directory -Path (Split-Path $sharedDest -Parent) -Force | Out-Null
Copy-Item $sharedSrc $sharedDest -Recurse -Force

try {
    gcloud run deploy $ServiceName `
        --source . `
        --region $Region `
        --allow-unauthenticated `
        --set-env-vars FIREBASE_STORAGE_BUCKET=$StorageBucket `
        --memory 2Gi `
        --cpu 2 `
        --timeout 3600 `
        --max-instances 10 `
        --quiet
} finally {
    # Clean up copied shared package
    if (Test-Path $sharedDest) {
        Remove-Item $sharedDest -Recurse -Force -ErrorAction SilentlyContinue
    }
}

if ($LASTEXITCODE -eq 0) {
    Write-Host "`n[SUCCESS] Deployment successful!" -ForegroundColor Green
    
    # Get the service URL
    $serviceUrl = gcloud run services describe $ServiceName --region $Region --format "value(status.url)"
    Write-Host "`nService URL: $serviceUrl" -ForegroundColor Cyan
    Write-Host "`nNext steps:" -ForegroundColor Yellow
    Write-Host "1. Set RENDERER_SERVICE_URL=$serviceUrl in apps/functions/.env" -ForegroundColor White
    Write-Host "2. Redeploy Firebase Functions to pick up the new environment variable" -ForegroundColor White
} else {
    Write-Host "`n[ERROR] Deployment failed!" -ForegroundColor Red
    exit 1
}
