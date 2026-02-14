'use client';

import { useCallback, useEffect, useState } from 'react';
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
};

const POLL_INTERVAL_MS = 2000;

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

  const fetchVersion = useCallback(async () => {
    if (!packageId) return;
    try {
      const res = await api.getVersion(packageId, version);
      setData(res);
      if (res.directorJson) setDirectorJson(res.directorJson as Record<string, unknown>);
      setError(null);
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Failed to load';
      setError(msg.includes('fetch') ? 'Could not reach the API. Is the API running at http://localhost:3001?' : msg);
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
      setError(e instanceof Error ? e.message : 'Save failed');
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
    try {
      await api.render(packageId, version, 'draft_low');
      await fetchVersion();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Render failed');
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

  const handleSegmentChange = (updated: Segment) => {
    if (!directorJson?.segments) return;
    const segs = [...(directorJson.segments as Segment[])];
    const idx = segs.findIndex((s) => s.segmentId === updated.segmentId);
    if (idx >= 0) {
      segs[idx] = updated;
      setDirectorJson({ ...directorJson, segments: segs });
    }
  };

  const canEdit = data?.status === 'DRAFT' || data?.status === 'NEEDS_REVIEW';
  const canApprove = data?.status === 'NEEDS_REVIEW' && (validation.ajvErrors?.length ?? 0) === 0;
  const canRender = data?.status === 'APPROVED';

  if (loading && !data) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <p className="text-white/70">Loading…</p>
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
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4">
        <p className="text-white/70">No director JSON yet.</p>
        <button
          type="button"
          onClick={handleGenerateStub}
          className="rounded bg-[#4F7CFF] px-4 py-2 text-sm font-medium text-white"
        >
          Generate Stub Draft
        </button>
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
          />
        </main>
        <aside className="flex w-[420px] shrink-0 flex-col gap-4 overflow-auto">
          <InspectorPanel segment={selectedSegment} onChange={handleSegmentChange} />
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
