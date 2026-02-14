'use client';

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

type Props = {
  segment: Segment | null;
  onChange: (segment: Segment) => void;
};

export function InspectorPanel({ segment, onChange }: Props) {
  if (!segment) {
    return (
      <div className="flex h-full items-center justify-center rounded-xl border border-white/10 bg-[#121827] p-4 text-white/62">
        Select a segment
      </div>
    );
  }

  const update = (partial: Partial<Segment>) => onChange({ ...segment, ...partial });
  const updateShot = (partial: NonNullable<Segment['shot']>) => update({ shot: { ...segment.shot, ...partial } });

  return (
    <div className="flex h-full flex-col overflow-auto rounded-xl border border-white/10 bg-[#121827] p-3">
      <h2 className="mb-3 text-sm font-semibold text-white">Inspector</h2>

      <section className="mb-4 border-b border-white/10 pb-3">
        <p className="text-xs uppercase text-white/62">Segment</p>
        <p className="mt-1 text-sm text-white">
          {segment.role} — {segment.startHintSec.toFixed(1)}s → {(segment.startHintSec + segment.durationSec).toFixed(1)}s
        </p>
        <button type="button" className="mt-2 w-full rounded border border-white/20 py-1.5 text-xs hover:bg-white/10">
          Regenerate this segment
        </button>
      </section>

      <section className="mb-4 border-b border-white/10 pb-3">
        <p className="text-xs uppercase text-white/62">Shot & Camera</p>
        <div className="mt-2 flex gap-2">
          {(['FULL_TUTOR', 'HALF_TUTOR_VISUAL', 'FULL_VISUAL'] as const).map((type) => (
            <button
              key={type}
              type="button"
              onClick={() => updateShot({ type })}
              className={`rounded-lg border px-2 py-1.5 text-xs ${
                segment.shot?.type === type ? 'border-[#4F7CFF] bg-[#4F7CFF]/20' : 'border-white/20 hover:bg-white/5'
              }`}
            >
              {type.replace(/_/g, ' ')}
            </button>
          ))}
        </div>
        <select
          className="mt-2 w-full rounded border border-white/20 bg-white/5 px-2 py-1.5 text-sm"
          value={segment.shot?.cameraPreset ?? ''}
          onChange={(e) => updateShot({ cameraPreset: e.target.value })}
        >
          <option value="">Camera preset</option>
          <option value="HalfRight">HalfRight</option>
          <option value="FullFront">FullFront</option>
        </select>
        <div className="mt-2 flex gap-2">
          <select
            className="flex-1 rounded border border-white/20 bg-white/5 px-2 py-1 text-xs"
            value={segment.shot?.transitionIn ?? 'CUT'}
            onChange={(e) => updateShot({ transitionIn: e.target.value })}
          >
            <option value="CUT">In: CUT</option>
            <option value="FADE">In: FADE</option>
            <option value="SLIDE">In: SLIDE</option>
          </select>
          <select
            className="flex-1 rounded border border-white/20 bg-white/5 px-2 py-1 text-xs"
            value={segment.shot?.transitionOut ?? 'CUT'}
            onChange={(e) => updateShot({ transitionOut: e.target.value })}
          >
            <option value="CUT">Out: CUT</option>
            <option value="FADE">Out: FADE</option>
            <option value="SLIDE">Out: SLIDE</option>
          </select>
        </div>
      </section>

      <section className="mb-4 border-b border-white/10 pb-3">
        <p className="text-xs uppercase text-white/62">Script & Subtitle</p>
        <textarea
          className="mt-2 w-full rounded border border-white/20 bg-white/5 px-2 py-1.5 text-sm"
          rows={3}
          value={segment.narrationText}
          onChange={(e) => update({ narrationText: e.target.value })}
          placeholder="Narration"
        />
        <textarea
          className="mt-2 w-full rounded border border-white/20 bg-white/5 px-2 py-1.5 text-sm"
          rows={2}
          value={segment.subtitleText ?? ''}
          onChange={(e) => update({ subtitleText: e.target.value })}
          placeholder="Subtitle"
        />
      </section>

      <section className="mb-4 border-b border-white/10 pb-3">
        <p className="text-xs uppercase text-white/62">Visuals</p>
        <select
          className="mt-2 w-full rounded border border-white/20 bg-white/5 px-2 py-1.5 text-sm"
          value={segment.visualPlan?.backgroundType ?? 'IMAGE'}
          onChange={(e) => update({ visualPlan: { ...segment.visualPlan, backgroundType: e.target.value as 'IMAGE' | 'VIDEO' } })}
        >
          <option value="IMAGE">IMAGE</option>
          <option value="VIDEO">VIDEO</option>
        </select>
        <input
          type="text"
          className="mt-2 w-full rounded border border-white/20 bg-white/5 px-2 py-1.5 text-sm"
          value={segment.visualPlan?.assetPrompt ?? ''}
          onChange={(e) => update({ visualPlan: { ...segment.visualPlan, assetPrompt: e.target.value } })}
          placeholder="Asset prompt"
        />
      </section>

      <section>
        <p className="text-xs uppercase text-white/62">Validation</p>
        <p className="mt-1 text-xs text-white/62">Edit and save to see validation.</p>
      </section>
    </div>
  );
}
