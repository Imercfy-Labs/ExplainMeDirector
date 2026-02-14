const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001/api';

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

export async function getVersion(packageId: string, version: number): Promise<VersionResponse> {
  const res = await fetch(`${API_BASE}/explain-me/packages/${packageId}/versions/${version}`);
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

export async function generateStub(packageId: string, version: number) {
  const res = await fetch(`${API_BASE}/explain-me/packages/${packageId}/versions/${version}/generate-stub`, { method: 'POST' });
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

export async function saveDraft(packageId: string, version: number, directorJson: Record<string, unknown>) {
  const res = await fetch(`${API_BASE}/explain-me/packages/${packageId}/versions/${version}/draft`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ directorJson }),
  });
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

export async function approve(packageId: string, version: number, approvedBy: string) {
  const res = await fetch(`${API_BASE}/explain-me/packages/${packageId}/versions/${version}/approve`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ approvedBy: approvedBy || 'user_1' }),
  });
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

export async function render(packageId: string, version: number, profile: 'draft_low' | 'publish_high' = 'draft_low') {
  const res = await fetch(`${API_BASE}/explain-me/packages/${packageId}/versions/${version}/render`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ profile }),
  });
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}
