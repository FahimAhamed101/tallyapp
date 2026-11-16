import { NextResponse, type NextRequest } from 'next/server';
import { handler } from '@/lib/api-helpers';
import { requireAuth } from '@/lib/auth';
import { activeBanners } from '@/lib/banners';

/**
 * GET /api/banners -> the banners the signed-in app should draw.
 *
 * Returns `{ banners: [...] }` rather than a bare array so another top-level key
 * (a server-time, a version) can be added later without changing the shape the
 * Android client parses.
 *
 * Slots with no banner switched on are simply absent; the app falls back to its
 * built-in copy, which is the same text this endpoint's defaults carry.
 */

export const dynamic = 'force-dynamic';

export const GET = handler(async (req: NextRequest) => {
  await requireAuth(req);
  return NextResponse.json({ banners: await activeBanners() });
});