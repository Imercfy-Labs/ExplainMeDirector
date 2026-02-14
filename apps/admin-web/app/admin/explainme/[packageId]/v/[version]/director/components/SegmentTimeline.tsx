'use client';

type Segment = {
  segmentId: string;
  role: string;
  startHintSec: number;
  durationSec: number;
  shot?: { type?: string };
};

type Props = {
  segments: Segment[];
  selectedId: string | null;
  onSelect: (segmentId: string) => void;
  validationIssues?: Array<{ segmentId?: string }>;
};

export function SegmentTimeline({ segments, selectedId, onSelect, validationIssues = [] }: Props) {
  const issueCount = (id: string) => validationIssues.filter((i) => i.segmentId === id).length;

  return (
    <div className="flex h-full flex-col rounded-xl border border-white/10 bg-[#121827] p-3">
      <div className="mb-2 flex items-center justify-between">
        <h2 className="text-sm font-semibold text-white">Segments</h2>
        <button type="button" className="text-xs text-white/62 hover:underline">
          Generate
        </button>
      </div>
      <ul className="flex flex-1 flex-col gap-2 overflow-auto">
        {segments.map((seg, idx) => {
          const end = seg.startHintSec + seg.durationSec;
          const warnings = issueCount(seg.segmentId);
          const isSelected = selectedId === seg.segmentId;
          return (
            <li
              key={seg.segmentId}
              role="button"
              tabIndex={0}
              onClick={() => onSelect(seg.segmentId)}
              onKeyDown={(e) => e.key === 'Enter' && onSelect(seg.segmentId)}
              className={`cursor-pointer rounded-lg border p-2 transition ${
                isSelected ? 'border-[#4F7CFF] bg-[#4F7CFF]/10' : 'border-white/10 bg-[#151C2E] hover:bg-white/5'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs text-white/62">{idx + 1}</span>
                <span
                  className={`rounded px-1.5 py-0.5 text-xs ${
                    seg.role === 'HOOK' ? 'bg-blue-500/20 text-blue-300' : seg.role === 'RECAP' ? 'bg-white/10' : 'bg-green-500/20 text-green-300'
                  }`}
                >
                  {seg.role}
                </span>
              </div>
              <div className="mt-1 text-xs text-white/85">
                {seg.startHintSec.toFixed(1)}s – {end.toFixed(1)}s
              </div>
              <div className="mt-1 flex gap-1">
                <span className="rounded bg-white/10 px-1 text-xs">{seg.shot?.type ?? 'FULL'}</span>
                {warnings > 0 && (
                  <span className="rounded bg-yellow-500/20 px-1 text-xs text-yellow-400">{warnings} warning{warnings !== 1 ? 's' : ''}</span>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
