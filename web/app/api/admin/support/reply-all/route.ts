import { NextResponse, type NextRequest } from 'next/server';
import { badRequest, handler, readJson } from '@/lib/api-helpers';
import { requireAdmin } from '@/lib/auth';
import { replyToAllSupport } from '@/lib/messages';

/**
 * POST /api/admin/support/reply-all  { body }
 *
 * Answers every open ticket with the same text — for the case where the queue is
 * sixteen people asking about the same thing, which is one reply and sixteen
 * deliveries.
 *
 * A static `reply-all` segment sits beside `[id]`; Next resolves the static one
 * first, so this never shadows a real ticket id.
 *
 * Partial success is reported rather than swallowed: `sent` is what went out and
 * `failed` lists the ids that did not, so the dashboard can say "১৪ জনকে পাঠানো
 * হয়েছে, ২টি ব্যর্থ" instead of pretending the whole batch worked.
 */

export const dynamic = 'force-dynamic';

export const POST = handler(async (req: NextRequest) => {
  const { user } = await requireAdmin(req);
  const body = await readJson(req);

  const text = String(body.body ?? body.message ?? '').trim();
  if (text.length < 2) throw badRequest('উত্তর লিখুন');

  const result = await replyToAllSupport(text, user.name || user.phone);

  return NextResponse.json({
    ...result,
    message: `${result.sent} জনকে উত্তর পাঠানো হয়েছে`,
  });
});
