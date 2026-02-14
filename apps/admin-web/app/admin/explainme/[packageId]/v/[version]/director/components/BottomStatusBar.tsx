'use client';

type Props = {
  validationCount: number;
  lastSaved?: string | null;
};

export function BottomStatusBar({ validationCount, lastSaved }: Props) {
  return (
    <footer className="sticky bottom-0 z-10 flex h-11 items-center justify-between border-t border-white/10 bg-[#121827] px-4 text-sm text-white/70">
      <div className="flex gap-4">
        <span>Validation: {validationCount} issue{validationCount !== 1 ? 's' : ''}</span>
        <span>Last saved {lastSaved ?? '—'}</span>
      </div>
      <div className="flex gap-2">
        <button type="button" className="rounded border border-white/20 px-2 py-1 text-xs hover:bg-white/10">
          Job Logs
        </button>
        <button type="button" className="rounded border border-white/20 px-2 py-1 text-xs hover:bg-white/10">
          Export Manifest
        </button>
      </div>
    </footer>
  );
}
