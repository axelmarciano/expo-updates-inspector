import { NextResponse } from 'next/server';

import type { CodeSigningConfig } from '@/lib/expo-updates/codesigning';
import { assertFetchableUrl } from '@/lib/expo-updates/guard';
import { inspectManifest } from '@/lib/expo-updates/inspect';
import type { ManifestRequestConfig } from '@/lib/expo-updates/request';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Body = {
  request: ManifestRequestConfig;
  codeSigning: CodeSigningConfig | null;
};

export async function POST(request: Request) {
  let body: Body;
  try {
    body = (await request.json()) as Body;
  } catch {
    return NextResponse.json({ error: 'Request body must be JSON' }, { status: 400 });
  }

  try {
    assertFetchableUrl(body.request?.url ?? '');
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 400 });
  }

  try {
    const result = await inspectManifest(body.request, body.codeSigning ?? null);
    return NextResponse.json(result);
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 502 });
  }
}
