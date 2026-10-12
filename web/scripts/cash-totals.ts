import './env';

/**
 * Invariant: a cash report's totals must equal the sum of the rows it ships.
 *
 *   npm run cash-totals      (server must already be up on :4000)
 *
 * `scripts/smoke.ts` already pins the arithmetic *between* the totals — that
 * `totalIn - totalOut` is the balance, that the day balance is বর্তমান ক্যাশ,
 * that the month balance plus the owner block is the box. All of that can hold
 * while the totals themselves are simply wrong: it is a closed system of
 * equations, so a single bad figure propagates and every relationship still
 * balances.
 *
 * That is precisely how a report can show ১৫,৭৪৪.০০ in the দিলাম column while
 * the rows above it add up to ১৫,৬৪৪.০০ — the header and the table disagree,
 * and nothing in the existing suite looks at both. The user cannot reconcile
 * the screen by hand either: both numbers look equally authoritative.
 *
 * So this walks the *rows* as the source of truth and demands the totals be
 * their sum, on both tabs, then repeats the check against the ক্যাশবক্স
 * dashboard's per-kind rows — a second, independently-assembled view of the
 * same drawer.
 *
 * Non-vacuity: a report whose totals were hard-coded, or computed from a
 * different window than the rows it renders, would pass a self-consistency
 * check on a quiet day. Three movements of known size are therefore posted
 * first and every total is required to move by exactly that much — which is
 * the only way to tell a live total from one that merely agrees with itself.
 *
 * Everything it creates is deleted again, and বর্তমান ক্যাশ is compared before
 * and after so a leak fails the run.
 */

const BASE = process.env.SMOKE_BASE || 'http://127.0.0.1:4000';
const USER_PHONE = process.env.SMOKE_PHONE || '+8801706617723';
const USER_PASSWORD = process.env.SMOKE_PASSWORD || '123456';

let pass = 0;
let fail = 0;
const failures: string[] = [];

function check(name: string, ok: boolean, detail = '') {
  if (ok) {
    pass += 1;
    console.log(`  \u2713 ${name}`);
  } else {
    fail += 1;
    failures.push(name);
    console.log(`  \u2717 ${name}${detail ? `  — ${detail}` : ''}`);
  }
}

const section = (t: string) => console.log(`\n${t}`);

async function req(
  method: string,
  path: string,
  opts: { body?: unknown; token?: string | null } = {},
): Promise<any> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (opts.body !== undefined) headers['Content-Type'] = 'application/json';
  if (opts.token) headers.Authorization = `Bearer ${opts.token}`;

  const res = await fetch(BASE + path, {
    method,
    headers,
    body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
    redirect: 'manual',
  });

  const text = await res.text();
  try {
    return JSON.parse(text);
  } catch {
    return { __status: res.status, __text: text };
  }
}

const near = (a: number, b: number) => Math.abs(a - b) < 0.005;

