import { NextResponse, type NextRequest } from 'next/server';
import { handler, readJson } from '@/lib/api-helpers';
import { requireAdmin } from '@/lib/auth';
import { allBanners, saveBanner } from '@/lib/banners';

/**
 * GET /api/admin/banners -> every slot, with its current copy.
 * PUT /api/admin/banners -> create or overwrite one slot's banner.
 *
 * PUT, not POST, because the operation is an upsert keyed on `slot`: sending the
 * same body twice leaves the same one document, so the panel's save button is
 * safe to press twice.
 *
 * This is the only way banner copy reaches the app, which is what lets the
 * operator change the wallet appeal or the drawer card without a Play release.
 */

export const dynamic = 'force-dynamic';

export const GET = handler(async (req: NextRequest) => {
  await requireAdmin(req);
  return NextResponse.json({ banners: await allBanners() });
});

export const PUT = handler(async (req: NextRequest) => {
  const { user } = await requireAdmin(req);
  const body = await readJson(req);
  const banner = await saveBanner(body, user.name || user.phone);
  return NextResponse.json({ ok: true, banner, message: 'ব্যানার সংরক্ষণ হয়েছে' });
});