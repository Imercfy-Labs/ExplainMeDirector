'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001/api';

export default function Home() {
  const router = useRouter();
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function createAndOpenDirector() {
    setError(null);
    setCreating(true);
    try {
      const res = await fetch(`${API_BASE}/explain-me/packages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tenantId: 't1',
          subjectId: 'science',
          grade: 4,
          lessonId: 'L1',
          conceptId: 'C1',
          language: 'en',
        }),
      });
      if (!res.ok) {
        const text = await res.text();
        throw new Error(text || `API error ${res.status}`);
      }
      const data = await res.json();
      router.push(`/admin/explainme/${data.packageId}/v/${data.version}/director`);
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Request failed';
      setError(msg.includes('fetch') ? 'Could not reach the API. Is it running at http://localhost:3001?' : msg);
    } finally {
      setCreating(false);
    }
  }

  return (
    <main className="min-h-screen p-8">
      <h1 className="text-2xl font-semibold text-white">ExplainMe Director</h1>
      <p className="mt-2 text-white/70">
        Create a package and open the Director page to edit segments, save draft, approve, and render.
      </p>
      <div className="mt-6">
        <button
          type="button"
          onClick={createAndOpenDirector}
          disabled={creating}
          className="rounded bg-[#4F7CFF] px-4 py-2 text-sm font-medium text-white disabled:opacity-70"
        >
          {creating ? 'Creating…' : 'Create package & open Director'}
        </button>
      </div>
      {error && (
        <p className="mt-4 max-w-lg rounded border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300">
          {error}
        </p>
      )}
    </main>
  );
}
