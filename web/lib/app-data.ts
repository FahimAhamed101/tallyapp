import Profile from './models/Profile';
import Wallet from './models/Wallet';
import Deposit, {
  DEPOSIT_PAYMENT,
  DEPOSIT_STATUS_LABEL,
  type DepositDoc,
  type DepositStatus,
} from './models/Deposit';
import Customer from './models/Customer';
import Transaction from './models/Transaction';
import CashboxEntry, { type CashboxKind } from './models/CashboxEntry';
import { amount, dateBn, money, relativeBn, signedMoney, toBn, initialsFor } from './bengali';
import { CASH_DIR, cashMovements, type CashMoveKey } from './cash-report';
import { balancesFor, type OwnerId } from './ledger';
import { type Scope, scopeFilter } from './scope';
import { summary, type Summary } from './summary';

/**
 * The server-driven screen payloads: profile, wallet, menu, home summary and
 * the cashbox dashboard. Extracted from the Express routes so the Android
 * endpoints and the admin panel render exactly the same numbers from one place.
 */

export const SERVICE_ICON: Record<string, string> = {
  add_money: 'add_money',
  send_money: 'send_money',
  bank_transfer: 'bank_transfer',
  wallet_transfer: 'wallet_transfer',
  mobile_recharge: 'mobile_recharge',
  tally_transfer: 'tally_transfer',
  qr_code: 'qr_code',
  bill_payment: 'bill_payment',
};

export interface ProfileView {
  id: string;
  name: string;
  phone: string;
  initials: string;
  photoUrl: string;
  goldPlanName: string;
  goldTrialDays: number;
  goldTrialLabel: string;
  inboxUnread: number;
  smsRemaining: number;
  smsLabel: string;
  appVersion: string;
  /**
   * ISO timestamp when the paid ad-free period ends, or null if the account has
   * never subscribed.
   *
   * This is the only field that grants an entitlement. `goldPlanName` and
   * `goldTrialDays` are display copy — a trial counter must never be used to
   * decide whether to show ads, because it cannot be checked without knowing
   * when it started.
   */
  subscriptionExpiresAt: string | null;
  /** True once the আজীবন plan has been bought; overrides any expiry. */
  lifetimeAdFree: boolean;
  /** `monthly` / `quarterly` / `lifetime`, or '' when never subscribed. */
  subscriptionPlan: string;
  /** The expiry check, done once on the server so the client cannot get it wrong. */
  isSubscribed: boolean;
}

interface UserLike {
  _id: unknown;
  name: string;
  phone: string;
  photoUrl?: string;
}

/**
 * A profile is created at registration, but a self-healing getter means a
 * partially provisioned account can never render a broken toolbar.
 */
export async function getProfile(user: UserLike): Promise<ProfileView> {
  let doc = await Profile.findOne({ owner: user._id as never });
  if (!doc) {
    doc = await Profile.create({
      owner: user._id,
      name: user.name,
      phone: user.phone,
      initials: initialsFor(user.name),
      photoUrl: user.photoUrl || '',
    });
  }
  return {
    id: String(doc._id),
    name: doc.name,
    phone: doc.phone,
    initials: doc.initials,
    photoUrl: doc.photoUrl || '',
    goldPlanName: doc.goldPlanName,
    goldTrialDays: doc.goldTrialDays,
    goldTrialLabel: `অবশিষ্ট: ${toBn(doc.goldTrialDays)} দিন`,
    inboxUnread: doc.inboxUnread,
    smsRemaining: doc.smsRemaining,
    smsLabel: `টালি-মেসেজ অবশিষ্ট: ${toBn(doc.smsRemaining)}`,
    appVersion: doc.appVersion,
    subscriptionExpiresAt: doc.subscriptionExpiresAt
      ? doc.subscriptionExpiresAt.toISOString()
      : null,
    lifetimeAdFree: !!doc.lifetimeAdFree,
    subscriptionPlan: doc.subscriptionPlan || '',
    // Lifetime wins outright: a bought-forever account must stay ad-free even
    // after any earlier dated period has run out.
    isSubscribed:
      !!doc.lifetimeAdFree ||
      (!!doc.subscriptionExpiresAt && doc.subscriptionExpiresAt.getTime() > Date.now()),
  };
}

