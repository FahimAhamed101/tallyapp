/**
 * The ad-free plans, in one place.
 *
 * Every rail — bKash manual, Play subscription, Play one-time purchase — grants
 * the *same* entitlement, so the only thing that differs between them is how the
 * money arrives. Keeping the catalogue here means the app, the manual-payment
 * endpoint and the admin approval queue cannot drift apart on what a plan is
 * worth, which is the usual way a cheap plan quietly becomes an expensive one.
 */

export type PlanId = 'monthly' | 'quarterly' | 'lifetime';

/** How a plan is paid for. `manual` = bKash/Nagad, reviewed by an admin. */
export type PlanRail = 'manual' | 'play';

export interface Plan {
  id: PlanId;
  /** Shown on the plan card. */
  label: string;
  /** Sub-label, e.g. the per-month working-out. */
  note: string;
  /** Days granted on approval; `null` means forever. */
  days: number | null;
  /** Price in taka for the manual rail. */
  priceTk: number;
  /** Play product id — a subscription for timed plans, a one-off for lifetime. */
  playProductId: string;
  /** Which Play product type the id refers to. */
  playType: 'subs' | 'inapp';
  rails: PlanRail[];
}

export const PLANS: Record<PlanId, Plan> = {
  monthly: {
    id: 'monthly',
    label: '১ মাস',
    note: 'মাসে মাত্র ২৫ টাকা',
    days: 30,
    priceTk: 25,
    playProductId: 'adfree_monthly',
    playType: 'subs',
    rails: ['manual'],
  },
  quarterly: {
    id: 'quarterly',
    label: '৩ মাস',
    note: '$4 — প্রায় ৩৩% সাশ্রয়',
    days: 90,
    // $4 at ~120৳; the taka figure is only used for display on the manual rail,
    // which does not offer this plan.
    priceTk: 480,
    playProductId: 'adfree_3m',
    playType: 'subs',
    rails: ['play'],
  },
  lifetime: {
    id: 'lifetime',
    label: 'আজীবন',
    note: 'একবার দিলে আর কখনো বিজ্ঞাপন নেই',
    days: null,
    priceTk: 2000,
    playProductId: 'adfree_lifetime',
    playType: 'inapp',
    rails: ['manual', 'play'],
  },
};

export const PLAN_LIST: Plan[] = [PLANS.monthly, PLANS.quarterly, PLANS.lifetime];

export function planById(id: string): Plan | null {
  return (PLANS as Record<string, Plan>)[id] ?? null;
}

/**
 * The expiry a plan grants, or `null` for a lifetime plan.
 *
 * Extending an existing entitlement starts from whichever is later, "now" or the
 * current expiry — so paying early never burns the days already bought.
 */
export function expiryFor(plan: Plan, currentExpiry: Date | null, now = new Date()): Date | null {
  if (plan.days === null) return null;
  const from = currentExpiry && currentExpiry.getTime() > now.getTime() ? currentExpiry : now;
  return new Date(from.getTime() + plan.days * 24 * 60 * 60 * 1000);
}
