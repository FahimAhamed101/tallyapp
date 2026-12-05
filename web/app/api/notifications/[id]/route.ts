import { NextResponse, type NextRequest } from 'next/server';
import { handler } from '@/lib/api-helpers';
import { requireAuth } from '@/lib/auth';
import { markRead } from '@/lib/messages';
import { effectiveMethod } from '@/lib/route-utils';

/**
 * PATCH /api/notifications/[id] -> mark one message read.
 *
 * Returns the refreshed unread count, so opening a message can update the
 * toolbar badge without a second request.
 */

export const dynamic = 'force-dynamic';

async function patch(req: NextRequest, id: string) {
  const { user } = await requireAuth(req);
  return NextResponse.json({ ok: true, unread: await markRead(user, id) });
}

export const PATCH = handler(async (req: NextRequest, ctx: { params: { id: string } }) =>
  patch(req, ctx.params.id),
);

/** Verb-override alias — the Android client cannot send PATCH. */
export const POST = handler(async (req: NextRequest, ctx: { params: { id: string } }) => {
  if (effectiveMethod(req) === 'PATCH') return patch(req, ctx.params.id);
  return NextResponse.json(
    { error: 'NOT_FOUND', message: `No route for POST ${req.nextUrl.pathname}` },
    { status: 404 },
  );
});