import { NextResponse, type NextRequest } from 'next/server';
import { handler, readJson } from '@/lib/api-helpers';
import { requireAdmin } from '@/lib/auth';
import { replyToSupport } from '@/lib/messages';

/**
 * POST /api/admin/support/[id] -> answer a ticket.
 *
 * The reply is delivered as an ordinary inbox message, so the user finds it in
 * the same place as every other notice, and the ticket leaves the queue.
 */

export const dynamic = 'force-dynamic';

export const POST = handler(async (req: NextRequest, ctx: { params: { id: string } }) => {
  const { user } = await requireAdmin(req);
  const body = await readJson(req);
  const result = await replyToSupport(
    ctx.params.id,
    String(body.body ?? body.message ?? ''),
    user.name || user.phone,
  );
  return NextResponse.json({ ...result, message: 'উত্তর পাঠানো হয়েছে' });
});