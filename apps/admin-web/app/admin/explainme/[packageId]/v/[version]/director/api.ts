const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001/api';

export interface PackageResponse {
  packageId: string;
  tenantId: string;
  subjectId: string;
  grade: number;
  lessonId: string;
  conceptId: string;
  language: string;
  createdBy: string | null;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface VersionResponse {
  packageId: string;
  version: number;
  status: string;
  directorJson: Record<string, unknown> | null;
  validation: { ajvErrors: unknown[]; qualityIssues: Array<{ message: string; segmentId?: string; severity?: string }> };
  previewMp4Url: string | null;
  captionsVttUrl: string | null;
  draftManifestUrl: string | null;
  publishedManifestUrl: string | null;
}

export async function getPackage(packageId: string): Promise<PackageResponse> {
  const res = await fetch(`${API_BASE}/explain-me/packages/${packageId}`);
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

export async function getVersion(packageId: string, version: number): Promise<VersionResponse> {
  const res = await fetch(`${API_BASE}/explain-me/packages/${packageId}/versions/${version}`);
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

export interface GenerateDirectorBody {
  subject: string;
  grade: number;
  lessonTitle: string;
  conceptTitle: string;
  language: string;
  targetDurationSec: number;
  conceptText: string;
}

export async function generateDirector(
  packageId: string,
  version: number,
  body: GenerateDirectorBody,
): Promise<{ ok: boolean; jobId: string }> {
  return callFirebaseFunction('generateDirectorCallable', {
    packageId,
    version,
    ...body,
  }) as Promise<{ ok: boolean; jobId: string }>;
}

export interface JobItem {
  jobId: string;
  type: string;
  status: string;
  progressPct: number;
  logs: Array<{ at: string; message: string }>;
  error: string | null;
  createdAt: string | null;
  updatedAt: string | null;
}

export async function getVersionJobs(
  packageId: string,
  version: number,
): Promise<JobItem[]> {
  const res = await fetch(
    `${API_BASE}/explain-me/packages/${packageId}/versions/${version}/jobs`,
  );
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

export async function exportManifest(
  packageId: string,
  version: number,
): Promise<Record<string, unknown>> {
  const res = await fetch(
    `${API_BASE}/explain-me/packages/${packageId}/versions/${version}/export`,
  );
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

export async function generateStub(packageId: string, version: number) {
  const res = await fetch(`${API_BASE}/explain-me/packages/${packageId}/versions/${version}/generate-stub`, { method: 'POST' });
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

export async function saveDraft(packageId: string, version: number, directorJson: Record<string, unknown>) {
  return callFirebaseFunction('saveDraftCallable', {
    packageId,
    version,
    directorJson,
  }) as Promise<{ ok: boolean; status: string; validation: { ajvErrors: unknown[]; qualityIssues: unknown[] } }>;
}

export async function approve(packageId: string, version: number, approvedBy: string) {
  return callFirebaseFunction('approveCallable', {
    packageId,
    version,
    approvedBy: approvedBy || 'user_1',
  }) as Promise<{ ok: boolean; status: string }>;
}

export async function render(packageId: string, version: number, profile: 'draft_low' | 'publish_high' = 'draft_low') {
  return callFirebaseFunction('renderRequestCallable', {
    packageId,
    version,
    profile,
  }) as Promise<{ ok: boolean; jobId: string }>;
}

export async function downloadExportManifest(packageId: string, version: number): Promise<void> {
  const data = await exportManifest(packageId, version);
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `explainme-${packageId}-v${version}-manifest.json`;
  a.click();
  URL.revokeObjectURL(url);
}

// Firebase Functions initialization
let firebaseApp: ReturnType<typeof import('firebase/app').initializeApp> | null = null;
let firebaseFunctions: ReturnType<typeof import('firebase/functions').getFunctions> | null = null;
let authInitialized = false;
let authFailed = false; // Track if auth initialization failed to prevent repeated attempts
let authSkipped = false; // Track if we've determined auth should be skipped entirely

// Use sessionStorage to persist auth failure state across page reloads/module reloads
// This prevents repeated auth attempts that cause noisy browser console errors
const AUTH_FAILED_KEY = 'firebase_auth_failed';
const AUTH_SKIPPED_KEY = 'firebase_auth_skipped';

function getAuthFailedFromStorage(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return sessionStorage.getItem(AUTH_FAILED_KEY) === 'true';
  } catch {
    return false;
  }
}

function setAuthFailedInStorage(value: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    if (value) {
      sessionStorage.setItem(AUTH_FAILED_KEY, 'true');
    } else {
      sessionStorage.removeItem(AUTH_FAILED_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

function getAuthSkippedFromStorage(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return sessionStorage.getItem(AUTH_SKIPPED_KEY) === 'true';
  } catch {
    return false;
  }
}

function setAuthSkippedInStorage(value: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    if (value) {
      sessionStorage.setItem(AUTH_SKIPPED_KEY, 'true');
    } else {
      sessionStorage.removeItem(AUTH_SKIPPED_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

async function getFirebaseFunctions() {
  // Check sessionStorage first to avoid repeated auth attempts
  const storedAuthFailed = getAuthFailedFromStorage();
  const storedAuthSkipped = getAuthSkippedFromStorage();
  if (storedAuthFailed) authFailed = true;
  if (storedAuthSkipped) authSkipped = true;
  
  // #region agent log
  fetch('http://127.0.0.1:7243/ingest/76338fb3-294a-4389-908a-b033d8c9f6df',{method:'POST',headers:{'Content-Type':'application/json','X-Debug-Session-Id':'994402'},body:JSON.stringify({sessionId:'994402',location:'api.ts:getFirebaseFunctions',message:'getFirebaseFunctions called',data:{hasFirebaseFunctions:!!firebaseFunctions,authInitialized,authFailed,authSkipped,storedAuthFailed,storedAuthSkipped},timestamp:Date.now(),hypothesisId:'A'})}).catch(()=>{});
  // #endregion
  
  if (!firebaseFunctions) {
    // #region agent log
    fetch('http://127.0.0.1:7243/ingest/76338fb3-294a-4389-908a-b033d8c9f6df',{method:'POST',headers:{'Content-Type':'application/json','X-Debug-Session-Id':'994402'},body:JSON.stringify({sessionId:'994402',location:'api.ts:getFirebaseFunctions',message:'Initializing firebaseFunctions',data:{},timestamp:Date.now(),hypothesisId:'A'})}).catch(()=>{});
    // #endregion
    
    const { initializeApp, getApps } = await import('firebase/app');
    const { getFunctions, connectFunctionsEmulator } = await import('firebase/functions');
    
    // Firebase config - use dummy API key for emulator, real values for production
    const isEmulator = process.env.NEXT_PUBLIC_USE_FUNCTIONS_EMULATOR === 'true';
    const firebaseConfig: Record<string, string> = {
      projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || 'explainmedirector',
    };
    
    if (isEmulator) {
      // For emulator, use dummy API key (any value works, emulator will bypass validation)
      firebaseConfig.apiKey = 'demo-api-key-for-emulator';
      firebaseConfig.authDomain = 'localhost';
    } else {
      // For production, use real config (required to fix "invalid api key" error)
      const apiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY || '';
      if (!apiKey || apiKey === 'REPLACE_WITH_YOUR_WEB_API_KEY') {
        throw new Error(
          'Missing Firebase Web API key. Add NEXT_PUBLIC_FIREBASE_API_KEY to apps/admin-web/.env.local from Firebase Console → Project Settings → Your apps → Web app. Then restart the dev server.'
        );
      }
      firebaseConfig.apiKey = apiKey;
      firebaseConfig.authDomain = process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN ||
        `${process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || 'explainmedirector'}.firebaseapp.com`;
    }

    // Check if we should skip auth BEFORE initializing Firebase app/auth
    // This prevents getAuth() calls that trigger getProjectConfig requests
    const storedAuthFailed = getAuthFailedFromStorage();
    const storedAuthSkipped = getAuthSkippedFromStorage();
    let shouldSkipAuth = authFailed || authSkipped || storedAuthFailed || storedAuthSkipped;
    
    // Check if auth is already configured by checking if we have a valid API key
    const hasApiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY && 
                      process.env.NEXT_PUBLIC_FIREBASE_API_KEY !== 'REPLACE_WITH_YOUR_WEB_API_KEY';
    
    // Skip auth entirely if we don't have an API key (prevents getAuth() from being called)
    const shouldSkipAuthDueToConfig = !isEmulator && !hasApiKey;
    shouldSkipAuth = shouldSkipAuth || shouldSkipAuthDueToConfig;
    
    // Initialize Firebase app if not already initialized
    const isNewApp = getApps().length === 0;
    if (isNewApp) {
      firebaseApp = initializeApp(firebaseConfig);
      
      // Connect Auth emulator BEFORE any auth operations (must be before getAuth() is called)
      // Only do this if we're actually going to use auth (not if it's skipped)
      if (isEmulator && !shouldSkipAuth) {
        const { getAuth, connectAuthEmulator } = await import('firebase/auth');
        const auth = getAuth(firebaseApp);
        try {
          connectAuthEmulator(auth, 'http://localhost:9099', { disableWarnings: true });
        } catch (e) {
          // Emulator already connected, ignore
        }
      }
    } else {
      firebaseApp = getApps()[0];
    }

    // Sign in anonymously (required for both emulator and production)
    // The Firebase Functions SDK requires an authenticated user to make callable calls
    // Skip auth if we've already determined it's not configured or has failed
    
    // #region agent log
    fetch('http://127.0.0.1:7243/ingest/76338fb3-294a-4389-908a-b033d8c9f6df',{method:'POST',headers:{'Content-Type':'application/json','X-Debug-Session-Id':'994402'},body:JSON.stringify({sessionId:'994402',location:'api.ts:getFirebaseFunctions',message:'Checking auth conditions',data:{authInitialized,authFailed,authSkipped,shouldSkipAuth,willAttemptAuth:!authInitialized && !shouldSkipAuth},timestamp:Date.now(),hypothesisId:'B'})}).catch(()=>{});
    // #endregion
    
    // Skip auth initialization entirely if we know it will fail
    // This prevents getAuth() from being called, which triggers getProjectConfig requests
    if (shouldSkipAuth && !authInitialized) {
      // #region agent log
      fetch('http://127.0.0.1:7243/ingest/76338fb3-294a-4389-908a-b033d8c9f6df',{method:'POST',headers:{'Content-Type':'application/json','X-Debug-Session-Id':'994402'},body:JSON.stringify({sessionId:'994402',location:'api.ts:getFirebaseFunctions',message:'Skipping auth - no API key (before getAuth)',data:{},timestamp:Date.now(),hypothesisId:'C'})}).catch(()=>{});
      // #endregion
      authSkipped = true;
      authFailed = true; // Mark as failed to prevent retries
      setAuthSkippedInStorage(true);
      setAuthFailedInStorage(true);
      console.debug('[Firebase Auth] Skipping authentication - Firebase API key not configured. Functions will work without auth.');
      authInitialized = true;
    } else if (!authInitialized && !shouldSkipAuth) {
      // Only call getAuth() if we're actually going to attempt auth
      // This prevents getProjectConfig requests when auth is known to fail
      const { getAuth, signInAnonymously } = await import('firebase/auth');
      const auth = getAuth(firebaseApp);
      
      // #region agent log
      fetch('http://127.0.0.1:7243/ingest/76338fb3-294a-4389-908a-b033d8c9f6df',{method:'POST',headers:{'Content-Type':'application/json','X-Debug-Session-Id':'994402'},body:JSON.stringify({sessionId:'994402',location:'api.ts:getFirebaseFunctions',message:'Auth pre-check',data:{isEmulator,hasApiKey,hasCurrentUser:!!auth.currentUser},timestamp:Date.now(),hypothesisId:'C'})}).catch(()=>{});
      // #endregion
      
      if (!auth.currentUser) {
        try {
          // #region agent log
          fetch('http://127.0.0.1:7243/ingest/76338fb3-294a-4389-908a-b033d8c9f6df',{method:'POST',headers:{'Content-Type':'application/json','X-Debug-Session-Id':'8955b8'},body:JSON.stringify({sessionId:'8955b8',location:'api.ts:getFirebaseFunctions',message:'Attempting anonymous sign-in',data:{},timestamp:Date.now(),hypothesisId:'C'})}).catch(()=>{});
          // #endregion
          const userCredential = await signInAnonymously(auth);
          // #region agent log
          fetch('http://127.0.0.1:7243/ingest/76338fb3-294a-4389-908a-b033d8c9f6df',{method:'POST',headers:{'Content-Type':'application/json','X-Debug-Session-Id':'8955b8'},body:JSON.stringify({sessionId:'8955b8',location:'api.ts:getFirebaseFunctions',message:'Anonymous sign-in succeeded',data:{uid:userCredential.user.uid,isAnonymous:userCredential.user.isAnonymous},timestamp:Date.now(),hypothesisId:'C'})}).catch(()=>{});
          // #endregion
          authFailed = false; // Reset failure flag on success
          authSkipped = false;
          setAuthFailedInStorage(false);
          setAuthSkippedInStorage(false);
        } catch (error) {
          // #region agent log
          const errMsg = error instanceof Error ? error.message : String(error);
          const errCode = error && typeof error === 'object' && 'code' in error ? (error as { code: string }).code : undefined;
          fetch('http://127.0.0.1:7243/ingest/76338fb3-294a-4389-908a-b033d8c9f6df',{method:'POST',headers:{'Content-Type':'application/json','X-Debug-Session-Id':'994402'},body:JSON.stringify({sessionId:'994402',location:'api.ts:getFirebaseFunctions',message:'Anonymous sign-in failed',data:{error:errMsg,code:errCode},timestamp:Date.now(),hypothesisId:'D'})}).catch(()=>{});
          // #endregion
          
          // Handle expected auth configuration errors gracefully
          if (errCode === 'auth/configuration-not-found') {
            // #region agent log
            fetch('http://127.0.0.1:7243/ingest/76338fb3-294a-4389-908a-b033d8c9f6df',{method:'POST',headers:{'Content-Type':'application/json','X-Debug-Session-Id':'994402'},body:JSON.stringify({sessionId:'994402',location:'api.ts:getFirebaseFunctions',message:'Handling configuration-not-found error',data:{authInitializedBefore:authInitialized},timestamp:Date.now(),hypothesisId:'D'})}).catch(()=>{});
            // #endregion
            // Anonymous Auth not enabled - continue without auth (functions will accept unauthenticated calls temporarily)
            // Suppress noisy console errors - this is expected and handled gracefully
            authFailed = true;
            authSkipped = true; // Skip future attempts
            setAuthFailedInStorage(true);
            setAuthSkippedInStorage(true); // Persist to prevent repeated attempts across reloads
            // Only log once, not repeatedly
            if (!authInitialized) {
              // Use a single, quiet log instead of console.warn
              console.debug('[Firebase Auth] Anonymous authentication not enabled. Continuing without auth.');
            }
          } else if (
            errMsg.includes('identitytoolkit.googleapis.com') ||
            errMsg.includes('400') ||
            errMsg.includes('Bad Request') ||
            errCode === 'auth/network-request-failed'
          ) {
            // #region agent log
            fetch('http://127.0.0.1:7243/ingest/76338fb3-294a-4389-908a-b033d8c9f6df',{method:'POST',headers:{'Content-Type':'application/json','X-Debug-Session-Id':'994402'},body:JSON.stringify({sessionId:'994402',location:'api.ts:getFirebaseFunctions',message:'Handling network/400 error',data:{authInitializedBefore:authInitialized},timestamp:Date.now(),hypothesisId:'D'})}).catch(()=>{});
            // #endregion
            // Network errors from Identity Toolkit API - suppress noisy errors
            authFailed = true;
            authSkipped = true; // Skip future attempts to prevent repeated network errors
            setAuthFailedInStorage(true);
            setAuthSkippedInStorage(true); // Persist to prevent repeated attempts across reloads
            if (!authInitialized) {
              console.debug('[Firebase Auth] Network error during authentication. Continuing without auth.');
            }
          } else {
            // Unexpected errors - still log but mark as failed to prevent retries
            authFailed = true;
            authSkipped = true; // Skip future attempts
            setAuthFailedInStorage(true);
            setAuthSkippedInStorage(true); // Persist to prevent repeated attempts across reloads
            console.warn('[Firebase Auth] Failed to sign in anonymously:', errCode || errMsg);
            // Don't throw - allow functions to work without auth
          }
        }
      } else {
        // #region agent log
        fetch('http://127.0.0.1:7243/ingest/76338fb3-294a-4389-908a-b033d8c9f6df',{method:'POST',headers:{'Content-Type':'application/json','X-Debug-Session-Id':'8955b8'},body:JSON.stringify({sessionId:'8955b8',location:'api.ts:getFirebaseFunctions',message:'User already authenticated',data:{uid:auth.currentUser.uid,isAnonymous:auth.currentUser.isAnonymous},timestamp:Date.now(),hypothesisId:'C'})}).catch(()=>{});
        // #endregion
        authFailed = false; // Reset failure flag if user is already authenticated
        authSkipped = false;
        setAuthFailedInStorage(false);
        setAuthSkippedInStorage(false);
      }
      
      // Only check auth state if we actually attempted auth (avoid getAuth() call if skipped)
      if (!shouldSkipAuth) {
        // #region agent log
        const finalAuth = getAuth(firebaseApp);
        const finalUser = finalAuth.currentUser;
        fetch('http://127.0.0.1:7243/ingest/76338fb3-294a-4389-908a-b033d8c9f6df',{method:'POST',headers:{'Content-Type':'application/json','X-Debug-Session-Id':'994402'},body:JSON.stringify({sessionId:'994402',location:'api.ts:getFirebaseFunctions',message:'Auth state before returning functions',data:{hasUser:!!finalUser,uid:finalUser?.uid,isAnonymous:finalUser?.isAnonymous,authInitialized,authFailed,authSkipped},timestamp:Date.now(),hypothesisId:'E'})}).catch(()=>{});
        // #endregion
      }
      
      authInitialized = true;
    } else if (authSkipped || authFailed) {
      // #region agent log
      fetch('http://127.0.0.1:7243/ingest/76338fb3-294a-4389-908a-b033d8c9f6df',{method:'POST',headers:{'Content-Type':'application/json','X-Debug-Session-Id':'994402'},body:JSON.stringify({sessionId:'994402',location:'api.ts:getFirebaseFunctions',message:'Auth already skipped/failed, marking initialized',data:{authSkipped,authFailed},timestamp:Date.now(),hypothesisId:'B'})}).catch(()=>{});
      // #endregion
      // If auth was skipped or failed, mark as initialized to prevent retries
      authInitialized = true;
    }

    // Get Functions instance (region must match deployed functions: us-east4)
    firebaseFunctions = getFunctions(firebaseApp, 'us-east4');

    // Connect to emulator if in development
    if (process.env.NEXT_PUBLIC_USE_FUNCTIONS_EMULATOR === 'true') {
      connectFunctionsEmulator(firebaseFunctions, 'localhost', 5001);
    }
    
    // #region agent log
    fetch('http://127.0.0.1:7243/ingest/76338fb3-294a-4389-908a-b033d8c9f6df',{method:'POST',headers:{'Content-Type':'application/json','X-Debug-Session-Id':'994402'},body:JSON.stringify({sessionId:'994402',location:'api.ts:getFirebaseFunctions',message:'firebaseFunctions initialized',data:{authInitialized,authFailed,authSkipped},timestamp:Date.now(),hypothesisId:'A'})}).catch(()=>{});
    // #endregion
  }
  return firebaseFunctions;
}

async function callFirebaseFunction(functionName: string, data: unknown): Promise<unknown> {
  try {
    console.log(`[callFirebaseFunction] Calling ${functionName} with data:`, data);
    const functions = await getFirebaseFunctions();
    
    // Only check auth state if auth wasn't skipped (avoid getAuth() call which triggers getProjectConfig)
    const authWasSkipped = getAuthFailedFromStorage() || getAuthSkippedFromStorage();
    if (!authWasSkipped && firebaseApp) {
      // #region agent log
      const { getAuth } = await import('firebase/auth');
      const auth = getAuth(firebaseApp);
      const currentUser = auth.currentUser;
      console.log(`[callFirebaseFunction] Auth state:`, { hasUser: !!currentUser, uid: currentUser?.uid, isAnonymous: currentUser?.isAnonymous });
      fetch('http://127.0.0.1:7243/ingest/76338fb3-294a-4389-908a-b033d8c9f6df',{method:'POST',headers:{'Content-Type':'application/json','X-Debug-Session-Id':'994402'},body:JSON.stringify({sessionId:'994402',location:'api.ts:callFirebaseFunction',message:'Before calling callable',data:{functionName,hasUser:!!currentUser,uid:currentUser?.uid,isAnonymous:currentUser?.isAnonymous},timestamp:Date.now(),hypothesisId:'C'})}).catch(()=>{});
      // #endregion
    }
    
    const { httpsCallable } = await import('firebase/functions');
    
    const callableFunction = httpsCallable(functions, functionName);
    // #region agent log
    fetch('http://127.0.0.1:7243/ingest/76338fb3-294a-4389-908a-b033d8c9f6df',{method:'POST',headers:{'Content-Type':'application/json','X-Debug-Session-Id':'8955b8'},body:JSON.stringify({sessionId:'8955b8',location:'api.ts:callFirebaseFunction',message:'Calling callable function',data:{functionName},timestamp:Date.now(),hypothesisId:'C'})}).catch(()=>{});
    // #endregion
    console.log(`[callFirebaseFunction] Invoking ${functionName}...`);
    const result = await callableFunction(data);
    console.log(`[callFirebaseFunction] ${functionName} succeeded:`, result);
    
    // #region agent log
    fetch('http://127.0.0.1:7243/ingest/76338fb3-294a-4389-908a-b033d8c9f6df',{method:'POST',headers:{'Content-Type':'application/json','X-Debug-Session-Id':'8955b8'},body:JSON.stringify({sessionId:'8955b8',location:'api.ts:callFirebaseFunction',message:'Callable function succeeded',data:{functionName,hasResult:!!result},timestamp:Date.now(),hypothesisId:'C'})}).catch(()=>{});
    // #endregion
    return result.data;
  } catch (error: unknown) {
    // #region agent log
    const errMsg = error instanceof Error ? error.message : String(error);
    const errCode = error && typeof error === 'object' && 'code' in error ? (error as { code: string }).code : undefined;
    const errDetails = error && typeof error === 'object' ? Object.keys(error).reduce((acc, key) => ({ ...acc, [key]: (error as Record<string, unknown>)[key] }), {} as Record<string, unknown>) : {};
    console.error(`[callFirebaseFunction] ${functionName} error:`, { error: errMsg, code: errCode, details: errDetails, fullError: error });
    fetch('http://127.0.0.1:7243/ingest/76338fb3-294a-4389-908a-b033d8c9f6df',{method:'POST',headers:{'Content-Type':'application/json','X-Debug-Session-Id':'8955b8'},body:JSON.stringify({sessionId:'8955b8',location:'api.ts:callFirebaseFunction',message:'Callable function error',data:{functionName,error:errMsg,code:errCode,details:errDetails},timestamp:Date.now(),hypothesisId:'C'})}).catch(()=>{});
    // #endregion
    
    // Convert Firebase errors to user-friendly messages
    if (error && typeof error === 'object' && 'code' in error && 'message' in error) {
      const firebaseError = error as { code: string; message: string };
      const userFriendlyMessage = getUserFriendlyErrorMessage(firebaseError.code, firebaseError.message);
      throw new Error(userFriendlyMessage);
    }
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`Failed to call ${functionName}: ${getUserFriendlyErrorMessage(undefined, message)}`);
  }
}

/**
 * Converts Firebase error codes and messages to user-friendly error messages
 */
function getUserFriendlyErrorMessage(code?: string, message?: string): string {
  // Handle specific Firebase error codes
  if (code === 'functions/not-found') {
    return 'The requested function was not found. Please check your Firebase configuration.';
  }
  if (code === 'functions/permission-denied') {
    return 'Permission denied. Please check your authentication settings.';
  }
  if (code === 'functions/unauthenticated') {
    return 'Authentication required. Please sign in and try again.';
  }
  if (code === 'functions/deadline-exceeded') {
    return 'The request took too long to complete. Please try again.';
  }
  if (code === 'functions/resource-exhausted') {
    return 'Service temporarily unavailable. Please try again later.';
  }
  if (code === 'functions/failed-precondition') {
    return 'Invalid request. Please check your input and try again.';
  }
  if (code === 'functions/aborted') {
    return 'Request was cancelled. Please try again.';
  }
  if (code === 'functions/out-of-range') {
    return 'Invalid input provided. Please check your values and try again.';
  }
  if (code === 'functions/unimplemented') {
    return 'This feature is not yet available.';
  }
  if (code === 'functions/internal') {
    return 'An internal error occurred. Please try again later.';
  }
  if (code === 'functions/unavailable') {
    return 'Service is temporarily unavailable. Please try again later.';
  }
  if (code === 'functions/data-loss') {
    return 'Data error occurred. Please try again.';
  }
  
  // Handle network/auth errors
  if (message?.includes('network') || message?.includes('fetch')) {
    return 'Network error. Please check your connection and try again.';
  }
  if (message?.includes('auth') || message?.includes('authentication')) {
    return 'Authentication error. Please refresh the page and try again.';
  }
  
  // Return original message if no specific mapping, but clean it up
  if (message) {
    // Remove technical prefixes like "Firebase Functions error (code):"
    const cleaned = message.replace(/^Firebase Functions error \([^)]+\):\s*/i, '');
    return cleaned || 'An unexpected error occurred. Please try again.';
  }
  
  return 'An unexpected error occurred. Please try again.';
}

export interface RegenerateSegmentRequest {
  packageId: string;
  version: number;
  segmentId: string;
  instruction: string;
}

export async function regenerateSegment(
  packageId: string,
  version: number,
  segmentId: string,
  instruction: string,
): Promise<{ ok: boolean; jobId: string }> {
  return callFirebaseFunction('regenerateSegmentCallable', {
    packageId,
    version,
    segmentId,
    instruction,
  }) as Promise<{ ok: boolean; jobId: string }>;
}

export interface GenerateTtsRequest {
  packageId: string;
  version: number;
  segmentId: string;
  voice?: string;
  languageCode?: string;
  stylePrompt?: string;
  speakingRate?: number;
  pitch?: number;
  model?: string;
}

/** Options for TTS (voice, language, style, rate, pitch). Pass segment.ttsOptions from Director. */
export interface GenerateTtsOptions {
  voice?: string;
  languageCode?: string;
  stylePrompt?: string;
  speakingRate?: number;
  pitch?: number;
  model?: string;
}

export async function generateTts(
  packageId: string,
  version: number,
  segmentId: string,
  options?: GenerateTtsOptions,
): Promise<{ ok: boolean; jobId: string }> {
  return callFirebaseFunction('generateTtsCallable', {
    packageId,
    version,
    segmentId,
    ...(options && {
      voice: options.voice,
      languageCode: options.languageCode,
      stylePrompt: options.stylePrompt,
      speakingRate: options.speakingRate,
      pitch: options.pitch,
      model: options.model,
    }),
  }) as Promise<{ ok: boolean; jobId: string }>;
}

export interface GenerateImageRequest {
  packageId: string;
  version: number;
  segmentId: string;
  prompt?: string;
}

export async function generateImage(
  packageId: string,
  version: number,
  segmentId: string,
  prompt?: string,
): Promise<{ ok: boolean; jobId: string }> {
  return callFirebaseFunction('generateImageCallable', {
    packageId,
    version,
    segmentId,
    prompt,
  }) as Promise<{ ok: boolean; jobId: string }>;
}
