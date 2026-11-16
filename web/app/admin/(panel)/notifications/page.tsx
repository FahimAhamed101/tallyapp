'use client';

import { useState } from 'react';
import {
  useSendNotificationMutation,
  useSentNotificationsQuery,
} from '@/store/inboxApi';
import { useUsersQuery } from '@/store/adminApi';
import {
  Empty,
  ErrorNote,
  Loading,
  Who,
  fmtDateTime,
  useDebounced,
} from '@/components/ui';

/**
 * /admin/notifications — write a notice into users' inboxes.
 *
 * There is no push channel here and no queue to monitor: the write *is* the
 * delivery. The message is waiting the next time the app opens its ইনবক্স, and
 * the toolbar badge (a number denormalised onto each profile) goes up by one.
 *
 * The recipient is either one account or every active one. Broadcasting is
 * deliberately two clicks — choose "সব ব্যবহারকারী", then send — because it is
 * the one action in this panel that cannot be taken back out of a device.
 */

export default function NotificationsPage() {
  const [broadcast, setBroadcast] = useState(true);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');

  const [userQuery, setUserQuery] = useState('');
  const search = useDebounced(userQuery);
  const [picked, setPicked] = useState<{ id: string; name: string; phone: string } | null>(null);

  // Only queries while a specific recipient is being chosen — no reason to
  // stream the user list for a broadcast.
  const { data: users, isFetching: usersFetching } = useUsersQuery(
    { q: search, limit: 8 },
    { skip: broadcast || search.trim().length < 2 },
  );

  const [send, { isLoading }] = useSendNotificationMutation();
  const [note, setNote] = useState<string | null>(null);

  const { data: sent, isLoading: sentLoading, error: sentError } = useSentNotificationsQuery();

  const canSend = body.trim().length > 0 && (broadcast || !!picked);

  const submit = async () => {
    setNote(null);
    try {
      const res = await send({
        userId: broadcast ? 'all' : (picked?.id as string),
        title: title.trim(),
        body: body.trim(),
      }).unwrap();
      setNote(res.message);
      setBody('');
      setTitle('');
    } catch (err) {
      setNote((err as { data?: { message?: string } })?.data?.message || 'পাঠানো যায়নি');
    }
  };

  return (
    <>
      <div className="page-head">
        <div>
          <h1>নোটিফিকেশন</h1>
          <p>ব্যবহারকারীর ইনবক্সে বার্তা পাঠান — অ্যাপ খোলার সঙ্গে সঙ্গে দেখতে পাবে।</p>
        </div>
      </div>

      <div className="card">
        <div className="card-head">
          <b>নতুন বার্তা</b>
        </div>

        <div style={{ padding: 16, display: 'grid', gap: 12 }}>
          <div className="field">
            <label>কাকে পাঠাবেন</label>
            <div className="toolbar" style={{ gap: 16 }}>
              <label className="toolbar" style={{ gap: 6, cursor: 'pointer' }}>
                <input
                  type="radio"
                  name="target"
                  checked={broadcast}
                  onChange={() => {
                    setBroadcast(true);
                    setPicked(null);
                  }}
                />
                <span>সব ব্যবহারকারী</span>
              </label>
              <label className="toolbar" style={{ gap: 6, cursor: 'pointer' }}>
                <input
                  type="radio"
                  name="target"
                  checked={!broadcast}
                  onChange={() => setBroadcast(false)}
                />
                <span>নির্দিষ্ট একজন</span>
              </label>
            </div>
          </div>

          {!broadcast ? (
            <div className="field">
              <label>ব্যবহারকারী খুঁজুন</label>
              {picked ? (
                <div className="toolbar">
                  <Who name={picked.name || '—'} sub={picked.phone} />
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => setPicked(null)}
                  >
                    বদলান
                  </button>
                </div>
              ) : (
                <>
                  <input
                    className="search"
                    placeholder="নাম বা মোবাইল নম্বর (কমপক্ষে ২ অক্ষর)"
                    value={userQuery}
                    onChange={(e) => setUserQuery(e.target.value)}
                  />
                  {usersFetching ? <span className="spinner" /> : null}
                  {search.trim().length >= 2 && users ? (
                    users.items.length ? (
                      <div className="table-wrap">
                        <table className="data">
                          <tbody>
                            {users.items.map((u) => (
                              <tr key={u.id}>
                                <td>
                                  <Who name={u.name || '—'} sub={u.phone} />
                                </td>
                                <td style={{ width: 90 }}>
                                  <button
                                    type="button"
                                    className="btn btn-primary btn-sm"
                                    onClick={() =>
                                      setPicked({ id: u.id, name: u.name, phone: u.phone })
                                    }
                                  >
                                    বাছুন
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ) : (
                      <div className="muted" style={{ fontSize: 12 }}>
                        এই নামে কাউকে পাওয়া যায়নি।
                      </div>
                    )
                  ) : null}
                </>
              )}
            </div>
          ) : null}

          <div className="field">
            <label>শিরোনাম</label>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="যেমন: নতুন আপডেট এসেছে"
            />
          </div>

          <div className="field">
            <label>বার্তা</label>
            <textarea
              rows={4}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="যে কথাটি ব্যবহারকারী পড়বেন..."
            />
          </div>

          {note ? <div className="notice info">{note}</div> : null}

          <div className="toolbar">
            <button
              type="button"
              className="btn btn-primary"
              onClick={submit}
              disabled={!canSend || isLoading}
            >
              {isLoading ? <span className="spinner" /> : null}
              পাঠান
            </button>
            {!canSend ? (
              <span className="muted" style={{ fontSize: 12 }}>
                বার্তা লিখুন{broadcast ? '' : ' এবং একজন ব্যবহারকারী বাছুন'}
              </span>
            ) : null}
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-head">
          <b>সাম্প্রতিক পাঠানো</b>
          <span className="grow" />
          {sent ? <span className="muted">{sent.items.length} টি</span> : null}
        </div>

        <ErrorNote error={sentError} />

        {sentLoading ? (
          <Loading />
        ) : !sent || !sent.items.length ? (
          <Empty label="এখনো কোনো নোটিফিকেশন পাঠানো হয়নি" />
        ) : (
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th>প্রাপক</th>
                  <th>শিরোনাম</th>
                  <th>বার্তা</th>
                  <th>পাঠিয়েছেন</th>
                  <th>সময়</th>
                </tr>
              </thead>
              <tbody>
                {sent.items.map((m) => (
                  <tr key={m.id}>
                    <td>
                      <Who name={m.ownerName || '—'} sub={m.ownerPhone} />
                    </td>
                    <td>{m.title || <span className="muted">—</span>}</td>
                    <td className="muted" style={{ maxWidth: 320, whiteSpace: 'pre-line' }}>
                      {m.body.length > 140 ? `${m.body.slice(0, 140)}…` : m.body}
                    </td>
                    <td className="muted">{m.sentBy || '—'}</td>
                    <td className="muted">{fmtDateTime(m.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}