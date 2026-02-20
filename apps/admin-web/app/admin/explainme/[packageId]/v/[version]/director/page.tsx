'use client';

import { useCallback, useEffect, useState, useRef } from 'react';
import { useParams } from 'next/navigation';
import { DirectorHeader } from './components/DirectorHeader';
import { SegmentTimeline } from './components/SegmentTimeline';
import { ReelsPreview } from './components/ReelsPreview';
import { InspectorPanel } from './components/InspectorPanel';
import { ValidationPanel } from './components/ValidationPanel';
import { BottomStatusBar } from './components/BottomStatusBar';
import * as api from './api';
import type { VersionResponse } from './api';

type Segment = {
  segmentId: string;
  role: string;
  startHintSec: number;
  durationSec: number;
  shot?: { type?: string; cameraPreset?: string; transitionIn?: string; transitionOut?: string };
  narrationText: string;
  subtitleText?: string;
  visualPlan?: { backgroundType?: string; assetPrompt?: string };
  overlays?: unknown[];
  imageUrl?: string;
  audioUrl?: string;
  ttsOptions?: {
    model?: string;
    voice?: string;
    languageCode?: string;
    stylePrompt?: string;
    speakingRate?: number;
    pitch?: number;
  };
};

const POLL_INTERVAL_MS = 2000;
// Increased timeout to accommodate longer renders (Cloud Run can take up to 1 hour per deployment config)
// For 4 segments: ~30-90 seconds expected, but allow up to 10 minutes for safety
const MAX_POLL_ATTEMPTS = 300; // 10 minutes max (300 attempts * 2 seconds)

