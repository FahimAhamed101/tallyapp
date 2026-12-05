import { Types } from 'mongoose';
import { dbConnect } from './mongodb';
import { badRequest, isObjectId, notFound } from './api-helpers';
import Message, { type MessageDoc } from './models/Message';
import Profile from './models/Profile';
import User, { type UserDoc } from './models/User';

/**
 * The inbox: notices from the operator, and the user's appeals back to them.
 *
 * Two rules are worth stating because they are easy to get wrong later:
 *
 *  - **`Profile.inboxUnread` is a cache, not the truth.** The truth is the count
 *    of unread 'admin' messages. `refreshBadge` recomputes that count and writes
 *    it to the profile after every send and every read, so the toolbar badge the
 *    app already renders stays correct without the app having to poll an inbox
 *    endpoint just to draw a number.
 *
 *  - **A reply is a message.** Answering a support ticket creates a normal
 *    'admin' message pointing back at the ticket, which is why the user finds
 *    the answer in the same ইনবক্স as everything else.
 */

const MAX_TITLE = 160;
const MAX_BODY = 4000;

export interface InboxMessageView {
  id: string;
  title: string;
  body: string;
  read: boolean;
  createdAt: string;
  sentBy: string;
}

export interface SupportTicketView {
  id: string;
  title: string;
  body: string;
  read: boolean;
  answered: boolean;
  createdAt: string;
  userId: string;
  ownerName: string;
  ownerPhone: string;
}

function clean(value: unknown, label: string, max: number, required = false): string {
  const s = String(value ?? '').replace(/\r\n/g, '\n').trim();
  if (required && !s) throw badRequest(`${label} লিখুন`);
  if (s.length > max) throw badRequest(`${label} সর্বোচ্চ ${max} অক্ষর হতে পারবে`);
  return s;
}

const toView = (doc: MessageDoc): InboxMessageView => ({
  id: String(doc._id),
  title: String(doc.title || ''),
  body: String(doc.body || ''),
  read: doc.read === true,
  createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : '',
  sentBy: String(doc.sentBy || ''),
});

/**
 * Recomputes the toolbar badge from the real unread count and stores it on the
 * profile. Called after anything that changes it, so it cannot drift.
 */
async function refreshBadge(userId: Types.ObjectId): Promise<number> {
  const unread = await Message.countDocuments({
    user: userId,
    direction: 'admin',
    read: false,
  });
  await Profile.updateOne({ owner: userId }, { $set: { inboxUnread: unread } });
  return unread;
}

// ---- the user's side ------------------------------------------------------

export async function listForUser(
  user: UserDoc,
): Promise<{ items: InboxMessageView[]; unread: number }> {
  await dbConnect();
  const [docs, unread] = await Promise.all([
    Message.find({ user: user._id, direction: 'admin' })
      .sort({ createdAt: -1 })
      .limit(100)
      .lean(),
    Message.countDocuments({ user: user._id, direction: 'admin', read: false }),
  ]);
  return { items: (docs as unknown as MessageDoc[]).map(toView), unread };
}

/** Marks one message read. Already-read messages are left alone. */
export async function markRead(user: UserDoc, id: string): Promise<number> {
  await dbConnect();
  if (!isObjectId(id)) throw badRequest('আইডি সঠিক নয়');
  await Message.updateOne(
    { _id: id, user: user._id, direction: 'admin', read: false },
    { $set: { read: true, readAt: new Date() } },
  );
  return refreshBadge(user._id as Types.ObjectId);
}

/** "সব পড়া হয়েছে" — clears the badge in one go. */
export async function markAllRead(user: UserDoc): Promise<number> {
  await dbConnect();
  await Message.updateMany(
    { user: user._id, direction: 'admin', read: false },
    { $set: { read: true, readAt: new Date() } },
  );
  return refreshBadge(user._id as Types.ObjectId);
}

/**
 * যোগাযোগ করুন — the user reports a problem.
 *
 * Deliberately unacknowledged in the inbox: the user already knows they sent it,
 * and an echo would show up as an unread badge pointing at their own words.
 */
export async function createSupportTicket(
  user: UserDoc,
  input: Record<string, unknown>,
): Promise<SupportTicketView> {
  await dbConnect();
  const title = clean(input.subject ?? input.title, 'বিষয়', MAX_TITLE);
  const body = clean(input.body ?? input.message, 'বার্তা', MAX_BODY, true);

  const doc = await Message.create({
    user: user._id,
    direction: 'user',
    title,
    body,
  });

  return {
    id: String(doc._id),
    title,
    body,
    read: false,
    answered: false,
    createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : '',
    userId: String(user._id),
    ownerName: String(user.name || ''),
    ownerPhone: String(user.phone || ''),
  };
}

// ---- the operator's side --------------------------------------------------

/**
 * Sends a notice to one user, or to every active account.
 *
 * `userId: 'all'` is the broadcast case. It skips disabled accounts — a banned
 * user should not be re-engaged by a marketing message — and it inserts in one
 * round trip rather than looping saves.
 */
