import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

import type * as T from '../src/api/types.ts';
import { createDb, DAY, defaultRules, HOUR, PLATFORM, type Db } from '../src/api/mock/db.ts';
import { handle, routeList, signals } from '../src/api/mock/server.ts';
import { amount, bps, fromMicros, micros, nxcFor, short, toMicros, ONE } from '../src/lib/money.ts';

const NOW = Date.parse('2026-12-30T11:00:00Z');
const get = <X>(db: Db, path: string) => handle(db, 'GET', `/v1/admin/${path}`) as X;
const post = (db: Db, path: string, body: unknown) => handle(db, 'POST', `/v1/admin/${path}`, body);
const all = <X>(db: Db, path: string): X[] => {
  const list: X[] = [];
  for (let page = 1; ; page++) {
    const p = get<T.Page<X>>(db, `${path}${path.includes('?') ? '&' : '?'}page=${page}`);
    list.push(...p.items);
    if (list.length >= p.total || p.items.length === 0) return list;
  }
};
const fails = (code: string, run: () => unknown) => assert.throws(run, (e: { code?: string }) => e.code === code);
const booksBalance = (db: Db) => {
  assert.equal([...db.balances.values()].reduce((a, b) => a + b, 0), 0);
  const fromEntries = new Map<string, number>();
  for (const t of db.txns) for (const e of t.entries) fromEntries.set(e.account, (fromEntries.get(e.account) ?? 0) + e.amount);
  for (const [account, balance] of db.balances) assert.equal(fromEntries.get(account) ?? 0, balance, account);
};

test('money is exact and never rounded', () => {
  assert.equal(toMicros('0.00005'), 50);
  assert.equal(toMicros('2'), 2 * ONE);
  for (const wrong of ['', '-1', '1.2345678', '1.', '.5', '1e3', 'abc', '1,000']) assert.equal(toMicros(wrong), null, wrong);
  for (const text of ['0.00005', '12.5', '1000', '-3.25']) assert.equal(fromMicros(micros(text)), text);
  assert.equal(amount('1234.5'), '1,234.50');
  assert.equal(amount('0.00005'), '0.00005');
  assert.equal(short('0.00005'), '0.00005');
  assert.equal(short('330.456'), '330.46');
});

test('the vault’s challenge example: US$10 entry, US$1 ads, 70%, full at view 143', () => {
  const each = bps(ONE, defaultRules.challenge_ad_share_bps);
  const target = 10 * ONE * defaultRules.challenge_multiplier;
  assert.equal(142 * each, 99.4 * ONE);
  assert.equal(Math.ceil(target / each), 143);
  assert.equal(Math.ceil(target / bps(2000, 7000)), 71_429);
});

test('sample data keeps the books balanced and shows every state', () => {
  const db = createDb(NOW);
  booksBalance(db);
  const has = <X>(list: X[], want: X[]) => want.forEach((w) => assert.ok(list.includes(w), `nothing is ${w}`));
  has(db.applications.map((a) => `${a.plan} ${a.status}`), ['personal', 'business'].flatMap((p) => ['pending', 'approved', 'rejected'].map((s) => `${p} ${s}`)));
  has([...db.challenges.values()].map((c) => c.status), ['active', 'paid']);
  has(db.creatorAds.map((a) => a.status), ['pending', 'published']);
  has(db.payouts.map((p) => p.status), ['pending', 'paid', 'rejected']);
  has([...db.users.values()].map((u) => u.status), ['active', 'suspended', 'banned']);
  for (const p of db.posts.values()) assert.ok(p.at <= NOW && p.at >= db.users.get(p.author)!.at);
});

test('upgrades in the sample data follow the rules', () => {
  const db = createDb(NOW);
  for (const a of db.applications) {
    const joined = [...db.users.values()].filter((u) => u.referredBy === a.user && u.at <= a.at).length;
    assert.ok(joined >= defaultRules.min_direct_referrals, `${a.plan} with ${joined} referrals`);
  }
  for (const c of db.challenges.values()) {
    assert.equal(c.target, c.entry * 10);
    assert.equal(c.status === 'paid', c.funded === c.target);
    assert.equal(db.balance(c.pool), c.status === 'paid' ? 0 : c.funded);
  }
});

test('nobody is paid twice for one view, or for their own post', () => {
  const db = createDb(NOW);
  assert.equal(new Set(db.views.map((v) => v.post + v.viewer)).size, db.views.length);
  for (const v of db.views) assert.notEqual(db.posts.get(v.post)!.author, v.viewer);
});

