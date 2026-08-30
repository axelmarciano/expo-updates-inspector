import { NextResponse } from 'next/server';

import { inspectAsset } from '@/lib/expo-updates/asset';
import { assertFetchableUrl } from '@/lib/expo-updates/guard';
import type { AssetRequestConfig } from '@/lib/expo-updates/request';
import type { ExpoAsset } from '@/lib/expo-updates/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Body = {
  asset: ExpoAsset;
  config: AssetRequestConfig;
  includePreview?: boolean;
  probePatch?: boolean;
};

export async function POST(request: Request) {
  let body: Body;
  try {
    body = (await request.json()) as Body;
  } catch {
    return NextResponse.json({ error: 'Request body must be JSON' }, { status: 400 });
  }

  try {
    assertFetchableUrl(body.asset?.url ?? '');
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 400 });
  }

  const result = await inspectAsset({
    asset: body.asset,
    config: body.config,
    includePreview: body.includePreview ?? true,
    probePatch: body.probePatch ?? false,
  });
  return NextResponse.json(result);
}
