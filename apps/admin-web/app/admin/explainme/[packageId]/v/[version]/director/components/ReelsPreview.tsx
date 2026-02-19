'use client';

import { useState, useMemo, useEffect } from 'react';

type Segment = {
  segmentId: string;
  imageUrl?: string;
  audioUrl?: string;
  narrationText?: string;
  subtitleText?: string;
  role?: string;
};

type Props = {
  previewMp4Url: string | null;
  captionsVttUrl: string | null;
  status: string;
  subtitleText?: string;
  segments?: Segment[];
  selectedSegmentId?: string | null;
};

const STORAGE_EMULATOR_ORIGINS = ['http://127.0.0.1:9199', 'http://localhost:9199'];

function usePreviewUrl(rawUrl: string | undefined): string | undefined {
  return useMemo(() => {
    if (!rawUrl) return undefined;
    try {
      const origin = new URL(rawUrl).origin;
      if (STORAGE_EMULATOR_ORIGINS.includes(origin)) {
        return `/api/proxy-media?url=${encodeURIComponent(rawUrl)}`;
      }
    } catch {
      /* ignore */
    }
    return rawUrl;
  }, [rawUrl]);
}

export function ReelsPreview({ previewMp4Url, captionsVttUrl, status, subtitleText, segments = [], selectedSegmentId }: Props) {
  const [playingAudioId, setPlayingAudioId] = useState<string | null>(null);
  const [imageLoadError, setImageLoadError] = useState(false);
  const [audioLoadError, setAudioLoadError] = useState(false);
  const selectedSegment = segments.find((s) => s.segmentId === selectedSegmentId);

  // Helper function to find first segment with assets
  const findSegmentWithAssets = (): Segment | undefined => {
    return segments.find((s) => s.imageUrl || s.audioUrl);
  };

  // Determine which segment to preview
  const previewSegment = selectedSegment && (selectedSegment.imageUrl || selectedSegment.audioUrl)
    ? selectedSegment
    : findSegmentWithAssets();

  // URLs for preview: proxy emulator URLs to avoid CORS
  const previewImageUrl = usePreviewUrl(previewSegment?.imageUrl);
  const previewAudioUrl = usePreviewUrl(previewSegment?.audioUrl);

  useEffect(() => {
    setImageLoadError(false);
    setAudioLoadError(false);
  }, [previewSegment?.segmentId]);

  // #region agent log
  const branch = previewMp4Url && status === 'PUBLISHED' ? 'published' : status === 'RENDERING' ? 'rendering' : previewSegment ? 'preview' : 'message';
  fetch('http://127.0.0.1:7243/ingest/76338fb3-294a-4389-908a-b033d8c9f6df',{method:'POST',headers:{'Content-Type':'application/json','X-Debug-Session-Id':'0c3522'},body:JSON.stringify({sessionId:'0c3522',location:'ReelsPreview.tsx:render',message:'ReelsPreview render',data:{segmentsLen:segments.length,selectedSegmentId:selectedSegmentId ?? null,segmentAssetFlags:segments.slice(0,5).map(s=>({id:s.segmentId,image:!!s.imageUrl,audio:!!s.audioUrl})),previewSegmentId:previewSegment?.segmentId ?? null,branch},timestamp:Date.now(),hypothesisId:'H2_H4'})}).catch(()=>{});
  // #endregion

  // Show composited video if PUBLISHED
  if (previewMp4Url && status === 'PUBLISHED') {
    return (
      <div className="flex flex-1 flex-col items-center justify-center rounded-xl border border-white/10 bg-[#121827] p-4">
        <div className="flex aspect-[9/16] w-full max-w-[360px] flex-col overflow-hidden rounded-[28px] border-4 border-gray-800 bg-black shadow-xl">
          <div className="flex h-8 items-center justify-between border-b border-white/10 px-3 text-xs text-white/70">
            <span>PTL AI</span>
          </div>
          <div className="relative flex-1">
            <video
              controls
              className="h-full w-full object-contain"
              src={previewMp4Url}
              preload="metadata"
            >
              {captionsVttUrl && <track kind="subtitles" src={captionsVttUrl} default />}
            </video>
            {subtitleText && (
              <div className="absolute bottom-16 left-0 right-0 text-center text-[26px] font-extrabold leading-tight text-[#FACC15] [text-shadow:0_2px_0_rgba(0,0,0,.75)]">
                {subtitleText}
              </div>
            )}
          </div>
          <div className="flex h-12 items-center justify-center gap-2 border-t border-white/10 text-xs text-white/62">
            <span>1.0x</span>
            <span>0:00</span>
          </div>
        </div>
        <div className="mt-3 flex gap-2">
          {['Hook', 'Main idea', 'Example', 'Recap'].map((label) => (
            <button key={label} type="button" className="rounded-full border border-white/20 px-3 py-1 text-xs hover:bg-white/10">
              {label}
            </button>
          ))}
        </div>
      </div>
    );
  }

  // Show rendering state
  if (status === 'RENDERING') {
    return (
      <div className="flex flex-1 flex-col items-center justify-center rounded-xl border border-white/10 bg-[#121827] p-4">
        <div className="flex aspect-[9/16] w-full max-w-[360px] flex-col overflow-hidden rounded-[28px] border-4 border-gray-800 bg-black shadow-xl">
          <div className="flex h-8 items-center justify-between border-b border-white/10 px-3 text-xs text-white/70">
            <span>PTL AI</span>
          </div>
          <div className="flex h-full items-center justify-center bg-[#0F1524] text-white/62">
            <span className="animate-pulse">Rendering…</span>
          </div>
        </div>
      </div>
    );
  }

  // Show preview if we have a segment with assets (selected or fallback)
  if (previewSegment) {
    const isSelectedSegment = selectedSegment?.segmentId === previewSegment.segmentId;
    return (
      <div className="flex flex-1 flex-col items-center justify-center rounded-xl border border-white/10 bg-[#121827] p-4">
        <div className="flex aspect-[9/16] w-full max-w-[360px] flex-col overflow-hidden rounded-[28px] border-4 border-gray-800 bg-black shadow-xl">
          <div className="flex h-8 items-center justify-between border-b border-white/10 px-3 text-xs text-white/70">
            <span>PTL AI</span>
            <span className="text-white/50">Preview</span>
          </div>
          <div className="relative flex-1 bg-[#0F1524]">
            {previewSegment.imageUrl ? (
              <>
                <img
                  src={previewImageUrl}
                  alt="Segment preview"
                  className="h-full w-full object-contain"
                  onError={() => setImageLoadError(true)}
                />
                {imageLoadError && (
                  <div className="absolute inset-0 flex items-center justify-center bg-[#0F1524]/90 text-center">
                    <p className="text-sm text-amber-400">Image failed to load. Check URL or CORS.</p>
                  </div>
                )}
              </>
            ) : (
              <div className="flex h-full items-center justify-center text-white/50">
                <p className="text-center text-sm">No image generated yet</p>
              </div>
            )}
            {previewSegment.subtitleText && (
              <div className="absolute bottom-16 left-0 right-0 text-center text-[26px] font-extrabold leading-tight text-[#FACC15] [text-shadow:0_2px_0_rgba(0,0,0,.75)]">
                {previewSegment.subtitleText}
              </div>
            )}
          </div>
          <div className="flex h-12 flex-col items-center justify-center gap-1 border-t border-white/10">
            {previewSegment.audioUrl ? (
              <>
                <audio
                  controls
                  src={previewAudioUrl}
                  className="w-full"
                  onPlay={() => setPlayingAudioId(previewSegment.segmentId)}
                  onPause={() => setPlayingAudioId(null)}
                  onEnded={() => setPlayingAudioId(null)}
                  onError={() => setAudioLoadError(true)}
                />
                {audioLoadError && (
                  <p className="text-xs text-amber-400">Audio failed to load. Check URL or CORS.</p>
                )}
              </>
            ) : (
              <div className="text-xs text-white/50">No audio generated yet</div>
            )}
          </div>
        </div>
        {!isSelectedSegment && (
          <div className="mt-2 text-center text-xs text-white/60">
            Showing preview of segment with assets. Select a segment from the timeline to preview it.
          </div>
        )}
        <div className="mt-3 flex gap-2">
          {['Hook', 'Main idea', 'Example', 'Recap'].map((label) => (
            <button key={label} type="button" className="rounded-full border border-white/20 px-3 py-1 text-xs hover:bg-white/10">
              {label}
            </button>
          ))}
        </div>
      </div>
    );
  }

  // No preview available - show helpful messages based on context
  const hasSegments = segments.length > 0;
  const hasSelectedSegment = !!selectedSegment;
  
  let messageTitle = 'No preview yet';
  let messageBody = 'Generate images and audio, then approve and render to see video.';
  
  if (hasSegments && hasSelectedSegment) {
    messageTitle = 'Generate assets to see preview';
    messageBody = 'Generate image or audio for this segment to see the preview.';
  } else if (hasSegments && !hasSelectedSegment) {
    messageTitle = 'Select a segment to preview';
    messageBody = 'Select a segment from the timeline, then generate image or audio to see the preview.';
  } else if (!hasSegments) {
    messageTitle = 'No segments available';
    messageBody = 'Generate director content first, then generate assets for segments to see previews.';
  }

  return (
    <div className="flex flex-1 flex-col items-center justify-center rounded-xl border border-white/10 bg-[#121827] p-4">
      <div className="flex aspect-[9/16] w-full max-w-[360px] flex-col overflow-hidden rounded-[28px] border-4 border-gray-800 bg-black shadow-xl">
        <div className="flex h-8 items-center justify-between border-b border-white/10 px-3 text-xs text-white/70">
          <span>PTL AI</span>
        </div>
        <div className="flex h-full items-center justify-center bg-[#0F1524] text-white/62">
          <div className="text-center px-4">
            <p className="mb-2 font-medium">{messageTitle}</p>
            <p className="text-sm text-white/50">{messageBody}</p>
          </div>
        </div>
        <div className="flex h-12 items-center justify-center gap-2 border-t border-white/10 text-xs text-white/62">
          <span>1.0x</span>
          <span>0:00</span>
        </div>
      </div>
      <div className="mt-3 flex gap-2">
        {['Hook', 'Main idea', 'Example', 'Recap'].map((label) => (
          <button key={label} type="button" className="rounded-full border border-white/20 px-3 py-1 text-xs hover:bg-white/10">
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}
