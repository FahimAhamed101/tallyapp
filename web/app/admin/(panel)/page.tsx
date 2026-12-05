'use client';

import Link from 'next/link';
import { useMemo } from 'react';
import {
  useCashboxQuery,
  useDepositsQuery,
  useStatsQuery,
  useStockQuery,
  useTransactionsQuery,
  useUsersQuery,
} from '@/store/adminApi';
import { useEndpointsQuery } from '@/store/endpointsApi';
import {
  Empty,
  ErrorNote,
  KindChip,
  Loading,
  Who,
  fmtDateTime,
} from '@/components/ui';

/**
 * The panel dashboard.
 *
 * Every figure here is assembled from an admin endpoint that already existed —
 * no route was added or changed to build this screen. The cards are ordered by
 * how often an admin actually needs them: platform totals first, then the two
 * queues that need a human decision (deposits, low stock), then the newest
 * activity, and finally a coverage table that maps each admin endpoint to the
 * number of records behind it.
 *
 * Two rules shape the layout:
 *
 *  - `.stat .v` is always a bare integer. The smoke test asserts every stat
 *    value parses as a number, so money and secondary figures live in `.s`.
 *  - Every list is fetched with a small `limit`. This is a dashboard, not an
 *    archive; when a total exceeds the page the card says so rather than
 *    implying it counted everything.
 */

const TX_KINDS = ['sale', 'purchase', 'payment_received', 'payment_made', 'refund'];
const CASH_KINDS = ['cash_sale', 'cash_purchase', 'expense', 'owner_in', 'owner_out'];

const KIND_BN: Record<string, string> = {
  sale: 'বেচা',
  purchase: 'কেনা',
  payment_received: 'পেলাম',
  payment_made: 'দিলাম',
  refund: 'ফেরত',
  cash_sale: 'ক্যাশ বেচা',
  cash_purchase: 'ক্যাশ কেনা',
  expense: 'খরচ',
  owner_in: 'মালিক দিল',
  owner_out: 'মালিক নিল',
};

/** Cash kinds that put money in the drawer. */
const CASH_IN = new Set(['cash_sale', 'owner_in']);

/**
 * Ceiling for a believable total, in taka (৳10,000 crore).
 *
 * A handful of rows in production carry absurd `amount` values — one sale row
 * alone holds 3.49e+29 — and `/api/admin/stats` sums them faithfully, so the
 * per-kind total is not a business figure any more. Printing it would publish a
 * fantasy number, and silently rounding it would hide a real data problem. The
 * panel prints "—" instead and says why, leaving the rows themselves visible in
 * /admin/transactions where they can be found and corrected.
 */
const MONEY_CEILING = 1e11;

const implausible = (n: number | null | undefined): boolean =>
  !Number.isFinite(Number(n)) || Math.abs(Number(n ?? 0)) > MONEY_CEILING;

const money = (n: number | null | undefined): string =>
  implausible(n) ? '—' : `৳${Number(n ?? 0).toLocaleString('en-IN')}`;

const BAR_STACK_PX = 118;
/**
 * Smallest bar we will draw.
 *
 * One day in this data holds ~200 records and the quietest holds four, so a
 * linear scale renders six of the seven bars as 2px slivers that read as "no
 * activity". A visible floor keeps every day legible; the exact count sits
 * directly above each bar, so nothing is being overstated.
 */
const MIN_BAR_PX = 6;
const PAGE_LIMIT = 200;

interface DayBucket {
  key: string;
  label: string;
  tx: number;
  cash: number;
}

/**
 * Last seven calendar days, oldest first, counted by local date.
 *
 * Bucketed on `getFullYear/getMonth/getDate` rather than on an ISO string slice
 * on purpose: the API sends UTC timestamps and a shop closes at local midnight,
 * so slicing the string would file late-evening entries under tomorrow.
 */
function buildSevenDays(txDates: string[], cashDates: string[]): DayBucket[] {
  const buckets: DayBucket[] = [];
  const today = new Date();
  for (let i = 6; i >= 0; i -= 1) {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i);
    buckets.push({
      key: `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`,
      label: `${d.getDate()}/${d.getMonth() + 1}`,
      tx: 0,
      cash: 0,
    });
  }
  const byKey = new Map(buckets.map((b) => [b.key, b]));
  const bump = (iso: string, field: 'tx' | 'cash') => {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return;
    const bucket = byKey.get(`${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`);
    if (bucket) bucket[field] += 1;
  };
  txDates.forEach((iso) => bump(iso, 'tx'));
  cashDates.forEach((iso) => bump(iso, 'cash'));
  return buckets;
}