export interface DepositView {
  id: string;
  amount: number;
  amountDisplay: string;
  senderNumber: string;
  senderNumberDisplay: string;
  trxId: string;
  status: DepositStatus;
  statusLabel: string;
  note: string;
  createdAt: Date;
  reviewedAt: Date | null;
  /**
   * What approving this row does: credit the wallet, or grant the ad-free plan
   * in `planId`. The admin queue shows it so "২০ টাকা" is not ambiguous.
   */
  purpose: 'wallet' | 'subscription';
  planId: string;
}

/** One deposit row, formatted the way both the app and the panel show it. */
export function depositView(doc: DepositDoc & { _id: unknown }): DepositView {
  const status = (doc.status || 'pending') as DepositStatus;
  return {
    id: String(doc._id),
    amount: doc.amount,
    amountDisplay: money(doc.amount).display,
    senderNumber: doc.senderNumber,
    senderNumberDisplay: toBn(doc.senderNumber),
    trxId: doc.trxId,
    status,
    statusLabel: DEPOSIT_STATUS_LABEL[status],
    note: doc.note || '',
    createdAt: doc.createdAt as Date,
    reviewedAt: (doc.reviewedAt as Date | null) ?? null,
    // Without these the admin queue cannot tell a wallet top-up from a payment
    // for an ad-free plan, and approving "২০ টাকা" would look identical either
    // way — one credits a balance, the other is what stops the ads.
    purpose: (doc.purpose || 'wallet') as 'wallet' | 'subscription',
    planId: doc.planId || '',
  };
}

/**
 * The deposit half of the সুদমুক্ত সঞ্চয় card: what to send, where, and the
 * state of the requests already submitted. Sent with every wallet payload so
 * the app renders the number from the server instead of baking it in.
 */
export interface DepositsView {
  payment: { number: string; numberDisplay: string; waitHours: number; title: string };
  pending: { count: number; total: number; totalDisplay: string };
  items: DepositView[];
}

export async function listDeposits(owner: OwnerId, limit = 20): Promise<DepositsView> {
  const rows = await Deposit.find({ owner }).sort({ createdAt: -1 }).limit(limit).lean();
  const pendingRows = rows.filter((r) => r.status === 'pending');
  const pendingTotal = pendingRows.reduce((sum, r) => sum + (r.amount || 0), 0);

  return {
    payment: {
      number: DEPOSIT_PAYMENT.number,
      numberDisplay: toBn(DEPOSIT_PAYMENT.number),
      waitHours: DEPOSIT_PAYMENT.waitHours,
      title: DEPOSIT_PAYMENT.title,
    },
    pending: {
      count: pendingRows.length,
      total: pendingTotal,
      totalDisplay: money(pendingTotal).display,
    },
    items: rows.map((r) => depositView(r as never)),
  };
}

export interface WalletView {
  id: string;
  balance: { raw: number; display: string };
  accountOpened: boolean;
  services: { key: string; label: string; icon: string; enabled: boolean }[];
  benefits: string[];
  deposits: DepositsView;
}

export async function getWallet(owner: OwnerId): Promise<WalletView> {
  let doc = await Wallet.findOne({ owner });
  if (!doc) {
    doc = await Wallet.create({
      owner,
      balance: 0,
      accountOpened: false,
      services: Wallet.DEFAULT_SERVICES.map((s) => ({ ...s })),
      benefits: [...Wallet.DEFAULT_BENEFITS],
    });
  }
  return {
    id: String(doc._id),
    balance: money(doc.balance),
    accountOpened: doc.accountOpened,
    services: doc.services.map((s) => ({
      key: String(s.key || ''),
      label: String(s.label || ''),
      icon: SERVICE_ICON[String(s.key || '')] || String(s.key || ''),
      enabled: !!s.enabled,
    })),
    benefits: doc.benefits.map((b) => String(b)),
    deposits: await listDeposits(owner, 10),
  };
}

export interface MenuView {
  sections: {
    title: string;
    items: { key: string; label: string; icon: string; count: number }[];
  }[];
  version: string;
  profile: ProfileView;
}

