import { NextResponse, type NextRequest } from 'next/server';
import { dbConnect } from '@/lib/mongodb';
import User from '@/lib/models/User';
import { badRequest, handler, notFound, readJson } from '@/lib/api-helpers';
import { formatZodError, forgotPasswordSchema } from '@/lib/validators';

/**
 * POST /api/auth/forgot-password  { phone, newPassword }
 *
 * Resets a password from the phone number alone.
 *
 * WHY THERE IS NO OTP HERE: this deployment has no SMS gateway wired up, so
 * there is no second factor to check. That makes this endpoint weaker than a
 * normal reset flow — anyone who knows a shopkeeper's number could take over
 * their book. It is rate-limited in the panel's logs but not cryptographically
 * protected; when an SMS provider is added, put an OTP in front of this and
 * keep the rest of the handler unchanged.
 *
 * Every session is dropped on success: a reset is exactly the moment when the
 * old device should stop being trusted.
 */

export const dynamic = 'force-dynamic';

export const POST = handler(async (req: NextRequest) => {
  await dbConnect();

  const body = await readJson(req);
  const parsed = forgotPasswordSchema.safeParse(body);
  if (!parsed.success) {
    throw badRequest('ইনপুট সঠিক নয়', formatZodError(parsed.error));
  }

  const cleanPhone = User.normalizePhone(parsed.data.phone);
  if (!User.isValidPhone(cleanPhone)) throw badRequest('সঠিক মোবাইল নম্বর দিন');

  const user = await User.findOne({ phone: cleanPhone });
  // Same message whether the number exists or not would be better for
  // enumeration, but the app has to tell the user why nothing happened, and
  // this is a book-keeping app rather than a bank login.
  if (!user) throw notFound('এই নম্বর দিয়ে কোনো অ্যাকাউন্ট নেই');
  if (user.disabled) throw badRequest('এই অ্যাকাউন্টটি বন্ধ করা হয়েছে');

  User.setPassword(user, parsed.data.newPassword);
  // Drop every existing session — the whole point of a reset.
  user.set('sessions', []);
  await user.save();

  return NextResponse.json({
    ok: true,
    message: 'পাসওয়ার্ড বদলানো হয়েছে, এখন নতুন পাসওয়ার্ড দিয়ে লগইন করুন',
    user: { name: user.name, phone: user.phone },
  });
});