export default function DirectorPage() {
  const params = useParams();
  const packageId = String(params.packageId ?? '');
  const version = Number(params.version ?? 1);

  const [data, setData] = useState<VersionResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [directorJson, setDirectorJson] = useState<Record<string, unknown> | null>(null);
  const [selectedSegmentId, setSelectedSegmentId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [lastSaved, setLastSaved] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);
  const [showGenerateForm, setShowGenerateForm] = useState(false);
  const [generateForm, setGenerateForm] = useState({
    subject: 'Science',
    grade: 4,
    lessonTitle: 'Lesson',
    conceptTitle: 'Concept',
    language: 'en',
    targetDurationSec: 45,
    conceptText: '',
  });
  const [activeJobs, setActiveJobs] = useState<Set<string>>(new Set());
  const pollingTimeoutsRef = useRef<Map<string, NodeJS.Timeout>>(new Map());

  const fetchVersion = useCallback(async () => {
    if (!packageId) return;
    try {
      const res = await api.getVersion(packageId, version);
      setData(res);
      if (res.directorJson) setDirectorJson(res.directorJson as Record<string, unknown>);
      setError(null);
      // #region agent log
      const segs = (res.directorJson as Record<string, unknown> | null)?.segments as Array<{ segmentId?: string; imageUrl?: string; audioUrl?: string }> | undefined;
      fetch('http://127.0.0.1:7243/ingest/76338fb3-294a-4389-908a-b033d8c9f6df',{method:'POST',headers:{'Content-Type':'application/json','X-Debug-Session-Id':'0c3522'},body:JSON.stringify({sessionId:'0c3522',location:'page.tsx:fetchVersion',message:'fetchVersion success',data:{segmentCount:segs?.length ?? 0,firstTwo:segs?.slice(0,2).map(s=>({id:s.segmentId,imageUrl:!!s.imageUrl,audioUrl:!!s.audioUrl}))},timestamp:Date.now(),hypothesisId:'H2_H3'})}).catch(()=>{});
      // #endregion
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Failed to load';
      // #region agent log
      fetch('http://127.0.0.1:7243/ingest/76338fb3-294a-4389-908a-b033d8c9f6df',{method:'POST',headers:{'Content-Type':'application/json','X-Debug-Session-Id':'0c3522'},body:JSON.stringify({sessionId:'0c3522',location:'page.tsx:fetchVersion',message:'fetchVersion error',data:{msg},timestamp:Date.now(),hypothesisId:'H1_H5'})}).catch(()=>{});
      // #endregion
      // Provide user-friendly error message
      if (msg.includes('fetch') || msg.includes('network') || msg.includes('Failed to fetch')) {
        setError('Could not connect to the server. Please check that the API is running and try again.');
      } else {
        setError(`Failed to load version data: ${msg}`);
      }
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [packageId, version]);

  useEffect(() => {
    fetchVersion();
  }, [fetchVersion]);

  useEffect(() => {
    if (!data || data.status !== 'RENDERING') return;
    const id = setInterval(fetchVersion, POLL_INTERVAL_MS);
    return () => clearInterval(id);
  }, [data?.status, fetchVersion]);

  // Cleanup polling timeouts on unmount
  useEffect(() => {
    return () => {
      pollingTimeoutsRef.current.forEach((timeout) => clearTimeout(timeout));
      pollingTimeoutsRef.current.clear();
    };
  }, []);

  const segments = (directorJson?.segments as Segment[]) ?? [];
  const selectedSegment = segments.find((s) => s.segmentId === selectedSegmentId) ?? null;
  const validation = data?.validation ?? { ajvErrors: [], qualityIssues: [] };
  const validationCount = (validation.ajvErrors?.length ?? 0) + (validation.qualityIssues?.length ?? 0);

  const handleSaveDraft = async () => {
    if (!packageId || !directorJson) return;
    setSaving(true);
    try {
      await api.saveDraft(packageId, version, directorJson);
      await fetchVersion();
      setLastSaved(new Date().toLocaleTimeString());
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Save failed';
      // #region agent log
      fetch('http://127.0.0.1:7243/ingest/76338fb3-294a-4389-908a-b033d8c9f6df',{method:'POST',headers:{'Content-Type':'application/json','X-Debug-Session-Id':'0c3522'},body:JSON.stringify({sessionId:'0c3522',location:'page.tsx:handleSaveDraft',message:'Save draft error',data:{msg},timestamp:Date.now(),hypothesisId:'H1_H5'})}).catch(()=>{});
      // #endregion
      // Provide user-friendly error message
      if (msg.includes('network') || msg.includes('fetch') || msg.includes('Failed to fetch')) {
        setError('Failed to save: Could not connect to the server. Please check your connection and try again.');
      } else if (msg.includes('Permission denied') || msg.includes('authentication')) {
        setError('Failed to save: Authentication error. Please refresh the page and try again.');
      } else {
        setError(`Failed to save draft: ${msg}`);
      }
    } finally {
      setSaving(false);
    }
  };

  const handleApprove = async () => {
    if (!packageId) return;
    try {
      await api.approve(packageId, version, 'user_1');
      await fetchVersion();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Approve failed');
    }
  };

  const handleRender = async () => {
    if (!packageId) return;
    // #region agent log
    fetch('http://127.0.0.1:7243/ingest/76338fb3-294a-4389-908a-b033d8c9f6df',{method:'POST',headers:{'Content-Type':'application/json','X-Debug-Session-Id':'2cdf4d'},body:JSON.stringify({sessionId:'2cdf4d',location:'page.tsx:handleRender',message:'handleRender called',data:{packageId,version},timestamp:Date.now(),hypothesisId:'C'})}).catch(()=>{});
    // #endregion
    try {
      console.log(`[handleRender] Triggering render for package ${packageId}, version ${version}`);
      const result = await api.render(packageId, version, 'draft_low');
      console.log(`[handleRender] Render request successful:`, result);
      // #region agent log
      fetch('http://127.0.0.1:7243/ingest/76338fb3-294a-4389-908a-b033d8c9f6df',{method:'POST',headers:{'Content-Type':'application/json','X-Debug-Session-Id':'2cdf4d'},body:JSON.stringify({sessionId:'2cdf4d',location:'page.tsx:handleRender',message:'Render API call succeeded',data:{packageId,version,result},timestamp:Date.now(),hypothesisId:'C'})}).catch(()=>{});
      // #endregion
      await fetchVersion();
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Render failed';
      console.error(`[handleRender] Render failed:`, e);
      // #region agent log
      fetch('http://127.0.0.1:7243/ingest/76338fb3-294a-4389-908a-b033d8c9f6df',{method:'POST',headers:{'Content-Type':'application/json','X-Debug-Session-Id':'2cdf4d'},body:JSON.stringify({sessionId:'2cdf4d',location:'page.tsx:handleRender',message:'Render API call failed',data:{packageId,version,error:msg},timestamp:Date.now(),hypothesisId:'A,C'})}).catch(()=>{});
      // #endregion
      
      // Provide user-friendly error messages
      if (msg.includes('Redis') || msg.includes('connection') || msg.includes('ECONNREFUSED')) {
        setError('Failed to start rendering: Cannot connect to Redis. Please ensure Redis is running and try again.');
      } else if (msg.includes('APPROVED')) {
        setError('Cannot render: Version must be APPROVED before rendering.');
      } else {
        setError(`Failed to start rendering: ${msg}`);
      }
    }
  };

  const handleGenerateDirector = async () => {
    if (!packageId || activeJobs.has('director-generate')) return;
    
    setGenerating(true);
    setError(null);
    try {
      console.log('[handleGenerateDirector] Calling generateDirector with:', { packageId, version, generateForm });
      const res = await api.generateDirector(packageId, version, generateForm);
      console.log('[handleGenerateDirector] Response:', res);
      // generateDirector returns { ok: boolean; jobId: string } - it's async, directorJson will be in version after job completes
      if (res.ok && res.jobId) {
        console.log('[handleGenerateDirector] Job created:', res.jobId);
        const jobKey = 'director-generate';
        setActiveJobs((prev) => new Set(prev).add(jobKey));
        setShowGenerateForm(false);
        
        // Start polling for job completion
        await pollJobStatus(res.jobId, jobKey);
      } else {
        throw new Error('Failed to create generation job');
      }
    } catch (e) {
      console.error('[handleGenerateDirector] Error:', e);
      // Extract and format user-friendly error message
      let errorMsg = 'Failed to generate director. Please try again.';
      if (e instanceof Error) {
        const message = e.message;
        // Check if it's already a user-friendly message (from getUserFriendlyErrorMessage)
        if (message.includes('Network error') || 
            message.includes('Authentication error') ||
            message.includes('Permission denied') ||
            message.includes('not found') ||
            message.includes('temporarily unavailable') ||
            message.includes('Please try again')) {
          errorMsg = message;
        } else if (message.includes('Firebase Functions error')) {
          // Extract the user-friendly part after the code
          const match = message.match(/Firebase Functions error \([^)]+\):\s*(.+)/);
          errorMsg = match ? match[1] : 'Failed to connect to the service. Please check your connection and try again.';
        } else {
          // Generic error - provide helpful message
          errorMsg = `Failed to generate director: ${message}. Please check your input and try again.`;
        }
        if (e.stack) {
          console.error('[handleGenerateDirector] Error stack:', e.stack);
        }
      } else if (typeof e === 'string') {
        errorMsg = e;
      }
      console.error('[handleGenerateDirector] Setting error message:', errorMsg);
      setError(errorMsg);
      setActiveJobs((prev) => {
        const next = new Set(prev);
        next.delete('director-generate');
        return next;
      });
    } finally {
      setGenerating(false);
    }
  };

  const handleGenerateStub = async () => {
    if (!packageId) return;
    try {
      const res = await api.generateStub(packageId, version);
      if (res.directorJson) setDirectorJson(res.directorJson as Record<string, unknown>);
      await fetchVersion();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Generate stub failed');
    }
  };

  const handleExport = async () => {
    if (!packageId) return;
    try {
      await api.downloadExportManifest(packageId, version);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Export failed');
    }
  };

  useEffect(() => {
    if (!packageId || !showGenerateForm) return;
    api.getPackage(packageId).then((pkg) => {
      setGenerateForm((prev) => ({
        ...prev,
        subject: pkg.subjectId ?? prev.subject,
        grade: pkg.grade ?? prev.grade,
        lessonTitle: pkg.lessonId ?? prev.lessonTitle,
        conceptTitle: pkg.conceptId ?? prev.conceptTitle,
        language: pkg.language ?? prev.language,
      }));
    }).catch(() => {});
  }, [packageId, showGenerateForm]);

  const handleSegmentChange = (updated: Segment) => {
    if (!directorJson?.segments) return;
    const segs = [...(directorJson.segments as Segment[])];
    const idx = segs.findIndex((s) => s.segmentId === updated.segmentId);
    if (idx >= 0) {
      segs[idx] = updated;
      setDirectorJson({ ...directorJson, segments: segs });
    }
  };

  const pollJobStatus = useCallback(async (jobId: string, jobKey: string) => {
    let attempts = 0;
    
    console.log(`[pollJobStatus] Starting polling for job ${jobId} (key: ${jobKey})`);
    
    const poll = async (): Promise<void> => {
      attempts++;
      const elapsedSeconds = attempts * (POLL_INTERVAL_MS / 1000);
      
      console.log(`[pollJobStatus] Poll attempt ${attempts}/${MAX_POLL_ATTEMPTS} for job ${jobId} (${elapsedSeconds}s elapsed)`);
      
      if (attempts >= MAX_POLL_ATTEMPTS) {
        console.warn(`[pollJobStatus] Job ${jobId} timed out after ${MAX_POLL_ATTEMPTS} attempts (${MAX_POLL_ATTEMPTS * (POLL_INTERVAL_MS / 1000)} seconds)`);
        setActiveJobs((prev) => {
          const next = new Set(prev);
          next.delete(jobKey);
          return next;
        });
        pollingTimeoutsRef.current.delete(jobId);
        setError(`Job timed out after ${MAX_POLL_ATTEMPTS * (POLL_INTERVAL_MS / 1000)} seconds. The job may still be processing. Please refresh the page to check the status.`);
        return;
      }

      try {
        console.log(`[pollJobStatus] Fetching jobs for package ${packageId}, version ${version}`);
        const jobs = await api.getVersionJobs(packageId, version);
        console.log(`[pollJobStatus] Retrieved ${jobs.length} job(s) from API`);
        
        const job = jobs.find((j) => j.jobId === jobId);
        
        if (!job) {
          console.log(`[pollJobStatus] Job ${jobId} not found yet, will retry in ${POLL_INTERVAL_MS}ms`);
          const timeout = setTimeout(poll, POLL_INTERVAL_MS);
          pollingTimeoutsRef.current.set(jobId, timeout);
          return;
        }

        console.log(`[pollJobStatus] Job ${jobId} found with status: ${job.status}, progress: ${job.progressPct}%`);
        
        if (job.status === 'SUCCEEDED') {
          console.log(`[pollJobStatus] Job ${jobId} succeeded! Fetching updated version data...`);
          setActiveJobs((prev) => {
            const next = new Set(prev);
            next.delete(jobKey);
            return next;
          });
          pollingTimeoutsRef.current.delete(jobId);
          // #region agent log
          fetch('http://127.0.0.1:7243/ingest/76338fb3-294a-4389-908a-b033d8c9f6df',{method:'POST',headers:{'Content-Type':'application/json','X-Debug-Session-Id':'0c3522'},body:JSON.stringify({sessionId:'0c3522',location:'page.tsx:pollJobStatus',message:'job SUCCEEDED before fetchVersion',data:{jobId,jobKey},timestamp:Date.now(),hypothesisId:'H3'})}).catch(()=>{});
          // #endregion
          await fetchVersion();
          console.log(`[pollJobStatus] Successfully completed polling for job ${jobId}`);
        } else if (job.status === 'FAILED') {
          console.error(`[pollJobStatus] Job ${jobId} failed:`, job.error);
          setActiveJobs((prev) => {
            const next = new Set(prev);
            next.delete(jobKey);
            return next;
          });
          pollingTimeoutsRef.current.delete(jobId);
          const errorMsg = job.error || `Job ${jobId} failed`;
          setError(errorMsg);
        } else {
          // Job is still in progress (PENDING, RUNNING, etc.)
          console.log(`[pollJobStatus] Job ${jobId} still in progress (status: ${job.status}), will poll again in ${POLL_INTERVAL_MS}ms`);
          if (job.logs && job.logs.length > 0) {
            const recentLogs = job.logs.slice(-3); // Show last 3 log entries
            console.log(`[pollJobStatus] Recent job logs:`, recentLogs);
          }
          const timeout = setTimeout(poll, POLL_INTERVAL_MS);
          pollingTimeoutsRef.current.set(jobId, timeout);
        }
      } catch (e) {
        const msg = e instanceof Error ? e.message : 'Failed to poll job status';
        console.error(`[pollJobStatus] Error polling job ${jobId}:`, e);
        setError(`Failed to check job status: ${msg}`);
        setActiveJobs((prev) => {
          const next = new Set(prev);
          next.delete(jobKey);
          return next;
        });
        pollingTimeoutsRef.current.delete(jobId);
      }
    };

    poll();
  }, [packageId, version, fetchVersion]);

  const handleGenerateImage = useCallback(async (segmentId: string, prompt?: string) => {
    if (!packageId || activeJobs.has(`image-${segmentId}`)) return;
    
    try {
      setError(null);
      const jobKey = `image-${segmentId}`;
      setActiveJobs((prev) => new Set(prev).add(jobKey));
      
      const response = await api.generateImage(packageId, version, segmentId, prompt);
      
      if (response.jobId) {
        await pollJobStatus(response.jobId, jobKey);
      } else {
        throw new Error('No job ID returned from generateImage');
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Failed to generate image';
      // #region agent log
      fetch('http://127.0.0.1:7243/ingest/76338fb3-294a-4389-908a-b033d8c9f6df',{method:'POST',headers:{'Content-Type':'application/json','X-Debug-Session-Id':'0c3522'},body:JSON.stringify({sessionId:'0c3522',location:'page.tsx:handleGenerateImage',message:'Generate image error',data:{msg,segmentId},timestamp:Date.now(),hypothesisId:'H1_H5'})}).catch(()=>{});
      // #endregion
      // Provide user-friendly error message
      if (msg.includes('Network error') || msg.includes('Failed to connect')) {
        setError('Failed to generate image: Network error. Please check your connection and try again.');
      } else {
        setError(`Failed to generate image: ${msg}`);
      }
      setActiveJobs((prev) => {
        const next = new Set(prev);
        next.delete(`image-${segmentId}`);
        return next;
      });
    }
  }, [packageId, version, activeJobs, pollJobStatus]);

  const handleGenerateAudio = useCallback(async (segmentId: string) => {
    if (!packageId || activeJobs.has(`audio-${segmentId}`)) return;

    const segmentsSnap = (directorJson?.segments as Segment[]) ?? [];
    const segment = segmentsSnap.find((s) => s.segmentId === segmentId);
    const ttsOptions = segment?.ttsOptions;
    // Ensure model is always set (fallback to default if missing)
    const ttsOptionsWithModel = {
      ...ttsOptions,
      model: ttsOptions?.model || 'gemini-2.5-flash-tts',
    };

    try {
      setError(null);
      const jobKey = `audio-${segmentId}`;
      setActiveJobs((prev) => new Set(prev).add(jobKey));

      const response = await api.generateTts(packageId, version, segmentId, ttsOptionsWithModel);
      if (response.jobId) {
        await pollJobStatus(response.jobId, jobKey);
      } else {
        throw new Error('No job ID returned from generateTts');
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Failed to generate audio';
      // #region agent log
      fetch('http://127.0.0.1:7243/ingest/76338fb3-294a-4389-908a-b033d8c9f6df',{method:'POST',headers:{'Content-Type':'application/json','X-Debug-Session-Id':'0c3522'},body:JSON.stringify({sessionId:'0c3522',location:'page.tsx:handleGenerateAudio',message:'Generate audio error',data:{msg,segmentId},timestamp:Date.now(),hypothesisId:'H1_H5'})}).catch(()=>{});
      // #endregion
      // Provide user-friendly error message
      if (msg.includes('Network error') || msg.includes('Failed to connect')) {
        setError('Failed to generate audio: Network error. Please check your connection and try again.');
      } else {
        setError(`Failed to generate audio: ${msg}`);
      }
      setActiveJobs((prev) => {
        const next = new Set(prev);
        next.delete(`audio-${segmentId}`);
        return next;
      });
    }
  }, [packageId, version, directorJson, activeJobs, pollJobStatus]);

  const canEdit = data?.status === 'DRAFT' || data?.status === 'NEEDS_REVIEW';
  const canApprove = data?.status === 'NEEDS_REVIEW' && (validation.ajvErrors?.length ?? 0) === 0;
  const canRender = data?.status === 'APPROVED' || data?.status === 'RENDERING';

  if (loading && !data) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <p className="text-white/70">Loading...</p>
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4">
        <p className="text-red-400">{error}</p>
        <button type="button" onClick={() => { setLoading(true); fetchVersion(); }} className="rounded bg-white/10 px-4 py-2 text-sm">
          Retry
        </button>
      </div>
    );
  }

  if (!directorJson && data) {
    const isGeneratingDirector = activeJobs.has('director-generate');
    
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-6 p-6">
        {isGeneratingDirector ? (
          <div className="text-center">
            <p className="text-white/70 mb-2">Generating director JSON...</p>
            <p className="text-white/50 text-sm">This may take a few moments</p>
          </div>
        ) : (
          <>
            <p className="text-white/70">No director JSON yet. Generate with Gemini or use a stub.</p>
            {error && (
              <div className="w-full max-w-lg rounded border border-red-500/50 bg-red-500/10 px-4 py-3 text-sm text-red-400">
                {error}
              </div>
            )}
            {!showGenerateForm ? (
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => setShowGenerateForm(true)}
                  className="rounded bg-[#4F7CFF] px-4 py-2 text-sm font-medium text-white"
                >
                  Generate with Gemini
                </button>
                <button
                  type="button"
                  onClick={handleGenerateStub}
                  className="rounded border border-white/20 bg-white/5 px-4 py-2 text-sm hover:bg-white/10"
                >
                  Generate Stub Draft
                </button>
              </div>
            ) : (
              <div className="w-full max-w-lg space-y-3 rounded-lg border border-white/10 bg-white/5 p-4">
                <label className="block text-sm text-white/80">Concept text</label>
                <textarea
                  value={generateForm.conceptText}
                  onChange={(e) => setGenerateForm((f) => ({ ...f, conceptText: e.target.value }))}
                  placeholder="Enter the concept or lesson content to turn into segments..."
                  className="w-full rounded border border-white/20 bg-[#0B0F19] px-3 py-2 text-sm text-white placeholder:text-white/40"
                  rows={4}
                />
                <div className="flex flex-wrap gap-2">
                  <input
                    type="text"
                    value={generateForm.subject}
                    onChange={(e) => setGenerateForm((f) => ({ ...f, subject: e.target.value }))}
                    placeholder="Subject"
                    className="rounded border border-white/20 bg-[#0B0F19] px-3 py-1.5 text-sm text-white"
                  />
                  <input
                    type="number"
                    min={1}
                    max={12}
                    value={generateForm.grade}
                    onChange={(e) => setGenerateForm((f) => ({ ...f, grade: Number(e.target.value) || 4 }))}
                    className="w-16 rounded border border-white/20 bg-[#0B0F19] px-3 py-1.5 text-sm text-white"
                  />
                  <input
                    type="text"
                    value={generateForm.lessonTitle}
                    onChange={(e) => setGenerateForm((f) => ({ ...f, lessonTitle: e.target.value }))}
                    placeholder="Lesson title"
                    className="rounded border border-white/20 bg-[#0B0F19] px-3 py-1.5 text-sm text-white"
                  />
                  <input
                    type="text"
                    value={generateForm.conceptTitle}
                    onChange={(e) => setGenerateForm((f) => ({ ...f, conceptTitle: e.target.value }))}
                    placeholder="Concept title"
                    className="rounded border border-white/20 bg-[#0B0F19] px-3 py-1.5 text-sm text-white"
                  />
                  <input
                    type="number"
                    min={10}
                    max={300}
                    value={generateForm.targetDurationSec}
                    onChange={(e) => setGenerateForm((f) => ({ ...f, targetDurationSec: Number(e.target.value) || 45 }))}
                    className="w-20 rounded border border-white/20 bg-[#0B0F19] px-3 py-1.5 text-sm text-white"
                  />
                  <span className="py-1.5 text-sm text-white/60">sec</span>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={handleGenerateDirector}
                    disabled={generating}
                    className="rounded bg-[#4F7CFF] px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
                  >
                    {generating ? 'Generating...' : 'Generate'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowGenerateForm(false)}
                    className="rounded border border-white/20 px-4 py-2 text-sm hover:bg-white/10"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#0B0F19]">
      <DirectorHeader
        packageId={packageId}
        version={version}
        status={data?.status ?? 'DRAFT'}
        onSaveDraft={handleSaveDraft}
        onApprove={handleApprove}
        onRender={handleRender}
        onExport={handleExport}
        saving={saving}
        canEdit={!!canEdit}
        canApprove={!!canApprove}
        canRender={!!canRender}
      />
      {error && (
        <div className="bg-red-500/20 px-4 py-2 text-sm text-red-400">
          {error}
        </div>
      )}
      <div className="flex flex-1 gap-4 overflow-hidden p-4">
        <aside className="w-[340px] shrink-0">
          <SegmentTimeline
            segments={segments}
            selectedId={selectedSegmentId}
            onSelect={setSelectedSegmentId}
            validationIssues={validation.qualityIssues}
          />
        </aside>
        <main className="min-w-0 flex-1">
          <ReelsPreview
            previewMp4Url={data?.previewMp4Url ?? null}
            captionsVttUrl={data?.captionsVttUrl ?? null}
            status={data?.status ?? 'DRAFT'}
            subtitleText={selectedSegment?.subtitleText}
            segments={segments}
            selectedSegmentId={selectedSegmentId}
          />
        </main>
        <aside className="flex w-[420px] shrink-0 flex-col gap-4 overflow-auto">
          <InspectorPanel
            segment={selectedSegment}
            onChange={handleSegmentChange}
            packageId={packageId}
            version={version}
            onGenerateImage={handleGenerateImage}
            onGenerateAudio={handleGenerateAudio}
          />
          <ValidationPanel
            ajvErrors={validation.ajvErrors ?? []}
            qualityIssues={validation.qualityIssues ?? []}
          />
        </aside>
      </div>
      <BottomStatusBar validationCount={validationCount} lastSaved={lastSaved} />
    </div>
  );
}
