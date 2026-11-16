import mongoose, { Schema, Types, model, type InferSchemaType, type Model } from 'mongoose';

/**
 * One message in a user's inbox — in either direction.
 *
 * A single collection rather than two, because the two flows are the same
 * object seen from opposite ends:
 *
 *   direction: 'admin'  the operator wrote to this user. `user` is the
 *                       recipient. This is what the app's ইনবক্স lists and
 *                       what the toolbar badge counts.
 *   direction: 'user'   the user wrote to the operator ("যোগাযোগ করুন"). The
 *                       admin panel lists these as a support queue.
 *
 * `read` therefore always means "read by the recipient", not "read by me":
 * for an admin message that is the user, for a user message that is an admin
 * who has looked at it. Storing it the other way round would need a second
 * flag and two definitions of unread.
 *
 * A reply is just a new 'admin' message with `inReplyTo` pointing at the ticket
 * it answers, so a thread is a flat set of rows with one link — no nesting and
 * no second schema.
 */
const MessageSchema = new Schema(
  {
    /**
     * For 'admin' this is the recipient; for 'user' it is the sender. Either
     * way it is the account the message belongs to.
     */
    user: { type: Types.ObjectId, ref: 'User', required: true },

    direction: { type: String, enum: ['admin', 'user'], required: true },

    /** Optional headline. Support messages use the subject the user typed. */
    title: { type: String, default: '', trim: true },

    body: { type: String, required: true, trim: true },

    /** Read by the recipient. See the note above. */
    read: { type: Boolean, default: false },
    readAt: { type: Date, default: null },

    /** Which admin sent or answered it. Blank for anything the user wrote. */
    sentBy: { type: String, default: '', trim: true },

    /** The ticket this message answers, when it is a reply. */
    inReplyTo: { type: Types.ObjectId, ref: 'Message', default: null },

    /** Set on a 'user' ticket once an admin has replied to it. */
    answered: { type: Boolean, default: false },
  },
  { timestamps: true },
);

// The app's inbox: everything sent to this user, newest first.
MessageSchema.index({ user: 1, direction: 1, createdAt: -1 });
// The panel's support queue: unread tickets, newest first.
MessageSchema.index({ direction: 1, read: 1, createdAt: -1 });

/**
 * `InferSchemaType` describes the declared fields only — mongoose adds `_id`
 * at runtime, and every read here is keyed by it. Declaring it on the exported
 * type keeps `.lean()` rows usable without a cast at each call site.
 */
export type MessageDoc = InferSchemaType<typeof MessageSchema> & { _id: Types.ObjectId };

export type MessageModel = Model<MessageDoc>;

export const Message =
  (mongoose.models.Message as MessageModel) ||
  (model('Message', MessageSchema) as unknown as MessageModel);

export default Message;