/** Mirror of lib/bengali.ts `amount()` — 1234.5 -> "১,২৩৪.৫০", sign dropped. */
function amountBn(n: number | null | undefined): string {
  const digits = '০১২৩৪৫৬৭৮৯';
  const [whole, frac] = Math.abs(Number(n || 0)).toFixed(2).split('.');
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${grouped}.${frac}`.replace(/[0-9]/g, (d) => digits[Number(d)]);
}

/** Mirror of lib/bengali.ts `signedMoney()` — the sign is part of the string. */
function signedBn(n: number): string {
  return `${n < -0.004 ? '-' : ''}${amountBn(n)}`;
}

interface ReportRow {
  key: string;
  label: string;
  tone: 'in' | 'out';
  amount: { raw: number; display: string };
}

interface ReportView {
  period: 'day' | 'month';
  periodKey: string;
  periodLabel: string;
  canPrev: boolean;
  canNext: boolean;
  rows: ReportRow[];
  totalIn: { raw: number; display: string };
  totalOut: { raw: number; display: string };
  balance: { raw: number; display: string; negative: boolean };
  owner: {
    gave: { raw: number; display: string };
    took: { raw: number; display: string };
    balance: { raw: number; display: string; negative: boolean };
  };
}

/**
 * Which column each row belongs in. The reference never moves a row, so this is
 * fixed — and worth asserting, because the client once read a `tone` field
 * against values it could never take (`"in"` on a row the server had toned
 * `pabo`), which rendered every row into the wrong column and still looked
 * plausible. `tone` is also what this file's own sums are grouped by, so a row
 * on the wrong side would silently corrupt both totals at once.
 */
const EXPECTED_TONE: Record<string, 'in' | 'out'> = {
  opening: 'in',
  cash_sale: 'in',
  received: 'in',
  owner_in: 'in',
  cash_purchase: 'out',
  paid: 'out',
  expense: 'out',
  owner_out: 'out',
};

const rowOf = (view: ReportView, key: string): ReportRow | undefined =>
  view.rows.find((r) => r.key === key);

const rawOf = (view: ReportView, key: string): number => rowOf(view, key)?.amount.raw ?? 0;

const sumTone = (view: ReportView, tone: 'in' | 'out'): number =>
  view.rows.filter((r) => r.tone === tone).reduce((s, r) => s + r.amount.raw, 0);

/** The rows are the source of truth; the totals must be their sum. */
function auditRowsAddUp(name: string, view: ReportView) {
  const inSum = sumTone(view, 'in');
  const outSum = sumTone(view, 'out');

  console.log(
    `     ${String(view.rows.length).padStart(2)} rows  ` +
      `পেলাম ${view.totalIn.display.padEnd(14)} দিলাম ${view.totalOut.display.padEnd(14)} ` +
      `ব্যালেন্স ${view.balance.display}`,
  );
  console.log(
    `     summed      ` +
      `পেলাম ${amountBn(inSum).padEnd(14)} দিলাম ${amountBn(outSum).padEnd(14)} ` +
      `ব্যালেন্স ${signedBn(view.totalIn.raw - view.totalOut.raw)}`,
  );

  check(
    `[${name}] পেলাম total equals the sum of its own "in" rows`,
    near(view.totalIn.raw, inSum),
    `total=${view.totalIn.raw} rows=${inSum}`,
  );
  check(
    `[${name}] দিলাম total equals the sum of its own "out" rows`,
    near(view.totalOut.raw, outSum),
    `total=${view.totalOut.raw} rows=${outSum}`,
  );
  check(
    `[${name}] the balance is পেলাম minus দিলাম`,
    near(view.balance.raw, view.totalIn.raw - view.totalOut.raw),
    `${view.totalIn.raw} - ${view.totalOut.raw} = ${view.balance.raw}`,
  );

  // A display that does not format its own raw is the same defect one layer
  // down: the screen renders a string while every total is checked on the
  // number, so the two can drift apart and only the screenshot shows it.
  const mislabelled = view.rows
    .filter((r) => r.amount.display !== amountBn(r.amount.raw))
    .map((r) => `${r.key}: ${r.amount.display} != ${amountBn(r.amount.raw)}`);
  check(
    `[${name}] every row's display formats its own raw`,
    mislabelled.length === 0,
    mislabelled.join('; '),
  );
  check(
    `[${name}] the three headline figures format their own raw`,
    view.totalIn.display === amountBn(view.totalIn.raw) &&
      view.totalOut.display === amountBn(view.totalOut.raw) &&
      view.balance.display === signedBn(view.balance.raw) &&
      view.balance.negative === (view.balance.raw < -0.004),
    `${view.totalIn.display} / ${view.totalOut.display} / ${view.balance.display}`,
  );

  const misToned = view.rows
    .filter((r) => EXPECTED_TONE[r.key] && r.tone !== EXPECTED_TONE[r.key])
    .map((r) => `${r.key}: ${r.tone} (want ${EXPECTED_TONE[r.key]})`);
  check(`[${name}] every row sits in the column its kind belongs to`, misToned.length === 0,
    misToned.join('; '));

  // The two columns must partition the table — a row in neither (or in both)
  // would make the totals and the visible table disagree by exactly that row.
  check(
    `[${name}] পেলাম + দিলাম covers every row exactly once`,
    view.rows.every((r) => r.tone === 'in' || r.tone === 'out') &&
      view.rows.length === view.rows.filter((r) => EXPECTED_TONE[r.key]).length,
    `${view.rows.length} rows, ${view.rows.filter((r) => EXPECTED_TONE[r.key]).length} known`,
  );
}

