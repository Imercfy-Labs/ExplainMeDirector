import { NextRequest, NextResponse } from 'next/server';

/** Allowed base URLs for proxying (Storage emulator and production GCS). */
const ALLOWED_ORIGINS = [
  'http://127.0.0.1:9199',
  'http://localhost:9199',
  'https://storage.googleapis.com',
];

function isAllowedUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    const origin = `${parsed.protocol}//${parsed.host}`;
    return ALLOWED_ORIGINS.some((allowed) => origin === allowed);
  } catch {
    return false;
  }
}

function contentTypeFromUrl(url: string): string {
  if (url.includes('.mp3') || url.includes('audio')) return 'audio/mpeg';
  if (url.includes('.png')) return 'image/png';
  if (url.includes('.jpg') || url.includes('.jpeg')) return 'image/jpeg';
  if (url.includes('.webp')) return 'image/webp';
  return 'application/octet-stream';
}

export async function GET(request: NextRequest) {
  const urlParam = request.nextUrl.searchParams.get('url');
  if (!urlParam) {
    return NextResponse.json({ error: 'Missing url parameter' }, { status: 400 });
  }

  let targetUrl: string;
  try {
    targetUrl = decodeURIComponent(urlParam);
  } catch {
    return NextResponse.json({ error: 'Invalid url parameter' }, { status: 400 });
  }

  if (!isAllowedUrl(targetUrl)) {
    return NextResponse.json({ error: 'URL not allowed for proxy' }, { status: 403 });
  }

  try {
    const res = await fetch(targetUrl, {
      method: 'GET',
      headers: { Accept: '*/*' },
      cache: 'default',
    });

    if (!res.ok) {
      return NextResponse.json(
        { error: `Upstream returned ${res.status}` },
        { status: res.status === 404 ? 404 : 502 }
      );
    }

    const contentType = res.headers.get('content-type') || contentTypeFromUrl(targetUrl);
    const body = await res.arrayBuffer();

    return new NextResponse(body, {
      status: 200,
      headers: {
        'Content-Type': contentType,
        'Cache-Control': 'public, max-age=3600',
      },
    });
  } catch (err) {
    console.error('[proxy-media] fetch error:', err);
    return NextResponse.json(
      { error: 'Failed to fetch media' },
      { status: 502 }
    );
  }
}