/** "সর্বশেষ ২০০ এর মধ্যে" when the list is only a page of a bigger total. */
function sampleNote(total: number | undefined, shown: number): string | null {
  if (!total || total <= shown) return null;
  return `সর্বশেষ ${shown} রেকর্ডের মধ্যে · মোট ${total.toLocaleString('en-IN')}`;
}

export default function DashboardPage() {
  const { data: stats, isLoading, error, refetch, isFetching } = useStatsQuery();

  // Each of these is one existing admin endpoint, read at its smallest useful size.
  const { data: users } = useUsersQuery({ page: 1, limit: 50 });
  const { data: transactions } = useTransactionsQuery({ page: 1, limit: PAGE_LIMIT });
  const { data: cashbox } = useCashboxQuery({ page: 1, limit: PAGE_LIMIT });
  const { data: stock } = useStockQuery({ page: 1, limit: PAGE_LIMIT });
  const { data: deposits } = useDepositsQuery({ status: 'pending', page: 1, limit: 5 });
  const { data: endpoints } = useEndpointsQuery();

  const txItems = transactions?.items ?? [];
  const cashItems = cashbox?.items ?? [];

  const days = useMemo(
    () => buildSevenDays(txItems.map((t) => t.date), cashItems.map((c) => c.date)),
    [txItems, cashItems],
  );
  const peak = Math.max(1, ...days.map((d) => d.tx + d.cash));

  const lowStock = useMemo(
    () => (stock?.items ?? []).filter((s) => s.lowStock).slice(0, 5),
    [stock],
  );

  const topAccounts = useMemo(
    () =>
      [...(users?.items ?? [])]
        .sort((a, b) => b.transactionTotal - a.transactionTotal)
        .slice(0, 6),
    [users],
  );

  if (isLoading) return <Loading label="ড্যাশবোর্ড লোড হচ্ছে…" />;
  if (error) return <ErrorNote error={error} />;
  if (!stats) return <Empty label="কোনো তথ্য পাওয়া যায়নি" />;

  const txTotal = Object.values(stats.transactions.byKind).reduce((a, r) => a + (r.total || 0), 0);
  const cashIn = CASH_KINDS.filter((k) => CASH_IN.has(k)).reduce(
    (a, k) => a + (stats.cashbox.byKind[k]?.total || 0),
    0,
  );
  const cashOut = CASH_KINDS.filter((k) => !CASH_IN.has(k)).reduce(
    (a, k) => a + (stats.cashbox.byKind[k]?.total || 0),
    0,
  );

  const coverage: { label: string; path: string; href: string; count?: number }[] = [
    { label: 'ব্যবহারকারী', path: '/api/admin/users', href: '/admin/users', count: stats.users.total },
    {
      label: 'ব্যবসা (বই)',
      path: '/api/admin/businesses',
      href: '/admin/businesses',
      count: stats.businesses.total,
    },
    {
      label: 'কাস্টমার ও সাপ্লায়ার',
      path: '/api/admin/customers',
      href: '/admin/customers',
      count: stats.customers.total,
    },
    {
      label: 'লেনদেন',
      path: '/api/admin/transactions',
      href: '/admin/transactions',
      count: stats.transactions.total,
    },
    { label: 'ক্যাশবক্স', path: '/api/admin/cashbox', href: '/admin/cashbox', count: stats.cashbox.total },
    { label: 'স্টক আইটেম', path: '/api/admin/stock', href: '/admin/stock', count: stock?.total },
    {
      label: 'ডিপোজিট (অপেক্ষমাণ)',
      path: '/api/admin/deposits',
      href: '/admin/deposits',
      count: deposits?.pending?.count,
    },
    {
      label: 'API এন্ডপয়েন্ট',
      path: '/api/admin/endpoints',
      href: '/admin/endpoints',
      count: endpoints?.count,
    },
  ];

  return (
    <>
      <div className="page-head">
        <div>
          <h1>ড্যাশবোর্ড</h1>
          <p>পুরো প্ল্যাটফর্মের সারসংক্ষেপ · সর্বশেষ হালনাগাদ {fmtDateTime(stats.generatedAt)}</p>
        </div>
        <span className="grow" />
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          onClick={() => refetch()}
          disabled={isFetching}
        >
          {isFetching ? <span className="spinner" /> : null}
          রিফ্রেশ
        </button>
      </div>

      {/* ---- platform totals ------------------------------------------- */}
      <div className="stat-grid dash8">
        <div className="stat gold">
          <div className="k">ব্যবহারকারী</div>
          <div className="v">{stats.users.total}</div>
          <div className="s">
            {stats.users.admins} অ্যাডমিন · {stats.users.disabled} বন্ধ
          </div>
        </div>
        <div className="stat blue">
          <div className="k">কাস্টমার ও সাপ্লায়ার</div>
          <div className="v">{stats.customers.total}</div>
          <div className="s">
            {stats.customers.customers} কাস্টমার · {stats.customers.suppliers} সাপ্লায়ার
          </div>
        </div>
        <div className="stat gold">
          <div className="k">ব্যবসা (মাল্টি ব্যবসা)</div>
          <div className="v">{stats.businesses.total}</div>
          <div className="s">
            {stats.businesses.primaries} প্রাইমারি · {stats.businesses.multiBookAccounts} অ্যাকাউন্টে
            একাধিক বই
          </div>
        </div>
        <div className="stat green">
          <div className="k">লেনদেন</div>
          <div className="v">{stats.transactions.total}</div>
          <div className="s">
            {implausible(txTotal) ? 'মোট দেখানো হচ্ছে না · কিছু রেকর্ডের পরিমাণ অস্বাভাবিক' : `মোট ${money(txTotal)}`}
          </div>
        </div>
        <div className="stat red">
          <div className="k">ক্যাশবক্স এন্ট্রি</div>
          <div className="v">{stats.cashbox.total}</div>
          <div className="s">
            আয় {money(cashIn)} · ব্যয় {money(cashOut)}
          </div>
        </div>
        <div className="stat">
          <div className="k">ছবিসহ রেকর্ড</div>
          <div className="v">{stats.photos.customersWithPhoto}</div>
          <div className="s">{stats.photos.entriesWithPhoto} টি ক্যাশ এন্ট্রিতে ছবি</div>
        </div>
        <div className="stat">
          <div className="k">নতুন (৭ দিনে)</div>
          <div className="v">{stats.users.newLast7Days}</div>
          <div className="s">নতুন অ্যাকাউন্ট</div>
        </div>
        <div className="stat blue">
          <div className="k">API এন্ডপয়েন্ট</div>
          <div className="v">{endpoints?.count ?? 0}</div>
          <div className="s">অ্যাপ ও প্যানেল মিলিয়ে</div>
        </div>
      </div>

      {/* ---- seven-day activity ---------------------------------------- */}
      <div className="card" style={{ marginTop: 16 }}>
        <div className="card-head">
          <h2>সাত দিনের কার্যক্রম</h2>
          <span className="grow" />
          <span className="legend">
            <span>
              <i className="g" />
              লেনদেন
            </span>
            <span>
              <i className="b" />
              ক্যাশবক্স
            </span>
          </span>
        </div>
        <div className="card-body">
          <div className="bars">
            {days.map((d) => {
              const total = d.tx + d.cash;
              // 18px is reserved inside the plot for the count that sits above
              // the bar, so a full-height bar cannot push it out of the column.
              const fillMax = BAR_STACK_PX - 18;
              return (
                <div className="bar-col" key={d.key}>
                  {/*
                   * The count lives inside the bottom-aligned plot, not at the
                   * column level. At the column level it floated at the top of
                   * the card, so a short bar and its number were separated by
                   * most of the chart's height and the reader could not tell
                   * which number belonged to which bar.
                   */}
                  <div className="bar-stack">
                    <span className="bar-num">{total || ''}</span>
                    {d.cash > 0 ? (
                      <div
                        className="bar-fill alt"
                        title={`ক্যাশবক্স ${d.cash}`}
                        style={{ height: Math.max(MIN_BAR_PX, (d.cash / peak) * fillMax) }}
                      />
                    ) : null}
                    {d.tx > 0 ? (
                      <div
                        className="bar-fill"
                        title={`লেনদেন ${d.tx}`}
                        style={{ height: Math.max(MIN_BAR_PX, (d.tx / peak) * fillMax) }}
                      />
                    ) : null}
                    {total === 0 ? (
                      <div className="bar-fill zero" style={{ height: MIN_BAR_PX }} />
                    ) : null}
                  </div>
                  <span className="bar-day">{d.label}</span>
                </div>
              );
            })}
          </div>
          <p className="muted" style={{ fontSize: 12, margin: '10px 0 0' }}>
            সর্বশেষ {txItems.length} লেনদেন ও {cashItems.length} ক্যাশ এন্ট্রির ভিত্তিতে আঁকা।
          </p>
        </div>
      </div>

      {/* ---- what needs a decision ------------------------------------- */}
      <div className="dash-2col">
        <div className="card">
          <div className="card-head">
            <h2>অপেক্ষমাণ ডিপোজিট</h2>
            {deposits?.pending?.count ? (
              <span className="chip gold">
                {deposits.pending.count} টি · {deposits.pending.totalDisplay}
              </span>
            ) : null}
            <span className="grow" />
            <Link href="/admin/deposits" className="btn-link">
              সব →
            </Link>
          </div>
          {deposits?.items?.length ? (
            <div className="mini-list">
              {deposits.items.map((d) => (
                <div className="mini-row" key={d.id}>
                  <Who name={d.userName} sub={d.userPhone} />
                  <span className="grow" />
                  <div style={{ textAlign: 'right', flex: '0 0 auto' }}>
                    <div className="t">{d.amountDisplay}</div>
                    <div className="s">
                      {d.senderNumberDisplay} · {d.trxId}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <Empty label="কোনো অপেক্ষমাণ ডিপোজিট নেই" />
          )}
        </div>

        <div className="card">
          <div className="card-head">
            <h2>স্টক কম</h2>
            <span className="grow" />
            <Link href="/admin/stock" className="btn-link">
              সব →
            </Link>
          </div>
          {lowStock.length ? (
            <div className="mini-list">
              {lowStock.map((s) => (
                <div className="mini-row" key={s.id}>
                  <div className="grow">
                    <div className="t">{s.name}</div>
                    <div className="s">
                      {s.ownerName} · {s.unit}
                    </div>
                  </div>
                  <span className="chip red">{s.quantityLabel}</span>
                </div>
              ))}
            </div>
          ) : (
            <Empty label="কোনো আইটেমের স্টক কম নয়" />
          )}
        </div>
      </div>

      {/* ---- newest activity ------------------------------------------- */}
      <div className="card" style={{ marginTop: 16 }}>
        <div className="card-head">
          <h2>সর্বশেষ লেনদেন</h2>
          <span className="grow" />
          <Link href="/admin/transactions" className="btn-link">
            সব লেনদেন →
          </Link>
        </div>
        {txItems.length ? (
          <>
            <div className="table-wrap">
              <table className="data">
                <thead>
                  <tr>
                    <th>তারিখ</th>
                    <th>ধরন</th>
                    <th>কাস্টমার</th>
                    <th>অ্যাকাউন্ট</th>
                    <th className="num">পরিমাণ</th>
                  </tr>
                </thead>
                <tbody>
                  {txItems.slice(0, 8).map((t) => (
                    <tr key={t.id}>
                      <td className="muted">{t.dateDisplay}</td>
                      <td>
                        <KindChip kind={t.kind} />
                      </td>
                      <td>{t.customerName}</td>
                      <td>
                        <Who name={t.ownerName} sub={t.ownerPhone} />
                      </td>
                      <td className="num">{t.amountDisplay}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {sampleNote(stats.transactions.total, txItems.length) ? (
              <div className="muted" style={{ fontSize: 12, padding: '8px 16px' }}>
                {sampleNote(stats.transactions.total, txItems.length)}
              </div>
            ) : null}
          </>
        ) : (
          <Empty label="এখনো কোনো লেনদেন নেই" />
        )}
      </div>

      <div className="card">
        <div className="card-head">
          <h2>সর্বশেষ ক্যাশবক্স</h2>
          <span className="grow" />
          <Link href="/admin/cashbox" className="btn-link">
            সব এন্ট্রি →
          </Link>
        </div>
        {cashItems.length ? (
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th>তারিখ</th>
                  <th>ধরন</th>
                  <th>বিবরণ</th>
                  <th>অ্যাকাউন্ট</th>
                  <th className="num">পরিমাণ</th>
                </tr>
              </thead>
              <tbody>
                {cashItems.slice(0, 8).map((c) => (
                  <tr key={c.id}>
                    <td className="muted">{c.dateDisplay}</td>
                    <td>
                      <KindChip kind={c.kind} />
                    </td>
                    <td className="muted">{c.description || '—'}</td>
                    <td>
                      <Who name={c.ownerName} sub={c.ownerPhone} />
                    </td>
                    <td className="num">
                      <span className={c.direction === 'in' ? 'pill-pabo' : 'pill-debo'}>
                        {c.amountDisplay}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty label="এখনো কোনো ক্যাশ এন্ট্রি নেই" />
        )}
      </div>

      {/* ---- accounts and kind breakdown ------------------------------- */}
      <div className="dash-2col">
        <div className="card">
          <div className="card-head">
            <h2>শীর্ষ অ্যাকাউন্ট</h2>
            <span className="grow" />
            <Link href="/admin/users" className="btn-link">
              সব ব্যবহারকারী →
            </Link>
          </div>
          {topAccounts.length ? (
            <div className="table-wrap">
              <table className="data">
                <thead>
                  <tr>
                    <th>অ্যাকাউন্ট</th>
                    <th className="num">লেনদেন</th>
                    <th className="num">মোট</th>
                  </tr>
                </thead>
                <tbody>
                  {topAccounts.map((u) => (
                    <tr key={u.id}>
                      <td>
                        <Link href={`/admin/users/${u.id}`}>
                          <Who name={u.name} sub={u.phone} photoUrl={u.photoUrl} />
                        </Link>
                      </td>
                      <td className="num">{u.transactionCount}</td>
                      <td className="num">{u.transactionTotalDisplay}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty label="কোনো অ্যাকাউন্ট নেই" />
          )}
        </div>

        <div className="card">
          <div className="card-head">
            <h2>ধরন অনুযায়ী লেনদেন</h2>
            {TX_KINDS.some((k) => implausible(stats.transactions.byKind[k]?.total)) ? (
              <span
                className="chip red"
                title="কিছু রেকর্ডের পরিমাণ অস্বাভাবিক বড়, তাই ওই ধরনের মোট দেখানো হচ্ছে না"
              >
                মোটে সন্দেহজনক রেকর্ড
              </span>
            ) : null}
            <span className="grow" />
            <Link href="/admin/transactions" className="btn-link">
              সব →
            </Link>
          </div>
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th>ধরন</th>
                  <th className="num">সংখ্যা</th>
                  <th className="num">মোট</th>
                </tr>
              </thead>
              <tbody>
                {TX_KINDS.map((k) => {
                  const row = stats.transactions.byKind[k];
                  return (
                    <tr key={k}>
                      <td>{KIND_BN[k] || k}</td>
                      <td className="num">{row?.count ?? 0}</td>
                      <td className={implausible(row?.total) ? 'num bad' : 'num'}>
                        {money(row?.total)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div className="card" style={{ marginTop: 16 }}>
        <div className="card-head">
          <h2>ধরন অনুযায়ী ক্যাশবক্স</h2>
          <span className="grow" />
          <Link href="/admin/cashbox" className="btn-link">
            সব →
          </Link>
        </div>
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>ধরন</th>
                <th className="num">সংখ্যা</th>
                <th className="num">মোট</th>
              </tr>
            </thead>
            <tbody>
              {CASH_KINDS.map((k) => {
                const row = stats.cashbox.byKind[k];
                return (
                  <tr key={k}>
                    <td>{KIND_BN[k] || k}</td>
                    <td className="num">{row?.count ?? 0}</td>
                    <td className="num">{money(row?.total)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* ---- API coverage ---------------------------------------------- */}
      <div className="card" style={{ marginTop: 16 }}>
        <div className="card-head">
          <h2>সব ডেটা — এক নজরে</h2>
          <span className="grow" />
          <span className="chip gray">{endpoints?.count ?? '—'} এন্ডপয়েন্ট</span>
          <Link href="/admin/endpoints" className="btn-link">
            API তালিকা →
          </Link>
        </div>
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>এন্ডপয়েন্ট</th>
                <th>বিবরণ</th>
                <th className="num">রেকর্ড</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {coverage.map((row) => (
                <tr key={row.path}>
                  <td>
                    <span className="ep-path-mini">{row.path}</span>
                  </td>
                  <td>{row.label}</td>
                  <td className="num">
                    {row.count === undefined ? '—' : row.count.toLocaleString('en-IN')}
                  </td>
                  <td style={{ textAlign: 'right' }}>
                    <Link href={row.href} className="btn-link">
                      খুলুন →
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
