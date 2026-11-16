import { dbConnect } from './mongodb';
import { badRequest } from './api-helpers';
import Banner, { type BannerDoc } from './models/Banner';

/**
 * Operator-authored banners for the Android app.
 *
 * Two ideas hold this together:
 *
 *  1. **A slot is a place on a screen.** `wallet` is the support appeal that
 *     sits under the wallet's service grid; `menu` is the card in the drawer
 *     under the টালিখাতা গোল্ড row. There is one banner per slot, so the app
 *     never has to decide which of two banners to show.
 *
 *  2. **Every slot has a default.** Until an admin saves something, the slot
 *     still resolves to real copy, so the app has no blank-banner branch and a
 *     fresh database looks identical to a configured one. `isDefault` tells the
 *     panel it is looking at the built-in text rather than saved text.
 *
 * Editing is an upsert keyed on the slot, which is what makes "add" and "edit"
 * the same operation from the panel's point of view.
 */

export const BANNER_SLOTS = ['wallet', 'menu'] as const;

export type BannerSlot = (typeof BANNER_SLOTS)[number];

/** The typographic parts of a banner. No markup — the app styles each one. */
export interface BannerContent {
  title: string;
  body: string;
  note: string;
  footer: string;
  signature: string;
}

export interface BannerView extends BannerContent {
  slot: BannerSlot;
  active: boolean;
  /** True while nothing has been saved for this slot. */
  isDefault: boolean;
  updatedAt: string;
  updatedBy: string;
}

/**
 * The copy shipped with the app, per slot.
 *
 * The wallet text is the operator's own appeal, reproduced verbatim: it was
 * written by them, and paraphrasing it into "friendlier" wording would be
 * changing their message. Paragraph breaks are blank lines.
 */
const DEFAULT_CONTENT: Record<BannerSlot, BannerContent> = {
  wallet: {
    title: '❤️ প্রিয় ব্যবহারকারীবৃন্দ,',
    body:
      'আপনাদের সংখ্যা ও অ্যাপ ব্যবহারের পরিমাণ উল্লেখযোগ্যভাবে বেড়ে যাওয়ায় সার্ভারের ওপর ' +
      'অতিরিক্ত চাপ সৃষ্টি হচ্ছে। ফলে সার্ভার পরিচালনা ও রক্ষণাবেক্ষণ খরচও বৃদ্ধি পাচ্ছে।\n\n' +
      'অ্যাপের সেবা সচল রাখতে চাইলে প্রতি মাসে ১০, ২০, ৫০, ১০০ টাকা অথবা আপনার সামর্থ্য ' +
      'অনুযায়ী যেকোনো পরিমাণ স্বেচ্ছায় সহযোগিতা করতে পারেন।',
    note: '💚 বিকাশ: 01706617723',
    footer:
      'আপনার সামান্য সহযোগিতাও আমাদের কাছে অনেক মূল্যবান। ❤️\n' +
      'অ্যাপে কোনো সমস্যা হলে রিভিউতে জানাবেন।',
    signature: 'আপনাদের ভালোবাসা ও সহযোগিতায় আমরা আরও এগিয়ে যেতে চাই। ধন্যবাদ!',
  },
  menu: {
    title: '💚 সহযোগিতা করুন',
    body:
      'অ্যাপের সেবা সচল রাখতে প্রতি মাসে ১০, ২০, ৫০, ১০০ টাকা অথবা আপনার সামর্থ্য অনুযায়ী ' +
      'স্বেচ্ছায় সহযোগিতা করতে পারেন।',
    note: '💚 বিকাশ: 01706617723',
    footer: '',
    signature: '',
  },
};

/** Longest accepted value per field, so a paste-bomb cannot become a banner. */
const MAX_LEN: Record<keyof BannerContent, number> = {
  title: 160,
  body: 2000,
  note: 240,
  footer: 800,
  signature: 400,
};

const asSlot = (value: unknown): BannerSlot => {
  const s = String(value ?? '').trim();
  if (!(BANNER_SLOTS as readonly string[]).includes(s)) {
    throw badRequest(`ব্যানারের জায়গা হতে হবে: ${BANNER_SLOTS.join(', ')}`);
  }
  return s as BannerSlot;
};

const clean = (value: unknown, field: keyof BannerContent): string => {
  const s = String(value ?? '').replace(/\r\n/g, '\n').trim();
  if (s.length > MAX_LEN[field]) {
    throw badRequest(`${field} সর্বোচ্চ ${MAX_LEN[field]} অক্ষর হতে পারবে`);
  }
  return s;
};

/**
 * A stored document, or the shipped default when the slot has never been saved.
 *
 * A stored document whose copy is entirely blank falls back to the default too:
 * an admin who clears every field means "reset", not "show an empty card".
 */
function toView(slot: BannerSlot, doc: BannerDoc | null): BannerView {
  const stored = doc
    ? {
        title: String(doc.title || ''),
        body: String(doc.body || ''),
        note: String(doc.note || ''),
        footer: String(doc.footer || ''),
        signature: String(doc.signature || ''),
      }
    : null;

  const hasCopy = !!stored && Object.values(stored).some((v) => v.length > 0);
  const content = hasCopy ? (stored as BannerContent) : DEFAULT_CONTENT[slot];

  return {
    slot,
    ...content,
    active: doc ? doc.active !== false : true,
    isDefault: !hasCopy,
    updatedAt: doc?.updatedAt ? new Date(doc.updatedAt).toISOString() : '',
    updatedBy: doc ? String(doc.updatedBy || '') : '',
  };
}

/** Every slot, defaults filled in. What the panel edits. */
export async function allBanners(): Promise<BannerView[]> {
  await dbConnect();
  const docs = await Banner.find({ slot: { $in: BANNER_SLOTS } }).lean();
  const bySlot = new Map(docs.map((d) => [String(d.slot), d as unknown as BannerDoc]));
  return BANNER_SLOTS.map((slot) => toView(slot, bySlot.get(slot) ?? null));
}

/** Only the banners the app should draw. */
export async function activeBanners(): Promise<BannerView[]> {
  const all = await allBanners();
  return all.filter((b) => b.active);
}

/**
 * Creates or overwrites the banner for one slot.
 *
 * The whole content is replaced rather than merged: the panel always submits
 * every field, and a merge would make it impossible to delete a line the admin
 * has cleared.
 */
export async function saveBanner(
  input: Record<string, unknown>,
  updatedBy: string,
): Promise<BannerView> {
  await dbConnect();

  const slot = asSlot(input.slot);
  const content: BannerContent = {
    title: clean(input.title, 'title'),
    body: clean(input.body, 'body'),
    note: clean(input.note, 'note'),
    footer: clean(input.footer, 'footer'),
    signature: clean(input.signature, 'signature'),
  };

  const active = input.active === undefined ? true : input.active !== false && input.active !== 'false';

  const doc = await Banner.findOneAndUpdate(
    { slot },
    { $set: { slot, ...content, active, updatedBy } },
    { new: true, upsert: true, setDefaultsOnInsert: true },
  );

  return toView(slot, doc as unknown as BannerDoc);
}