test('every list route answers, and pages hold every row exactly once', () => {
  const db = createDb(NOW);
  for (const path of ['users', 'applications?plan=personal', 'applications?plan=business', 'referrals', 'rewards?kind=referral_reward', 'posts', 'posts?state=reported', 'posts?state=removed', 'challenges', 'creator-ads', 'channels', 'transactions', 'transactions?type=commissions', 'transactions?coin=nxc', 'deposits', 'deposits?status=rejected', 'payouts']) {
    const { total } = get<T.Page<unknown>>(db, path);
    const rows = all<{ id?: string }>(db, path);
    assert.ok(total > 0, `${path} is empty`);
    assert.equal(rows.length, total, path);
    if (rows[0]?.id) assert.equal(new Set(rows.map((r) => r.id)).size, total, path);
  }
});

test('overview totals match the detail screens', () => {
  const db = createDb(NOW);
  const o = get<T.Overview>(db, 'overview?days=30');
  assert.equal(o.series.length, 30);
  assert.equal(o.series.reduce((n, d) => n + d.signups, 0), o.users.new);
  assert.equal(o.series.reduce((n, d) => n + d.views, 0), o.views.count);
  assert.equal(o.users.total, get<T.Page<unknown>>(db, 'users').total);
  const income = (label: string) => o.income.find((i) => i.label === label)!.amount;
  assert.equal(income('ad_revenue'), get<T.AdSummary>(db, 'ads?days=30').network_revenue);
  for (const kind of ['referral_reward', 'post_reward']) {
    const r = get<T.Rewards>(db, `rewards?kind=${kind}&days=30`);
    assert.equal(o.shared.find((s) => s.label === kind)!.amount, r.total_paid);
    assert.equal(micros(r.total_paid), r.activities * 50);
  }
  const queue = Object.fromEntries(get<{ queues: T.Queue[] }>(db, 'queues').queues.map((q) => [q.key, q.count]));
  assert.equal(queue.kyc, get<T.Page<unknown>>(db, 'applications?plan=personal&status=pending').total);
  assert.equal(queue.business, get<T.Page<unknown>>(db, 'applications?plan=business&status=pending').total);
  assert.equal(queue.reports, get<T.Page<unknown>>(db, 'posts?state=reported').total);
  assert.equal(queue.withdrawals, get<T.Page<unknown>>(db, 'payouts?status=pending').total);
  assert.equal(queue.deposits, get<T.Page<unknown>>(db, 'deposits?status=pending').total);
});

test('referral commission and content earnings never mix', () => {
  const db = createDb(NOW);
  const commissions = all<T.Entry>(db, 'transactions?type=commissions');
  const content = all<T.Entry>(db, 'transactions?type=content');
  assert.ok(commissions.length && commissions.every((e) => e.label === 'referral_reward'));
  assert.ok(content.length && content.every((e) => e.label === 'post_reward' && e.person?.plan === 'business'));
});

test('approving and rejecting an application', () => {
  const db = createDb(NOW);
  const [first, second] = get<T.Page<T.Application>>(db, 'applications?plan=personal&status=pending').items;
  post(db, `applications/${first!.id}/review`, { decision: 'approve' });
  assert.equal(get<T.UserDetail>(db, `users/${first!.person.id}`).plan, 'personal');
  fails('already_done', () => post(db, `applications/${first!.id}/review`, { decision: 'approve' }));
  fails('invalid', () => post(db, `applications/${second!.id}/review`, { decision: 'reject', note: ' ' }));
  post(db, `applications/${second!.id}/review`, { decision: 'reject', note: 'The photo is blurred.' });
  const after = get<T.UserDetail>(db, `users/${second!.person.id}`);
  assert.equal(after.plan, 'free');
  assert.equal(after.verification, 'rejected');
  assert.equal(db.actions[0]!.note, 'The photo is blurred.');
  booksBalance(db);
});

test('refusing a withdrawal gives the money back once', () => {
  const db = createDb(NOW);
  const row = get<T.Page<T.Payout>>(db, 'payouts?status=pending').items[0]!;
  const before = db.balance(row.person.id);
  fails('invalid', () => post(db, `payouts/${row.id}/review`, { decision: 'reject' }));
  assert.equal(db.balance(row.person.id), before);
  post(db, `payouts/${row.id}/review`, { decision: 'reject', note: 'Wrong network.' });
  assert.equal(db.balance(row.person.id), before + micros(row.amount));
  fails('already_done', () => post(db, `payouts/${row.id}/review`, { decision: 'reject', note: 'Wrong network.' }));
  booksBalance(db);
});

