import mongoose, { Schema, model, type InferSchemaType, type Model } from 'mongoose';

/**
 * One operator-authored banner, shown inside the Android app at a fixed slot.
 *
 * There is exactly **one** document per slot — `slot` is unique — because a slot
 * is a place on a screen, not a feed. "Adding" a banner therefore means filling
 * a slot that has no document yet, and "editing" means overwriting the one that
 * is there. That keeps the app's contract simple: ask for its slots, get at most
 * one banner each.
 *
 * The copy is stored as six plain fields rather than one blob of markdown so the
 * app can decide the typography itself (headline, body, the highlighted payment
 * line, the closing note). Nothing here is trusted as markup.
 */
const BannerSchema = new Schema(
  {
    /** Where it renders: 'wallet' or 'menu'. See BANNER_SLOTS in lib/banners. */
    slot: { type: String, required: true, trim: true },

    /** Bold headline, e.g. "❤️ প্রিয় ব্যবহারকারীবৃন্দ,". */
    title: { type: String, default: '', trim: true },

    /** Paragraphs, separated by a blank line. */
    body: { type: String, default: '', trim: true },

    /**
     * The one line that carries an instruction, drawn in an accent pill — the
     * bKash number in the wallet appeal. Empty means "no pill".
     */
    note: { type: String, default: '', trim: true },

    /** Smaller closing lines. */
    footer: { type: String, default: '', trim: true },

    /** The bold sign-off, e.g. "... আমরা আরও এগিয়ে যেতে চাই। ধন্যবাদ!". */
    signature: { type: String, default: '', trim: true },

    /**
     * Off hides the banner in the app without losing the copy — the admin's way
     * to take an appeal down for a week and put the same text back later.
     */
    active: { type: Boolean, default: true },

    /** Which admin last saved it, so the panel can say who to ask. */
    updatedBy: { type: String, default: '', trim: true },
  },
  { timestamps: true },
);

// One document per slot. This is the constraint "adding" relies on: a second
// save for the same slot is an update, never a duplicate the app would have to
// choose between.
BannerSchema.index({ slot: 1 }, { unique: true });

export type BannerDoc = InferSchemaType<typeof BannerSchema>;

export type BannerModel = Model<BannerDoc>;

export const Banner =
  (mongoose.models.Banner as BannerModel) || (model('Banner', BannerSchema) as unknown as BannerModel);

export default Banner;