import { NextResponse, type NextRequest } from 'next/server';
import { handler, readJson } from '@/lib/api-helpers';
import { requireAdmin } from '@/lib/auth';
import { listSent, sendNotification } from '@/lib/messages';

/**
 * GET  /api/admin/notifications -> what was sent recently, newest first
 * POST /api/admin/notifications -> push a notice into users' inboxes
 *
 * The body is `{ userId, title, body }`, where `userId: 'all'` broadcasts to
 * every active account. There is no queue and no scheduler: the write is the
 * delivery. The message is simply present the next time the app opens its
 * ইনবক্স, which is the only place a notice is ever read.
 */

export const dynamic = 'force-dynamic';

export const GET = handler(async (req: NextRequest) => {
  await requireAdmin(req);
  return NextResponse.json({ items: await listSent() });
});

export const POST = handler(async (req: NextRequest) => {
  const { user } = await requireAdmin(req);
  const body = await readJson(req);
  const { sent } = await sendNotification(body, user.name || user.phone);
  return NextResponse.json({
    ok: true,
    sent,
    message: `${sent} জন ব্যবহারকারীর কাছে নোটিফিকেশন পাঠানো হয়েছে`,
  });
});