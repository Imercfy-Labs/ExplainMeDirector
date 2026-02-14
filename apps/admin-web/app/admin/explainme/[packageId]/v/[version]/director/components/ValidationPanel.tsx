'use client';

type QualityIssue = { message: string; segmentId?: string; severity?: string };
type AjvError = { instancePath?: string; message?: string };

type Props = {
  ajvErrors: unknown[];
  qualityIssues: QualityIssue[];
};

export function ValidationPanel({ ajvErrors, qualityIssues }: Props) {
  const ajvList = (ajvErrors ?? []) as AjvError[];
  const qualityList = (qualityIssues ?? []) as QualityIssue[];

  if (ajvList.length === 0 && qualityList.length === 0) {
    return (
      <div className="rounded-xl border border-white/10 bg-[#121827] p-3">
        <h2 className="mb-2 text-sm font-semibold text-white">Validation</h2>
        <p className="text-xs text-white/62">No errors or warnings.</p>
      </div>
    );
  }

  const bySegment = new Map<string, QualityIssue[]>();
  const global: QualityIssue[] = [];
  for (const q of qualityList) {
    if (q.segmentId) {
      if (!bySegment.has(q.segmentId)) bySegment.set(q.segmentId, []);
      bySegment.get(q.segmentId)!.push(q);
    } else {
      global.push(q);
    }
  }

  return (
    <div className="rounded-xl border border-white/10 bg-[#121827] p-3">
      <h2 className="mb-2 text-sm font-semibold text-white">Validation</h2>
      <div className="space-y-3 text-sm">
        {ajvList.length > 0 && (
          <div>
            <p className="mb-1 text-xs font-medium uppercase text-red-400">Schema errors</p>
            <ul className="list-inside list-disc space-y-0.5 text-red-300">
              {ajvList.map((e, i) => (
                <li key={i}>
                  {e.instancePath ? `${e.instancePath}: ` : ''}{e.message ?? String(e)}
                </li>
              ))}
            </ul>
          </div>
        )}
        {global.length > 0 && (
          <div>
            <p className="mb-1 text-xs font-medium uppercase text-yellow-400">Quality (global)</p>
            <ul className="list-inside list-disc space-y-0.5 text-yellow-300">
              {global.map((q, i) => (
                <li key={i}>{q.message}</li>
              ))}
            </ul>
          </div>
        )}
        {bySegment.size > 0 && (
          <div>
            <p className="mb-1 text-xs font-medium uppercase text-yellow-400">Quality by segment</p>
            <ul className="space-y-2">
              {Array.from(bySegment.entries()).map(([segId, issues]) => (
                <li key={segId}>
                  <span className="text-white/62">{segId}:</span>{' '}
                  {issues.map((q, i) => (
                    <span key={i} className="text-yellow-300">
                      {q.message}{' '}
                    </span>
                  ))}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}
