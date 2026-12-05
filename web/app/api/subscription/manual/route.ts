import { NextResponse, type NextRequest } from 'next/server';
import Deposit, { normalisePhone } from '@/lib/models/Deposit';
import { badRequest, conflict, handler, readJson } from '@/lib/api-helpers';
import { requireAuth } from '@/lib/auth';
import { depositView } from '@/lib/app-data';
import { planById } from '@/lib/plans';

/**
 * POST /api/subscription/manual — claim a bKash/Nagad payment for an ad-free plan.
 *
 * The same manual contract as `POST /api/wallet/deposits`: the money moves
 * outside the app, this row is only the *claim*, and an admin approval is what
 * actually grants anything. The two differ solely in the payout — this one sets
 * the profile's entitlement instead of crediting the wallet balance — which is
 * why it reuses the deposit queue and its approve-exactly-once machinery rather
 * than growing a second queue that an admin could forget to check.
 *
 * The amount comes from the plan, never from the body. A client that could name
 * its own price could buy আজীবন for one taka, and the admin would have no reason
 * to look twice at a request that "matches" what the app said it cost.
 */

export const dynamic = 'force-dynamic';

export const POST = handler(async (req: NextRequest) => {
  const { user } = await requireAuth(req);
  const body = await readJson(req);

  const plan = planById(String(body.planId ?? '').trim());
  if (!plan) throw badRequest('প্ল্যানটি সঠিক নয়');
  if (!plan.rails.includes('manual')) {
    throw badRequest('এই প্ল্যানটি বিকাশে পাওয়া যায় না');
  }

  const senderNumber = normalisePhone(body.senderNumber);
  if (!senderNumber) {
    throw badRequest('যে নম্বর থেকে টাকা পাঠিয়েছেন সেটি ১১ ডিজিটে লিখুন');
  }

  const trxId = String(body.trxId ?? '').trim().toUpperCase();
  if (trxId.length < 4) {
    throw badRequest('ট্রানজেকশন আইডি লিখুন');
  }

  // One payment backs one request, checked across wallet *and* subscription rows
  // alike: the transaction id identifies a single bKash transfer, so a second
  // claim against it is either a mistake or an attempt to get two things for one
  // payment. The wallet route enforces the same rule, which is why the check is
  // deliberately not scoped to `purpose`.
  const existing = await Deposit.findOne({ trxId }).select('status').lean();
  if (existing) {
    throw conflict(
      existing.status === 'approved'
        ? 'এই ট্রানজেকশন আইডি আগেই ব্যবহার করা হয়েছে'
        : 'এই ট্রানজেকশন আইডি দিয়ে একটি রিকোয়েস্ট জমা আছে',
    );
  }

  const created = await Deposit.create({
    owner: user._id,
    amount: plan.priceTk,
    senderNumber,
    trxId,
    purpose: 'subscription',
    planId: plan.id,
    status: 'pending',
  });

  return NextResponse.json(
    {
      ok: true,
      deposit: depositView(created as never),
      // Echoed back so the confirmation can say what was asked for and make clear
      // it is *pending* — a user who thinks they are already ad-free will file a
      // support ticket the moment a banner appears.
      plan: { id: plan.id, label: plan.label, priceTk: plan.priceTk },
    },
    { status: 201 },
  );
});