export async function sendNotification(
  input: Record<string, unknown>,
  sentBy: string,
): Promise<{ sent: number }> {
  await dbConnect();

  const title = clean(input.title, 'শিরোনাম', MAX_TITLE);
  const body = clean(input.body, 'বার্তা', MAX_BODY, true);
  const target = String(input.userId ?? '').trim();

  let ids: Types.ObjectId[];
  if (!target || target === 'all') {
    const users = await User.find({ disabled: { $ne: true } }, '_id').lean();
    ids = users.map((u) => u._id as Types.ObjectId);
  } else {
    if (!isObjectId(target)) throw badRequest('ব্যবহারকারীর আইডি সঠিক নয়');
    const user = await User.findById(target, '_id').lean();
    if (!user) throw notFound('ব্যবহারকারী পাওয়া যায়নি');
    ids = [user._id as Types.ObjectId];
  }

  if (!ids.length) throw badRequest('পাঠানোর মতো কোনো ব্যবহারকারী নেই');

  await Message.insertMany(
    ids.map((user) => ({ user, direction: 'admin', title, body, sentBy })),
  );

  await Promise.all(ids.map((id) => refreshBadge(id)));

  return { sent: ids.length };
}

/** The support queue: everything users have written, newest first. */
export async function listSupport(limit = 100): Promise<SupportTicketView[]> {
  await dbConnect();

  const docs = await Message.find({ direction: 'user' })
    .sort({ createdAt: -1 })
    .limit(Math.min(Math.max(1, limit), 300))
    .lean();

  const ownerIds = [...new Set((docs as unknown as MessageDoc[]).map((d) => String(d.user)))];
  const owners = await User.find({ _id: { $in: ownerIds } }, 'name phone').lean();
  const byId = new Map(owners.map((u) => [String(u._id), u]));

  return (docs as unknown as MessageDoc[]).map((d) => {
    const owner = byId.get(String(d.user));
    return {
      id: String(d._id),
      title: String(d.title || ''),
      body: String(d.body || ''),
      read: d.read === true,
      answered: d.answered === true,
      createdAt: d.createdAt ? new Date(d.createdAt).toISOString() : '',
      userId: String(d.user),
      ownerName: String(owner?.name || ''),
      ownerPhone: String(owner?.phone || ''),
    };
  });
}

export interface SentNoticeView {
  id: string;
  title: string;
  body: string;
  createdAt: string;
  sentBy: string;
  userId: string;
  ownerName: string;
  ownerPhone: string;
}

/**
 * What the operator has sent recently, so "did that go out?" is answerable from
 * the panel without querying the database by hand.
 */
export async function listSent(limit = 50): Promise<SentNoticeView[]> {
  await dbConnect();

  const docs = await Message.find({ direction: 'admin' })
    .sort({ createdAt: -1 })
    .limit(Math.min(Math.max(1, limit), 200))
    .lean();

  const ownerIds = [...new Set((docs as unknown as MessageDoc[]).map((d) => String(d.user)))];
  const owners = await User.find({ _id: { $in: ownerIds } }, 'name phone').lean();
  const byId = new Map(owners.map((u) => [String(u._id), u]));

  return (docs as unknown as MessageDoc[]).map((d) => {
    const owner = byId.get(String(d.user));
    return {
      id: String(d._id),
      title: String(d.title || ''),
      body: String(d.body || ''),
      createdAt: d.createdAt ? new Date(d.createdAt).toISOString() : '',
      sentBy: String(d.sentBy || ''),
      userId: String(d.user),
      ownerName: String(owner?.name || ''),
      ownerPhone: String(owner?.phone || ''),
    };
  });
}

/**
 * Answers a ticket. The reply lands in the user's ইনবক্স and the ticket is
 * marked handled, so the queue only shows what still needs a human.
 */
export async function replyToSupport(
  id: string,
  body: string,
  sentBy: string,
): Promise<{ ok: true; ticketId: string; messageId: string }> {
  await dbConnect();
  if (!isObjectId(id)) throw badRequest('আইডি সঠিক নয়');

  const ticket = await Message.findOne({ _id: id, direction: 'user' });
  if (!ticket) throw notFound('বার্তাটি পাওয়া যায়নি');

  const text = clean(body, 'উত্তর', MAX_BODY, true);

  const reply = await Message.create({
    user: ticket.get('user'),
    direction: 'admin',
    title: 'যোগাযোগের উত্তর',
    body: text,
    sentBy,
    inReplyTo: ticket._id,
  });

  ticket.set({ read: true, readAt: new Date(), answered: true });
  await ticket.save();

  await refreshBadge(ticket.get('user') as Types.ObjectId);

  return { ok: true, ticketId: String(ticket._id), messageId: String(reply._id) };
}

/**
 * Answers every still-open ticket with the same text.
 *
 * A queue of sixteen identical "when will this be fixed?" tickets is one
 * decision, not sixteen — but each reply still has to become its own inbox
 * message, because the user reads it in their own inbox and each ticket must
 * leave the queue on its own. So this loops over [replyToSupport] rather than
 * writing its own inserts: the badge refresh, the `answered` flag and the
 * `inReplyTo` audit trail then behave exactly as they do for a single reply. A
 * bulk path with its own bookkeeping is how a queue ends up half-answered.
 *
 * `answered` is the queue's own definition of "still open", so the filter here
 * is deliberately the same one the dashboard's pending list uses.
 *
 * Returns the count and the ids that failed, so the caller can report a partial
 * success instead of claiming everything went out.
 */
export async function replyToAllSupport(
  body: string,
  sentBy: string,
): Promise<{ ok: true; sent: number; failed: string[] }> {
  await dbConnect();

  const open = await Message.find({ direction: 'user', answered: { $ne: true } })
    .select('_id')
    .lean();

  const failed: string[] = [];
  let sent = 0;

  for (const row of open) {
    const id = String((row as { _id: unknown })._id);
    try {
      await replyToSupport(id, body, sentBy);
      sent += 1;
    } catch {
      // One bad row must not abort the rest — the remaining users are still
      // waiting, and the failures are reported back by id.
      failed.push(id);
    }
  }

  return { ok: true, sent, failed };
}