async function main() {
  console.log(`\nTallyKhata cash-report totals`);
  console.log(`target: ${BASE}\n`);

  const login = await req('POST', '/api/auth/login', {
    body: { phone: USER_PHONE, password: USER_PASSWORD },
  });
  const token: string = login?.token;
  if (!token) {
    console.error('  could not log in — is the server up and seeded?');
    process.exit(1);
  }

  const readDay = async (): Promise<ReportView> =>
    req('GET', '/api/reports/cash?period=day', { token });
  const readMonth = async (): Promise<ReportView> =>
    req('GET', '/api/reports/cash?period=month', { token });
  const readBox = async () => req('GET', '/api/cashbox', { token });

  const day0 = await readDay();
  const month0 = await readMonth();
  const box0 = await readBox();

  // ---- 1. the rows add up to the totals ---------------------------------
  section('Rows vs totals');
  auditRowsAddUp('day', day0);
  auditRowsAddUp('month', month0);

  // ---- 2. the same drawer, assembled a second way ------------------------
  //
  // The ক্যাশবক্স dashboard builds its five rows from a different entry point
  // (`cashboxDashboard`) than the report's table does. When the two disagree,
  // the ক্যাশবক্স screen and the ক্যাশ রিপোর্ট screen show different money for
  // the same day, and neither is obviously the wrong one.
  section('The dashboard agrees, row by row');

  const todayKey = (() => {
    const d = new Date();
    const p = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  })();
  check(
    'the un-keyed day report opened on today',
    day0.periodKey === todayKey,
    `report=${day0.periodKey} today=${todayKey}`,
  );

  const opening0 = rawOf(day0, 'opening');
  check(
    "the day report's পেলাম, less the opening, is the dashboard's today-in",
    near(day0.totalIn.raw - opening0, box0.todayIn.raw),
    `report=${day0.totalIn.raw} - ${opening0} vs dashboard=${box0.todayIn.raw}`,
  );
  check(
    "the day report's দিলাম is the dashboard's today-out",
    near(day0.totalOut.raw, box0.todayOut.raw),
    `report=${day0.totalOut.raw} vs dashboard=${box0.todayOut.raw}`,
  );
  check(
    "the day report's balance is the dashboard's বর্তমান ক্যাশ",
    near(day0.balance.raw, box0.currentCash.raw),
    `report=${day0.balance.raw} vs dashboard=${box0.currentCash.raw}`,
  );

  for (const r of box0.rows as { key: string; amountRaw: number; amountDisplay: string }[]) {
    const mine = rowOf(day0, r.key);
    if (!mine) {
      check(`the dashboard row ${r.key} also exists in the report`, false, 'missing from rows');
      continue;
    }
    check(
      `the ${r.key} row is the same number on both screens`,
      near(mine.amount.raw, r.amountRaw) && mine.amount.display === r.amountDisplay,
      `report=${mine.amount.display} dashboard=${r.amountDisplay}`,
    );
  }

  // The owner block is the report's own summary of the same two rows, so it
  // must not be computed from a different window than the rows beside it.
  check(
    "the day report's owner block is its own মালিক দিল / মালিক নিল rows",
    near(day0.owner.gave.raw, rawOf(day0, 'owner_in')) &&
      near(day0.owner.took.raw, rawOf(day0, 'owner_out')),
    `block=${day0.owner.gave.raw}/${day0.owner.took.raw} rows=${rawOf(day0, 'owner_in')}/${rawOf(day0, 'owner_out')}`,
  );
  check(
    "the month table carries no owner rows",
    !rowOf(month0, 'owner_in') && !rowOf(month0, 'owner_out'),
    month0.rows.map((r) => r.key).join(','),
  );

  // ---- 3. the totals are live, not self-consistent ----------------------
  //
  // Three movements of known size, chosen to land in three different rows and
  // on both sides of the table.
  section('The totals track the data');

  const SEED = [
    { kind: 'cash_sale', amount: 500, description: 'স্বয়ংক্রিয় পরীক্ষা বেচা' },
    { kind: 'expense', amount: 300, description: 'স্বয়ংক্রিয় পরীক্ষা খরচ' },
    { kind: 'owner_in', amount: 1200, description: 'স্বয়ংক্রিয় পরীক্ষা মালিক দিল' },
  ];

  const seeded: string[] = [];
  for (const s of SEED) {
    const r = await req('POST', '/api/cashbox/entries', { token, body: s });
    if (r?.entry?.id) seeded.push(String(r.entry.id));
  }
  check(`seeded ${SEED.length} cash movements`, seeded.length === SEED.length,
    `got ${seeded.length}`);

  const day1 = await readDay();
  const month1 = await readMonth();
  const box1 = await readBox();

  // 500 in + 1200 in = 1700 in; 300 out.
  check(
    'পেলাম moved by exactly the money that came in',
    near(day1.totalIn.raw - day0.totalIn.raw, 1700),
    `${day0.totalIn.raw} -> ${day1.totalIn.raw}`,
  );
  check(
    'দিলাম moved by exactly the money that went out',
    near(day1.totalOut.raw - day0.totalOut.raw, 300),
    `${day0.totalOut.raw} -> ${day1.totalOut.raw}`,
  );
  check(
    'the balance moved by the net',
    near(day1.balance.raw - day0.balance.raw, 1400),
    `${day0.balance.raw} -> ${day1.balance.raw}`,
  );

  for (const s of SEED) {
    check(
      `the ${s.kind} row grew by exactly ${s.amount}`,
      near(rawOf(day1, s.kind) - rawOf(day0, s.kind), s.amount),
      `${rawOf(day0, s.kind)} -> ${rawOf(day1, s.kind)}`,
    );
  }

  // And the invariant has to survive the change, not merely hold on the
  // seeded data the run happened to find.
  console.log('');
  auditRowsAddUp('day (after seeding)', day1);
  auditRowsAddUp('month (after seeding)', month1);

  const boxMismatch = (box1.rows as { key: string; amountRaw: number }[])
    .filter((r) => {
      const mine = rowOf(day1, r.key);
      return mine ? !near(mine.amount.raw, r.amountRaw) : true;
    })
    .map((r) => `${r.key}: report=${rowOf(day1, r.key)?.amount.raw} dashboard=${r.amountRaw}`);
  check(
    'the dashboard still agrees row by row after the writes',
    boxMismatch.length === 0,
    boxMismatch.join('; '),
  );
  check(
    'the dashboard balance is still the day report balance',
    near(day1.balance.raw, box1.currentCash.raw),
    `${day1.balance.raw} vs ${box1.currentCash.raw}`,
  );

  // ---- 4. cleanup --------------------------------------------------------
  section('Cleanup');
  for (const id of seeded) {
    await req('DELETE', `/api/cashbox/entries/${id}`, { token });
  }

  const box2 = await readBox();
  check(
    'the drawer is back where it started',
    near(box2.currentCash.raw, box0.currentCash.raw),
    `${box2.currentCash.raw} vs ${box0.currentCash.raw}`,
  );

  const day2 = await readDay();
  check(
    'and so is the day report',
    near(day2.totalIn.raw, day0.totalIn.raw) && near(day2.totalOut.raw, day0.totalOut.raw),
    `in ${day0.totalIn.raw} -> ${day2.totalIn.raw}, out ${day0.totalOut.raw} -> ${day2.totalOut.raw}`,
  );

  // ---- summary -----------------------------------------------------------
  console.log('\n' + '─'.repeat(52));
  console.log(`  passed: ${pass}`);
  console.log(`  failed: ${fail}`);
  if (fail) {
    console.log('\n  failures:');
    failures.forEach((f) => console.log(`    · ${f}`));
  }
  console.log('─'.repeat(52) + '\n');

  process.exit(fail ? 1 : 0);
}

main().catch((err) => {
  console.error('\n[cash-totals] crashed:', err);
  process.exit(1);
});
