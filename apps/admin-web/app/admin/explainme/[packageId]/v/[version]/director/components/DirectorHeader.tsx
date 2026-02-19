'use client';

type Props = {
  packageId: string;
  version: number;
  status: string;
  breadcrumb?: string;
  onSaveDraft: () => void;
  onApprove: () => void;
  onRender: () => void;
  onExport?: () => void;
  saving?: boolean;
  canEdit: boolean;
  canApprove: boolean;
  canRender: boolean;
};

export function DirectorHeader({
  packageId,
  version,
  status,
  breadcrumb = 'Grade 4 > Science > L-03 > Concept',
  onSaveDraft,
  onApprove,
  onRender,
  onExport,
  saving,
  canEdit,
  canApprove,
  canRender,
}: Props) {
  return (
    <header className="sticky top-0 z-10 flex h-14 items-center justify-between border-b border-white/10 bg-[#121827] px-4 shadow">
      <div className="flex items-center gap-4">
        <span className="font-semibold text-white">ExplainMe Director</span>
        <span className="text-xs text-white/62">{breadcrumb}</span>
      </div>
      <div className="flex items-center gap-3">
        <span className="rounded bg-white/10 px-2 py-0.5 text-sm">
          {packageId} v{version}
        </span>
        <span
          className={`rounded px-2 py-0.5 text-sm ${
            status === 'PUBLISHED' ? 'bg-green-500/20 text-green-400' : status === 'RENDERING' ? 'bg-yellow-500/20 text-yellow-400' : 'bg-white/10'
          }`}
        >
          {status}
        </span>
        {onExport && (
          <button
            onClick={onExport}
            className="rounded border border-white/20 bg-white/5 px-3 py-1.5 text-sm hover:bg-white/10"
          >
            Export manifest
          </button>
        )}
        <button
          onClick={onSaveDraft}
          disabled={!canEdit || saving}
          className="rounded bg-[#4F7CFF] px-3 py-1.5 text-sm font-medium text-white disabled:opacity-50"
        >
          {saving ? 'Saving…' : 'Save Draft'}
        </button>
        <button
          onClick={onApprove}
          disabled={!canApprove}
          className="rounded border border-white/20 bg-white/5 px-3 py-1.5 text-sm hover:bg-white/10 disabled:opacity-50"
        >
          Approve
        </button>
        <button
          onClick={onRender}
          disabled={!canRender}
          className="rounded bg-[#4F7CFF] px-3 py-1.5 text-sm font-medium text-white disabled:opacity-50"
        >
          Render & Publish
        </button>
      </div>
    </header>
  );
}
