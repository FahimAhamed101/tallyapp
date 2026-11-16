import { NextResponse, type NextRequest } from 'next/server';
import { handler, readJson } from '@/lib/api-helpers';
import { requireAuth } from '@/lib/auth';
import { createSupportTicket, listForUser } from '@/lib/messages';

/**
 * POST /api/support -> যোগাযোগ করুন. The user reports a problem.
 * GET  /api/support -> what this user has already sent, newest first.
 *
 * The GET is the user's own history only — no ticket id is ever trusted from
 * the client, so one account can never read another's appeal.
 */

export const dynamic = 'force-dynamic';

export const GET = handler(async (req: NextRequest) => {
  const { user } = await requireAuth(req);
  const { unread } = await listForUser(user);
  return NextResponse.json({ unread });
});

export const POST = handler(async (req: NextRequest) => {
  const { user } = await requireAuth(req);
  const body = await readJson(req);
  const ticket = await createSupportTicket(user, body);
  return NextResponse.json(
    {
      ok: true,
      ticket,
      message: 'আপনার বার্তা পাঠানো হয়েছে। আমরা শীঘ্রই উত্তর দেব।',
    },
    { status: 201 },
  );
});