export async function getMenu(user: UserLike, scope: Scope): Promise<MenuView> {
  const owner = user._id;
  const filter = scopeFilter(scope);
  const [profile, txCount, expenseCount, cashCount, customers] = await Promise.all([
    getProfile(user),
    Transaction.countDocuments(filter),
    CashboxEntry.countDocuments({ ...filter, kind: 'expense' }),
    CashboxEntry.countDocuments(filter),
    Customer.find(filter, '_id'),
  ]);

  const balances = await balancesFor(owner as OwnerId, customers.map((c) => c._id));
  let dueCount = 0;
  balances.forEach((b) => {
    if (Math.abs(b.receivable - b.payable) > 0.004) dueCount += 1;
  });

  const days = await CashboxEntry.distinct('date', filter);
  const dayCount = new Set(days.map((d: Date) => new Date(d).toDateString())).size;

  return {
    sections: [
      {
        title: 'টালিখাতা',
        items: [
          { key: 'ledger', label: 'বেচা কেনা হিসাব', icon: 'note_edit', count: txCount },
          { key: 'expense', label: 'খরচ', icon: 'arrow_out', count: expenseCount },
          { key: 'due', label: 'বাকি হিসাব', icon: 'inbox_doc', count: dueCount },
          { key: 'cash', label: 'ক্যাশ হিসাব', icon: 'document', count: cashCount },
          { key: 'report', label: 'মালিকের রিপোর্ট', icon: 'chart', count: dayCount },
        ],
      },
      {
        title: 'অন্যান্য',
        items: [
          { key: 'settings', label: 'সেটিংস', icon: 'gear', count: 0 },
          { key: 'refer', label: 'টালিখাতা গোল্ড রেফার করুন', icon: 'arrow_out', count: 0 },
        ],
      },
    ],
    version: `ভার্সন - ${profile.appVersion}`,
    profile,
  };
}

export interface SummaryView {
  receivable: { raw: number; display: string };
  payable: { raw: number; display: string };
  customerCount: number;
  supplierCount: number;
  customerLabel: string;
  transactionCount: number;
}

export async function getSummary(scope: Scope): Promise<SummaryView> {
  const s: Summary = await summary(scope);
  return {
    receivable: money(s.receivable),
    payable: money(s.payable),
    customerCount: s.customerCount,
    supplierCount: s.supplierCount,
    customerLabel: `কাস্টমার ${toBn(s.customerCount)} / সাপ্লায়ার ${toBn(s.supplierCount)}`,
    transactionCount: s.transactionCount,
  };
}

// ---- cashbox --------------------------------------------------------------

export const CASHBOX_KIND_TITLE: Record<CashboxKind, string> = {
  cash_sale: 'ক্যাশ বেচা',
  cash_purchase: 'ক্যাশ কেনা',
  expense: 'খরচ',
  owner_in: 'মালিক দিল',
  owner_out: 'মালিক নিল',
};

export const startOfToday = (): Date => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
};

export interface CashboxEntryView {
  id: string;
  kind: CashboxKind;
  title: string;
  amountRaw: number;
  amountDisplay: string;
  description: string;
  category: string;
  dateDisplay: string;
  /** ছবি pill: Cloudinary URL ('' when none). */
  photoUrl: string;
  photoPublicId: string;
  date: Date;
}

export function cashboxEntryView(e: {
  _id: unknown;
  kind: CashboxKind;
  amount: number;
  description?: string;
  category?: string;
  date: Date;
  photoUrl?: string;
  photoPublicId?: string;
}): CashboxEntryView {
  return {
    id: String(e._id),
    kind: e.kind,
    title: CASHBOX_KIND_TITLE[e.kind] || e.kind,
    amountRaw: e.amount,
    amountDisplay: amount(e.amount),
    description: e.description || '',
    category: e.category || '',
    dateDisplay: dateBn(e.date),
    photoUrl: e.photoUrl || '',
    photoPublicId: e.photoPublicId || '',
    date: e.date,
  };
}

export interface CashboxDashboard {
  todaySale: { raw: number; display: string };
  currentCash: { raw: number; display: string };
  todayIn: { raw: number; display: string };
  todayOut: { raw: number; display: string };
  receivable: { raw: number; display: string };
  payable: { raw: number; display: string };
  entryCount: number;
  rows: {
    key: CashboxKind;
    label: string;
    income: boolean;
    amountRaw: number;
    amountDisplay: string;
  }[];
}

