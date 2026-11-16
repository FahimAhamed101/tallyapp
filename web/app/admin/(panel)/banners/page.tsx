'use client';

import { useState } from 'react';
import {
  useBannersQuery,
  useSaveBannerMutation,
  type AdminBanner,
  type BannerInput,
} from '@/store/inboxApi';
import { Empty, ErrorNote, Loading, fmtDateTime } from '@/components/ui';

/**
 * /admin/banners — the copy the Android app draws inside itself.
 *
 * A slot is a place on a screen, so this page is two forms, not a list: there is
 * one banner per slot and saving either one is an upsert. That is also why
 * there is no delete button — clearing a slot would leave the app with nothing
 * to draw, and the honest equivalent is the "চালু আছে" switch.
 *
 * Each form starts from what the server returned, so a slot nobody has edited
 * opens pre-filled with the built-in copy. `isDefault` is shown as a chip
 * because "this is the shipped text" and "this is text I wrote" are different
 * states and the difference matters when deciding whether to edit at all.
 */

const SLOT_LABEL: Record<string, { name: string; where: string }> = {
  wallet: {
    name: 'ওয়ালেট স্ক্রিন',
    where: 'ওয়ালেট ট্যাবে সার্ভিস গ্রিডের নিচে যে কার্ডটি দেখায়।',
  },
  menu: {
    name: 'মেনু / নেভবার',
    where: 'ড্রয়ারে "টালিখাতা গোল্ড" সারির ঠিক নিচে যে ব্যানারটি দেখায়।',
  },
};

const toInput = (b: AdminBanner): BannerInput => ({
  slot: b.slot,
  title: b.title,
  body: b.body,
  note: b.note,
  footer: b.footer,
  signature: b.signature,
  active: b.active,
});

export default function BannersPage() {
  const { data, isLoading, error } = useBannersQuery();

  return (
    <>
      <div className="page-head">
        <div>
          <h1>ব্যানার</h1>
          <p>
            অ্যাপে দেখানো ব্যানারের লেখা এখান থেকে বদলান — অ্যাপ আপডেট ছাড়াই,
            ব্যবহারকারী অ্যাপ খুললেই নতুন লেখা দেখবে।
          </p>
        </div>
      </div>

      <ErrorNote error={error} />

      {isLoading ? (
        <Loading />
      ) : !data || !data.banners.length ? (
        <Empty label="কোনো ব্যানার পাওয়া যায়নি" />
      ) : (
        data.banners.map((b) => <BannerForm key={b.slot} banner={b} />)
      )}
    </>
  );
}

/**
 * One slot's form.
 *
 * State is seeded once from the server rather than kept in sync on every
 * refetch: a background refetch while someone is mid-sentence must not wipe
 * what they are typing.
 */
function BannerForm({ banner }: { banner: AdminBanner }) {
  const [save, { isLoading }] = useSaveBannerMutation();
  const [form, setForm] = useState<BannerInput>(() => toInput(banner));
  const [note, setNote] = useState<string | null>(null);

  const meta = SLOT_LABEL[banner.slot] ?? { name: banner.slot, where: '' };

  const set = <K extends keyof BannerInput>(key: K, value: BannerInput[K]) =>
    setForm((f) => ({ ...f, [key]: value }));

  const submit = async () => {
    setNote(null);
    try {
      const res = await save(form).unwrap();
      setNote(res.message || 'সংরক্ষণ হয়েছে');
    } catch (err) {
      setNote((err as { data?: { message?: string } })?.data?.message || 'সংরক্ষণ করা যায়নি');
    }
  };

  return (
    <div className="card">
      <div className="card-head">
        <div>
          <b>{meta.name}</b>
          <div className="muted" style={{ fontSize: 12 }}>
            {meta.where}
          </div>
        </div>
        <span className="grow" />
        <span className={`chip ${form.active ? 'green' : 'gray'}`}>
          {form.active ? 'চালু' : 'বন্ধ'}
        </span>
        {banner.isDefault ? <span className="chip gray">ডিফল্ট লেখা</span> : null}
        {banner.updatedAt ? (
          <span className="muted" style={{ fontSize: 11 }}>
            {banner.updatedBy ? `${banner.updatedBy} — ` : ''}
            {fmtDateTime(banner.updatedAt)}
          </span>
        ) : null}
      </div>

      <div style={{ padding: 16, display: 'grid', gap: 12 }}>
        <div className="field">
          <label>শিরোনাম</label>
          <input value={form.title} onChange={(e) => set('title', e.target.value)} />
        </div>

        <div className="field">
          <label>মূল লেখা</label>
          <textarea
            rows={5}
            value={form.body}
            onChange={(e) => set('body', e.target.value)}
            placeholder="ফাঁকা লাইন দিয়ে আলাদা করলে আলাদা অনুচ্ছেদ হিসেবে দেখাবে।"
          />
        </div>

        <div className="field">
          <label>হাইলাইট লাইন (বিকাশ নম্বর ইত্যাদি)</label>
          <input
            value={form.note}
            onChange={(e) => set('note', e.target.value)}
            placeholder="💚 বিকাশ: 01706617723"
          />
          <div className="muted" style={{ fontSize: 11, marginTop: 4 }}>
            ফাঁকা রাখলে হাইলাইট বাক্সটি দেখাবে না।
          </div>
        </div>

        <div className="field">
          <label>ছোট লেখা</label>
          <textarea rows={2} value={form.footer} onChange={(e) => set('footer', e.target.value)} />
        </div>

        <div className="field">
          <label>শেষ লাইন (বোল্ড)</label>
          <input
            value={form.signature}
            onChange={(e) => set('signature', e.target.value)}
          />
        </div>

        <label className="toolbar" style={{ gap: 8, cursor: 'pointer' }}>
          <input
            type="checkbox"
            checked={form.active}
            onChange={(e) => set('active', e.target.checked)}
            style={{ width: 16, height: 16 }}
          />
          <span>অ্যাপে দেখাবে</span>
        </label>

        {note ? <div className="notice info">{note}</div> : null}

        <div className="toolbar">
          <button type="button" className="btn btn-primary" onClick={submit} disabled={isLoading}>
            {isLoading ? <span className="spinner" /> : null}
            সংরক্ষণ করুন
          </button>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => setForm(toInput(banner))}
            disabled={isLoading}
          >
            আগের অবস্থায়
          </button>
        </div>
      </div>
    </div>
  );
}