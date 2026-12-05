import { NextResponse, type NextRequest } from 'next/server';
import { handler } from '@/lib/api-helpers';
import { requireAuth } from '@/lib/auth';
import { listForUser, markAllRead } from '@/lib/messages';
import { effectiveMethod } from '@/lib/route-utils';

/**
 * GET   /api/notifications -> this user's inbox, plus the unread count
 * PATCH /api/notifications -> mark everything read ("সব পড়া হয়েছে")
 *
 * Same verb-override trick as /api/settings: the Android client cannot send
 * PATCH, so `POST` with `X-HTTP-Method-Override: PATCH` is honoured.
 *
 * The unread number is returned alongside the list so the caller can refresh
 * the toolbar badge from the same response that refreshed the screen.
 */

export const dynamic = 'force-dynamic';

export const GET = handler(async (req: NextRequest) => {
  const { user } = await requireAuth(req);
  const { items, unread } = await listForUser(user);
  return NextResponse.json({ items, unread });
});

async function patch(req: NextRequest) {
  const { user } = await requireAuth(req);
  return NextResponse.json({ ok: true, unread: await markAllRead(user) });
}

export const PATCH = handler(patch);

/** Verb-override alias — see the note in lib/route-utils.ts. */
export const POST = handler(async (req: NextRequest) => {
  if (effectiveMethod(req) === 'PATCH') return patch(req);
  return NextResponse.json(
    { error: 'NOT_FOUND', message: `No route for POST ${req.nextUrl.pathname}` },
    { status: 404 },
  );
});