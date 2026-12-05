import { NextResponse, type NextRequest } from 'next/server';
import { handler } from '@/lib/api-helpers';
import { requireAdmin } from '@/lib/auth';
import { listSupport } from '@/lib/messages';

/**
 * GET /api/admin/support -> the support queue: everything users have written.
 *
 * Newest first and unpaginated by design — this is a queue someone works
 * through, not an archive, and it is capped so a mis-click cannot stream the
 * whole collection.
 */

export const dynamic = 'force-dynamic';

export const GET = handler(async (req: NextRequest) => {
  await requireAdmin(req);
  return NextResponse.json({ items: await listSupport() });
});