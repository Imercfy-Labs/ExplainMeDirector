'use client';

type Props = {
  previewMp4Url: string | null;
  captionsVttUrl: string | null;
  status: string;
  subtitleText?: string;
};

export function ReelsPreview({ previewMp4Url, captionsVttUrl, status, subtitleText }: Props) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center rounded-xl border border-white/10 bg-[#121827] p-4">
      <div className="flex aspect-[9/16] w-full max-w-[360px] flex-col overflow-hidden rounded-[28px] border-4 border-gray-800 bg-black shadow-xl">
        <div className="flex h-8 items-center justify-between border-b border-white/10 px-3 text-xs text-white/70">
          <span>PTL AI</span>
        </div>
        <div className="relative flex-1">
          {previewMp4Url && status === 'PUBLISHED' ? (
            <>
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
            </>
          ) : (
            <div className="flex h-full items-center justify-center bg-[#0F1524] text-white/62">
              {status === 'RENDERING' ? (
                <span className="animate-pulse">Rendering…</span>
              ) : (
                <span>No preview yet. Approve and render to see video.</span>
              )}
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