/**
 * Everything the ক্যাশবক্স dashboard needs, derived from one book's cash book.
 *
 * `rows` are **today's** totals, not the book's. The five rows sit under a
 * header that reads আজকের বেচা / আজ পেলাম / আজ দিলাম, and the reference's own
 * figures make the scope unambiguous: on a day whose month-to-date ক্যাশ বেচা
 * was ১১,৮৮০ the row read ১১,০৮০ — the day's share of it. Summing all time
 * made the rows disagree with the header above them.
 */
export async function cashboxDashboard(scope: Scope): Promise<CashboxDashboard> {
  const moves = await cashMovements(scope);
  const today = startOfToday().getTime();

  let currentCash = 0;
  let todayIn = 0;
  let todayOut = 0;
  let todaySale = 0;
  const todayTotals: Partial<Record<CashMoveKey, number>> = {};

  moves.forEach((m) => {
    const dir = CASH_DIR[m.key];
    currentCash += dir * m.amount;

    if (m.date.getTime() < today) return;
    if (dir > 0) todayIn += m.amount;
    else todayOut += m.amount;
    if (m.key === 'cash_sale') todaySale += m.amount;
    todayTotals[m.key] = (todayTotals[m.key] || 0) + m.amount;
  });

  const s = await summary(scope);

  return {
    todaySale: money(todaySale),
    // Signed, unlike every other figure here: those are magnitudes by
    // construction, but a drawer that has been over-drawn is genuinely
    // negative and "১০৯.৫০" would read as money that is in it.
    currentCash: signedMoney(currentCash),
    todayIn: money(todayIn),
    todayOut: money(todayOut),
    receivable: money(s.receivable),
    payable: money(s.payable),
    entryCount: moves.length,
    rows: CashboxEntry.ROWS.map((r) => ({
      key: r.key,
      label: r.label,
      income: r.income,
      amountRaw: todayTotals[r.key] || 0,
      amountDisplay: amount(todayTotals[r.key] || 0),
    })),
  };
}

// ---- ledger entries -------------------------------------------------------

export const KIND_TITLE: Record<string, string> = {
  sale: 'বেচা',
  purchase: 'কেনা',
  payment_received: 'পেলাম',
  payment_made: 'দিলাম',
  refund: 'ফেরত',
};

/** Money moving toward the shop reads green, away reads red. */
export const KIND_TONE: Record<string, string> = {
  sale: 'in',
  payment_received: 'in',
  purchase: 'out',
  payment_made: 'out',
  refund: 'out',
};

export interface LedgerEntryView {
  id: string;
  kind: string;
  title: string;
  tone: string;
  description: string;
  amountRaw: number;
  amountDisplay: string;
  dateDisplay: string;
  relative: string;
  hasPhoto: boolean;
  /** ছবি pill: Cloudinary URL ('' when none). First of [photos]. */
  photoUrl: string;
  photoPublicId: string;
  /** Every attached photo, oldest first. Empty when none. */
  photos: string[];
  date: Date;
}

export function entryView(t: {
  _id: unknown;
  kind: string;
  description?: string;
  amount: number;
  date: Date;
  hasPhoto?: boolean;
  photoUrl?: string;
  photoPublicId?: string;
  photos?: string[];
}): LedgerEntryView {
  return {
    id: String(t._id),
    kind: t.kind,
    title: KIND_TITLE[t.kind] || t.kind,
    tone: KIND_TONE[t.kind] || 'out',
    description: t.description || '',
    amountRaw: t.amount,
    amountDisplay: amount(t.amount),
    dateDisplay: dateBn(t.date),
    relative: relativeBn(t.date),
    hasPhoto: !!t.hasPhoto,
    photoUrl: t.photoUrl || '',
    photoPublicId: t.photoPublicId || '',
    // Rows written before the array existed have only photoUrl, and that one
    // photo is their whole gallery — without the fallback every old receipt
    // would report "no photos".
    photos:
      t.photos && t.photos.length
        ? t.photos.filter((p) => !!p)
        : t.photoUrl
          ? [t.photoUrl]
          : [],
    date: t.date,
  };
}

/** `escapeRegex` for the name search on the customer list. */
export const escapeRegex = (s: unknown): string =>
  String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
