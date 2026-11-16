'use client';

import Link from 'next/link';
import { useState } from 'react';
import {
  useReplySupportMutation,
  useSupportTicketsQuery,
  type SupportTicket,
} from '@/store/inboxApi';
import { Empty, ErrorNote, Loading, Modal, Who, fmtDateTime } from '@/components/ui';

/**
 * /admin/support — what users typed into যোগাযোগ করুন.
 *
 * Answering is the only action, and answering is how a ticket leaves the queue:
 * the reply is written into the user's inbox as an ordinary notice, so the
 * person who reported the problem finds the answer in the same place as every
 * other message from the operator. There is no separate "mark resolved" — a
 * reply that does not satisfy them will simply produce another ticket.
 */

export default function SupportPage() {
  const [filter, setFilter] = useState<'open' | 'all'>('open');
  const { data, isLoading, isFetching, error } = useSupportTicketsQuery();
  const [replyTo, setReplyTo] = useState<SupportTicket | null>(null);
  const [note, setNote] = useState<string | null>(null);

  const [reply, { isLoading: sending }] = useReplySupportMutation();

  const items = (data?.items ?? []).filter((t) => (filter === 'open' ? !t.answered : true));
  const openCount = (data?.items ?? []).filter((t) => !t.answered).length;

  const send = async (ticket: SupportTicket, body: string) => {
    setNote(null);
    try {
      const res = await reply({ id: ticket.id, body }).unwrap();
      setNote(res.message || 'উত্তর পাঠানো হয়েছে');
      setReplyTo(null);
    } catch (err) {
      setNote((err as { data?: { message?: string } })?.data?.message || 'উত্তর পাঠানো যায়নি');
    }
  };

  return (
    <>
      <div className="page-head">
        <div>
          <h1>সাপোর্ট</h1>
          <p>
            ব্যবহারকারীর পাঠানো সমস্যা ও প্রশ্ন। উত্তর দিলে সেটি তাঁর অ্যাপের ইনবক্সে পৌঁছে যাবে।
          </p>
        </div>
      </div>

      {note ? <div className="notice info">{note}</div> : null}
      <ErrorNote error={error} />

      <div className="card">
        <div className="card-head">
          <div className="toolbar">
            <select
              value={filter}
              onChange={(e) => setFilter(e.target.value as 'open' | 'all')}
            >
              <option value="open">উত্তর দেওয়া বাকি ({openCount})</option>
              <option value="all">সব</option>
            </select>
          </div>
          <span className="grow" />
          {isFetching ? <span className="spinner" /> : null}
        </div>

        {isLoading ? (
          <Loading />
        ) : !items.length ? (
          <Empty
            label={
              filter === 'open'
                ? 'উত্তর দেওয়ার মতো কোনো বার্তা নেই'
                : 'এখনো কোনো বার্তা আসেনি'
            }
          />
        ) : (
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th>ব্যবহারকারী</th>
                  <th>বিষয়</th>
                  <th>বার্তা</th>
                  <th>সময়</th>
                  <th>অবস্থা</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {items.map((t) => (
                  <tr key={t.id}>
                    <td>
                      {t.userId ? (
                        <Link href={`/admin/users/${t.userId}`}>
                          <Who name={t.ownerName || '—'} sub={t.ownerPhone} />
                        </Link>
                      ) : (
                        <Who name={t.ownerName || '—'} sub={t.ownerPhone} />
                      )}
                    </td>
                    <td>{t.title || <span className="muted">—</span>}</td>
                    <td className="muted" style={{ maxWidth: 380, whiteSpace: 'pre-line' }}>
                      {t.body.length > 220 ? `${t.body.slice(0, 220)}…` : t.body}
                    </td>
                    <td className="muted">{fmtDateTime(t.createdAt)}</td>
                    <td>
                      <span className={`chip ${t.answered ? 'green' : 'gray'}`}>
                        {t.answered ? 'উত্তর দেওয়া হয়েছে' : 'অপেক্ষমাণ'}
                      </span>
                    </td>
                    <td>
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => setReplyTo(t)}
                      >
                        উত্তর দিন
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {replyTo ? (
        <ReplyModal
          ticket={replyTo}
          busy={sending}
          onClose={() => setReplyTo(null)}
          onSend={(body) => send(replyTo, body)}
        />
      ) : null}
    </>
  );
}

function ReplyModal({
  ticket,
  busy,
  onClose,
  onSend,
}: {
  ticket: SupportTicket;
  busy: boolean;
  onClose: () => void;
  onSend: (body: string) => void;
}) {
  const [body, setBody] = useState('');

  return (
    <Modal
      title="উত্তর পাঠান"
      onClose={onClose}
      footer={
        <>
          <button className="btn btn-ghost" onClick={onClose}>
            বাতিল
          </button>
          <button
            className="btn btn-primary"
            onClick={() => onSend(body)}
            disabled={busy || !body.trim()}
          >
            {busy ? <span className="spinner" /> : null}
            পাঠান
          </button>
        </>
      }
    >
      <p style={{ marginTop: 0 }}>
        <b>{ticket.ownerName || 'ব্যবহারকারী'}</b>
        {ticket.ownerPhone ? ` (${ticket.ownerPhone})` : ''} লিখেছেন
        {ticket.title ? ` — “${ticket.title}”` : ''}:
      </p>
      <div className="notice info" style={{ whiteSpace: 'pre-line' }}>
        {ticket.body}
      </div>
      <div className="field">
        <label>আপনার উত্তর (ব্যবহারকারী অ্যাপে দেখতে পাবেন)</label>
        <textarea
          rows={5}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder="সমস্যাটি কীভাবে সমাধান করা যাবে..."
        />
      </div>
    </Modal>
  );
}