test('a deposit reaches the right wallet once, and only when approved', () => {
  const db = createDb(NOW);
  for (const coin of ['nxd', 'nxc'] as const) {
    const [first, second] = get<T.Page<T.Deposit>>(db, `deposits?status=pending&coin=${coin}`).items;
    const wallets = () => { const u = get<T.UserDetail>(db, `users/${first!.person.id}`); return { nxd: micros(u.balance), nxc: micros(u.nxc) }; };
    const before = wallets();
    post(db, `deposits/${first!.id}/review`, { decision: 'approve' });
    assert.deepEqual(wallets(), { ...before, [coin]: before[coin] + micros(first!.amount) });
    fails('already_done', () => post(db, `deposits/${first!.id}/review`, { decision: 'reject', note: 'Too late now' }));
    fails('invalid', () => post(db, `deposits/${second!.id}/review`, { decision: 'reject', note: '' }));
    post(db, `deposits/${second!.id}/review`, { decision: 'reject', note: 'The photo can’t be read' });
    assert.equal(get<T.DepositDetail>(db, `deposits/${second!.id}`).review_note, 'The photo can’t be read');
  }
  booksBalance(db);
});

test('the NxC price is exact, and two admins cannot change it at once', () => {
  // The same cases as the API's TestNxCForDollars.
  for (const [dollars, price, want] of [['10', '1', '10'], ['10', '0.25', '40'], ['10', '4', '2.5'], ['10', '3', '3.333334'], ['100', '0.000001', '100000000']] as const) {
    assert.equal(fromMicros(nxcFor(micros(dollars), micros(price))), want);
  }
  const db = createDb(NOW);
  const put = (price: string, seen: string) => handle(db, 'PUT', '/v1/admin/coins/price', { price, seen });
  put('0.25', '1');
  assert.equal(get<T.Coins>(db, 'coins').nxc_price, '0.25');
  fails('already_done', () => put('0.5', '1'));
  for (const wrong of ['0', '-1', 'x', '1000001', '0.25']) fails('invalid', () => put(wrong, '0.25'));
});

test('places to pay can be added and removed', () => {
  const db = createDb(NOW);
  const list = () => get<T.Coins>(db, 'coins').options.map((o) => o.label);
  const before = list();
  fails('invalid', () => post(db, 'payment-options', { coin: 'nxd', label: 'Bank', account_name: 'Me', address: ' ' }));
  post(db, 'payment-options', { coin: 'nxd', label: 'Bank', account_name: 'Me', address: '1' });
  assert.deepEqual(list(), [...before, 'Bank']);
  const id = get<T.Coins>(db, 'coins').options.at(-1)!.id;
  post(db, `payment-options/${id}/remove`, {});
  fails('not_found', () => post(db, `payment-options/${id}/remove`, {}));
  assert.deepEqual(list(), before);
});

test('NxD and NxC are never mixed', () => {
  const db = createDb(NOW);
  const f = get<T.Finance>(db, 'finance?days=120');
  assert.ok(f.balanced && micros(f.nxc.platform) > 0);
  assert.equal(get<T.Challenges>(db, 'challenges').entries_nxc, f.nxc.platform);
  assert.ok(all<T.Entry>(db, 'transactions?type=challenges&coin=nxc').every((e) => e.label === 'challenge_entry' && e.coin === 'nxc'));
  for (const t of db.txns.slice(-400)) assert.equal(new Set(get<T.Transaction>(db, `transactions/${t.id}`).entries.map((e) => e.coin)).size, 1);
});

test('suspending, restoring, removing and keeping', () => {
  const db = createDb(NOW);
  const user = get<T.Page<T.UserRow>>(db, 'users?status=active').items[0]!;
  fails('invalid', () => post(db, `users/${user.id}/status`, { status: 'banned', reason: '' }));
  post(db, `users/${user.id}/status`, { status: 'suspended', reason: 'Spamming people.' });
  assert.equal(get<T.UserDetail>(db, `users/${user.id}`).status_reason, 'Spamming people.');
  post(db, `users/${user.id}/status`, { status: 'active' });
  assert.equal(get<T.UserDetail>(db, `users/${user.id}`).status, 'active');

  const [a, b] = get<T.Page<T.PostRow>>(db, 'posts?state=reported').items;
  post(db, `posts/${a!.id}/remove`, { reason: 'This is a scam.' });
  post(db, `posts/${b!.id}/dismiss-reports`, {});
  assert.equal(get<T.PostDetail>(db, `posts/${a!.id}`).reports.every((r) => r.status === 'upheld'), true);
  assert.equal(get<T.PostDetail>(db, `posts/${b!.id}`).removed_at, null);
  post(db, `posts/${a!.id}/restore`, {});
  assert.equal(get<T.PostDetail>(db, `posts/${a!.id}`).removed_at, null);
});

test('settings refuse values that make no sense, and change who earns today', () => {
  const db = createDb(NOW);
  const s = get<T.Settings>(db, 'settings');
  const save = (rules: Partial<T.Rules>, drafts: Partial<T.DraftRules> = {}) => handle(db, 'PUT', '/v1/admin/settings', { rules: { ...s.rules, ...rules }, drafts: { ...s.drafts, ...drafts }, seen: get<T.Settings>(db, 'settings').updated_at }) as T.Settings;
  for (const wrong of [{ referral_reward: '-1' }, { application_fee: 'two' }, { channel_fee_bps: 10_001 }, { sourced_ad_fee_bps: 12.5 }, { watch_seconds: 0 }, { challenge_min_entry: '200' }, { challenge_multiplier: 1.5 }]) fails('invalid', () => save(wrong));
  assert.deepEqual(get<T.Settings>(db, 'settings').rules, s.rules);
  const earning = () => all<T.Referrer>(db, 'referrals?state=open').length;
  const before = earning();
  assert.equal(save({ sourced_ad_fee_bps: 2500, network_seconds: 0 }, { withdrawal_min: '10' }).rules.sourced_ad_fee_bps, 2500);
  assert.equal(db.actions[0]!.note, 'network seconds: 120 to 0. sourced ad fee bps: 3000 to 2500. withdrawal min: not decided to 10');
  assert.ok(earning() > before);
  fails('already_done', () => handle(db, 'PUT', '/v1/admin/settings', { rules: s.rules, drafts: s.drafts, seen: s.updated_at }));
});

test('fraud signals find the burst of sign-ups and nobody else', () => {
  const db = createDb(NOW);
  const flagged = all<T.Referrer>(db, 'referrals?state=flagged');
  assert.deepEqual(flagged.map((r) => r.person.username), ['primegrowth']);
  assert.deepEqual(flagged[0]!.signals.map((x) => x.kind), ['burst', 'not_set_up', 'no_watching']);
  const person = (at: number) => ({ at, onboarded: true, watchSeconds: 4000 });
  assert.deepEqual(signals([0, 1, 2, 3, 4, 5].map((n) => person(n * DAY))), []);
  assert.equal(signals([0, 1, 2, 3, 4].map((n) => person((n * HOUR) / 4)))[0]!.kind, 'burst');
});

test('a plain day stays that day in every time zone', () => {
  // One process per zone, because a formatter keeps the zone it was made in.
  const format = new URL('../src/lib/format.ts', import.meta.url).href;
  // 2 in the morning in Asia is still the day before in UTC.
  const code = `import { date, today } from '${format}'; console.log(today(new Date(2026, 11, 30, 2, 0)), date('2026-12-30'));`;
  for (const TZ of ['America/Los_Angeles', 'UTC', 'Asia/Bangkok', 'Pacific/Auckland']) {
    const out = execFileSync(process.execPath, ['--input-type=module', '-e', code], { env: { ...process.env, TZ }, encoding: 'utf8' });
    assert.equal(out.trim(), '2026-12-30 30 Dec 2026', TZ);
  }
});

test('the handoff notes list every route the site uses', () => {
  const notes = readFileSync(new URL('../docs/admin-api.md', import.meta.url), 'utf8');
  for (const route of routeList) assert.ok(notes.includes(`\`${route.replace(':id', '{id}')}\``), `${route} is missing from docs/admin-api.md`);
});

test('no keys in the browser: the API address is the only setting', () => {
  const files = readdirSync(new URL('../src', import.meta.url), { recursive: true, encoding: 'utf8' }).filter((f) => /\.tsx?$/.test(f));
  for (const file of files) {
    const text = readFileSync(new URL(`../src/${file}`, import.meta.url), 'utf8');
    for (const [, name] of text.matchAll(/import\.meta\.env\.(\w+)/g)) assert.equal(name, 'VITE_API_URL', `${file} reads ${name}`);
  }
  assert.ok(createDb(NOW).balance(PLATFORM) > 0);
});
