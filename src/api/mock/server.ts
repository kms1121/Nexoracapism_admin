// Answers the routes in docs/admin-api.md from the sample data, inside the browser, the same
// way as the Go API (internal/app/admin*.go).

import { bps, fromMicros, toMicros, ONE } from '../../lib/money.ts';
import { coinName, labelName } from '../../lib/format.ts';
import { ApiError } from '../errors.ts';
import type * as T from '../types.ts';
import { code, picture, proof, receipt, selfie } from './art.ts';
import { AD_NETWORK, coinOf, createDb, DAY, type Db, DEPOSITS, HOUR, PAYMENTS, PLATFORM, PLATFORM_NXC, rewardDay, wallet, WITHDRAWALS, type Entry, type MockRules, type User } from './db.ts';

export const PAGE_SIZE = 20;

type Request = { db: Db; id: string; query: URLSearchParams; body: Record<string, unknown> };
type Handler = (r: Request) => unknown;

const iso = (at: number) => new Date(at).toISOString();
const isoOr = (at: number | null) => (at === null ? null : iso(at));
const nxd = fromMicros;
const sum = <X>(list: Iterable<X>, of: (x: X) => number) => { let total = 0; for (const x of list) total += of(x); return total; };
const bad = (message: string) => new ApiError(400, 'invalid', message);
const missing = (what: string) => new ApiError(404, 'not_found', `${what} not found.`);
const conflict = (message: string) => new ApiError(409, 'already_done', message);

function found<X>(value: X | undefined, what: string): X {
  if (value === undefined) throw missing(what);
  return value;
}

function person(db: Db, id: string): T.Person {
  const u = found(db.users.get(id), 'Person');
  return { id: u.id, username: u.username, display_name: u.name, avatar_url: null, plan: u.plan, status: u.status };
}

/** Finds people by name, @username, email or phone. */
function matches(u: User, q: string): boolean {
  if (!q) return true;
  const text = q.toLowerCase().replace(/^@/, '');
  return [u.username, u.name, u.email ?? '', (u.phone ?? '').replaceAll(' ', '')].some((v) => v.toLowerCase().includes(text) || v.toLowerCase().includes(text.replaceAll(' ', '')));
}

function paged<X, Y>(r: Request, list: X[], map: (x: X) => Y): T.Page<Y> {
  const page = Math.max(1, Number(r.query.get('page')) || 1);
  return { items: list.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map(map), total: list.length, page, page_size: PAGE_SIZE };
}

const q = (r: Request) => (r.query.get('q') ?? '').trim();
const days = (r: Request) => Math.min(120, Math.max(1, Number(r.query.get('days')) || 30));

/** The local calendar day. The real API takes ?utc_offset. */
export function dayOf(at: number): string {
  const d = new Date(at);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** The last n calendar days, today included, and the moment the first one starts. */
function range(db: Db, n: number): { from: number; before: number; dates: string[] } {
  const today = new Date(db.now);
  const day = (back: number) => new Date(today.getFullYear(), today.getMonth(), today.getDate() - back).getTime();
  return { from: day(n - 1), before: day(2 * n - 1), dates: Array.from({ length: n }, (_, i) => dayOf(day(n - 1 - i))) };
}

const accountKind = (account: string): T.AccountKind => {
  if (account === PLATFORM || account === PLATFORM_NXC) return 'platform';
  if (account === DEPOSITS.nxd || account === DEPOSITS.nxc) return 'deposits';
  if (account === AD_NETWORK || account === PAYMENTS || account === WITHDRAWALS) return account;
  return account.startsWith('pool:') ? 'challenge_pool' : 'user';
};
const owner = (account: string) => account.replace(/^nxc:/, '');

const entry = (db: Db, e: Entry): T.Entry => {
  const kind = accountKind(e.account);
  return { id: e.id, txn_id: e.txn, label: e.label, account: kind, coin: coinOf(e.account), person: kind === 'user' ? person(db, owner(e.account)) : null, amount: nxd(e.amount), created_at: iso(e.at) };
};

// Referrals ---------------------------------------------------------------------------------

function referralsOf(db: Db): Map<string, User[]> {
  const map = new Map<string, User[]>();
  for (const u of db.users.values()) if (u.referredBy) (map.get(u.referredBy) ?? map.set(u.referredBy, []).get(u.referredBy)!).push(u);
  return map;
}

function earnedBy(db: Db, label: T.RewardKind): Map<string, number> {
  const map = new Map<string, number>();
  for (const t of db.txns) for (const e of t.entries) if (e.label === label && e.amount > 0) map.set(e.account, (map.get(e.account) ?? 0) + e.amount);
  return map;
}

/** Patterns worth a look. They come only from data the app already stores. */
export function signals(people: Pick<User, 'at' | 'onboarded' | 'watchSeconds'>[]): T.Signal[] {
  const list: T.Signal[] = [];
  const times = people.map((p) => p.at).sort((a, b) => a - b);
  let best = 0;
  let span = 0;
  for (let i = 0, j = 0; i < times.length; i++) {
    while (times[i]! - times[j]! > HOUR) j++;
    if (i - j + 1 > best) { best = i - j + 1; span = times[i]! - times[j]!; }
  }
  if (best >= 5) list.push({ kind: 'burst', text: `${best} people joined within ${Math.max(1, Math.round(span / 60_000))} minutes` });
  if (people.length >= 5) {
    const empty = people.filter((p) => !p.onboarded).length;
    if (empty / people.length > 0.5) list.push({ kind: 'not_set_up', text: `${empty} of ${people.length} never set up a profile` });
    const idle = people.filter((p) => p.watchSeconds < 60).length;
    if (idle / people.length > 0.7) list.push({ kind: 'no_watching', text: `${idle} of ${people.length} have watched almost nothing` });
  }
  return list;
}

function network(db: Db, u: User, referrals: Map<string, User[]>): T.Network {
  const size = (id: string): number => sum(referrals.get(id) ?? [], (p) => 1 + size(p.id));
  return { people: size(u.id), seconds_today: Math.min(db.rules.network_seconds, db.network.get(`${rewardDay(db.now)}/${u.id}`) ?? 0), open_today: db.rewardsOpen(u) };
}

function referrer(db: Db, id: string, referrals: Map<string, User[]>, earned: number): T.Referrer {
  const people = referrals.get(id) ?? [];
  return {
    person: person(db, id), direct: people.length, ...network(db, db.users.get(id)!, referrals),
    earned: nxd(earned), last_joined_at: people.length ? iso(Math.max(...people.map((p) => p.at))) : null, signals: signals(people),
  };
}

// Rows ----------------------------------------------------------------------------------------

const verification = (u: User): T.UserRow['verification'] => u.proven;

function userRow(db: Db, u: User, referrals: Map<string, User[]>): T.UserRow {
  return { ...person(db, u.id), email: u.email, phone: u.phone, created_at: iso(u.at), balance: nxd(db.balance(u.id)), nxc: nxd(db.balance(wallet(u.id, 'nxc'))), referrals: referrals.get(u.id)?.length ?? 0, verification: verification(u) };
}

const application = (db: Db, a: Db['applications'][number]): T.Application => ({
  id: a.id, plan: a.plan, status: a.status, person: person(db, a.user), created_at: iso(a.at), reviewed_at: isoOr(a.reviewedAt),
  review_note: a.note, fee: nxd(a.fee), business_name: a.name, portfolio_url: a.link,
});

const postTitle = (db: Db, id: string) => { const p = db.posts.get(id)!; return p.title || p.caption; };

function postRow(db: Db, p: ReturnType<Db['posts']['get']> & object): T.PostRow {
  const c = db.challenges.get(p.id);
  return {
    id: p.id, format: p.format, title: p.title, caption: p.caption, author: person(db, p.author), created_at: iso(p.at), views: p.views, likes: p.likes, comments: p.comments,
    media: p.picture ? { url: picture(p.id), kind: p.format === 'post' ? 'image' : 'video', duration_ms: p.seconds * 1000 } : null,
    open_reports: db.reports.filter((x) => x.post === p.id && x.status === 'open').length, removed_at: isoOr(p.removedAt), removed_reason: p.removedReason,
    channel: db.channels.find((x) => x.id === p.channel)?.name ?? null, sponsor: db.creatorAds.find((x) => x.id === p.creatorAd)?.advertiser ?? null,
    challenge: c ? { status: c.status, funded: nxd(c.funded), target: nxd(c.target) } : null,
  };
}

function creatorAd(db: Db, a: Db['creatorAds'][number]): T.CreatorAd {
  const post = a.post ? db.posts.get(a.post) : undefined;
  return {
    id: a.id, owner: person(db, a.owner), advertiser: a.advertiser, title: a.title, description: a.description, audience: a.audience, format: a.format, link: a.link, media_url: picture(a.id),
    deal_value: nxd(a.value), fee_bps: a.feeBps, fee: nxd(bps(a.value, a.feeBps)), starts_on: dayOf(a.from), ends_on: dayOf(a.to), status: a.status, review_note: a.note, created_at: iso(a.at),
    post: post ? { id: post.id, views: post.views, likes: post.likes } : null,
  };
}

const payout = (db: Db, p: Db['payouts'][number]): T.Payout => ({
  id: p.id, person: person(db, p.user), amount: nxd(p.amount), method: p.method, destination: p.destination, status: p.status,
  review_note: p.note, balance: nxd(db.balance(p.user)), created_at: iso(p.at), reviewed_at: isoOr(p.reviewedAt),
});

const deposit = (db: Db, d: Db['deposits'][number]): T.Deposit => ({
  id: d.id, coin: d.coin, amount: nxd(d.amount), status: d.status, review_note: d.note, person: person(db, d.user), created_at: iso(d.at), reviewed_at: isoOr(d.reviewedAt), reviewed_by: d.by,
});

const options = (db: Db, coin?: T.Coin): T.PaymentOption[] => db.options.filter((o) => o.active && (!coin || o.coin === coin))
  .map((o) => ({ id: o.id, coin: o.coin, label: o.label, account_name: o.name, address: o.address, qr_url: o.qr && code(o.qr) }));

function averageAd(db: Db): number {
  const recent = db.views.filter((v) => v.finished && v.at > db.now - 30 * DAY);
  const price = new Map(db.ads.map((a) => [a.id, a.revenue]));
  return recent.length ? Math.round(sum(recent, (v) => price.get(v.ad)!) / recent.length) : 0;
}

const finished = (db: Db, ad: string) => db.views.filter((v) => v.finished && v.ad === ad).length;

const waitingFirst = <X extends { status: string; at: number }>(list: X[]) =>
  [...list].sort((a, b) => Number(b.status === 'pending') - Number(a.status === 'pending') || (a.status === 'pending' ? a.at - b.at : b.at - a.at));

// Decisions ---------------------------------------------------------------------------------------

/** Reads { decision, note }. Saying no always needs a reason, because the person sees it. */
function decision(r: Request): { approve: boolean; note: string } {
  const note = String(r.body.note ?? '').trim();
  if (r.body.decision !== 'approve' && r.body.decision !== 'reject') throw bad('Choose approve or reject.');
  if (r.body.decision === 'reject' && note.length < 5) throw bad('Write a reason. The person will see it.');
  return { approve: r.body.decision === 'approve', note };
}

function reason(r: Request): string {
  const text = String(r.body.reason ?? '').trim();
  if (text.length < 5) throw bad('Write a reason. It is kept in the admin log.');
  return text;
}

// Settings -----------------------------------------------------------------------------------------

const moneyRules = ['referral_reward', 'post_reward', 'application_fee', 'challenge_min_entry', 'challenge_max_entry'] as const;
const shareRules = ['challenge_ad_share_bps', 'sourced_ad_fee_bps', 'channel_fee_bps'] as const;

const showRules = (rules: MockRules): T.Rules => ({
  ...rules, referral_reward: nxd(rules.referral_reward), post_reward: nxd(rules.post_reward), application_fee: nxd(rules.application_fee),
  challenge_min_entry: nxd(rules.challenge_min_entry), challenge_max_entry: nxd(rules.challenge_max_entry),
});
const settings = (db: Db): T.Settings => ({ rules: showRules(db.rules), drafts: { ...db.drafts }, day_zone: 'Asia/Bangkok', updated_at: isoOr(db.rulesUpdated?.at ?? null), updated_by: db.rulesUpdated?.by ?? null });

function saveSettings({ db, body }: Request): T.Settings {
  const { rules, drafts, seen } = body as { rules: T.Rules; drafts: T.DraftRules; seen: string | null };
  const before = settings(db);
  if (seen !== before.updated_at) throw conflict('Someone else changed the rules just now. Reload the page to see them.');
  const next: MockRules = { ...db.rules };
  for (const key of moneyRules) {
    const value = toMicros(String(rules[key]));
    if (value === null) throw bad('Enter amounts as numbers with up to 6 decimals.');
    next[key] = value;
  }
  for (const key of shareRules) {
    if (!Number.isInteger(rules[key]) || rules[key] < 0 || rules[key] > 10_000) throw bad('Percentages go from 0 to 100.');
    next[key] = rules[key];
  }
  const whole = (value: number, from: number, to: number, what: string) => {
    if (!Number.isInteger(value) || value < from || value > to) throw bad(`${what} must be a whole number from ${from} to ${to}.`);
    return value;
  };
  next.watch_seconds = whole(rules.watch_seconds, 1, 600, 'Watch time');
  next.min_direct_referrals = whole(rules.min_direct_referrals, 0, 1000, 'Direct referrals');
  next.network_seconds = whole(rules.network_seconds, 0, 86_400, 'The daily goal');
  next.challenge_multiplier = whole(rules.challenge_multiplier, 1, 100, 'The multiplier');
  if (next.challenge_min_entry < 1 || next.challenge_min_entry > next.challenge_max_entry) throw bad('The smallest challenge entry must be above zero and no more than the largest.');
  if (drafts.withdrawal_min !== null && toMicros(drafts.withdrawal_min) === null) throw bad('Enter the smallest withdrawal as a number, or leave it empty.');
  db.rules = next;
  db.drafts = { ...drafts };
  db.rulesUpdated = { at: Date.now(), by: 'Sample Admin' };
  const after = settings(db);
  const changes = (part: 'rules' | 'drafts') => Object.entries(after[part]).flatMap(([key, value]) => { const was = before[part][key as never]; return was === value ? [] : [`${key.replaceAll('_', ' ')}: ${was ?? 'not decided'} to ${value ?? 'not decided'}`]; });
  db.log('Changed the platform rules', [...changes('rules'), ...changes('drafts')].join('. '), Date.now());
  return after;
}

// Routes --------------------------------------------------------------------------------------------

function queues({ db }: Request): { queues: T.Queue[] } {
  const queue = (key: T.QueueKey, waiting: { at: number }[]): T.Queue => ({ key, count: waiting.length, oldest_at: waiting.length ? iso(Math.min(...waiting.map((w) => w.at))) : null });
  const open = new Map<string, number>();
  for (const r of db.reports) if (r.status === 'open') open.set(r.post, Math.min(open.get(r.post) ?? Infinity, r.at));
  return {
    queues: [
      queue('kyc', db.applications.filter((a) => a.status === 'pending' && a.plan === 'personal')),
      queue('business', db.applications.filter((a) => a.status === 'pending' && a.plan === 'business')),
      queue('ads', db.creatorAds.filter((a) => a.status === 'pending')),
      queue('deposits', db.deposits.filter((d) => d.status === 'pending')),
      queue('reports', [...open.values()].map((at) => ({ at }))),
      queue('withdrawals', db.payouts.filter((p) => p.status === 'pending')),
    ],
  };
}

const incomeLabels = ['ad_revenue', 'application_fee', 'sourced_ad_fee', 'channel_fee'];
const sharedLabels = ['referral_reward', 'post_reward', 'challenge_funding'];

function overview(r: Request): T.Overview {
  const { db } = r;
  const { from, before, dates } = range(db, days(r));
  const users = [...db.users.values()];
  const within = (at: number) => at >= from;
  const earlier = (at: number) => at >= before && at < from;
  const plans: Record<T.Plan, number> = { free: 0, personal: 0, business: 0 };
  for (const u of users) plans[u.plan]++;
  const platform = new Map<string, number>();
  const byDay = new Map(dates.map((date) => [date, { signups: 0, views: 0, ads_finished: 0, ad_revenue: 0, referral_reward: 0, post_reward: 0, challenge_funding: 0 }]));
  for (const u of users) if (within(u.at)) byDay.get(dayOf(u.at))!.signups++;
  for (const v of db.views) if (within(v.at)) { const d = byDay.get(dayOf(v.at))!; d.views++; if (v.finished) d.ads_finished++; }
  for (const t of db.txns) {
    if (!within(t.at)) continue;
    for (const e of t.entries) {
      if (accountKind(e.account) !== 'platform') continue;
      platform.set(e.label, (platform.get(e.label) ?? 0) + e.amount);
      if (t.kind === 'ad_view') byDay.get(dayOf(t.at))![e.label as 'ad_revenue'] += Math.abs(e.amount);
    }
  }
  const lines = (labels: string[]) => labels.map((label): T.Line => ({ label, coin: label === 'challenge_entry' ? 'nxc' : 'nxd', amount: nxd(Math.abs(platform.get(label) ?? 0)) }));
  return {
    users: { total: users.length, new: users.filter((u) => within(u.at)).length, new_before: users.filter((u) => earlier(u.at)).length },
    plans,
    views: { count: db.views.filter((v) => within(v.at)).length, before: db.views.filter((v) => earlier(v.at)).length },
    ads_finished: { count: db.views.filter((v) => v.finished && within(v.at)).length, before: db.views.filter((v) => v.finished && earlier(v.at)).length },
    platform_balance: nxd(db.balance(PLATFORM)), platform_nxc: nxd(db.balance(PLATFORM_NXC)), income: lines([...incomeLabels, 'challenge_entry']), shared: lines(sharedLabels),
    series: dates.map((date) => { const d = byDay.get(date)!; return { date, signups: d.signups, views: d.views, ads_finished: d.ads_finished, ad_revenue: nxd(d.ad_revenue), referral_rewards: nxd(d.referral_reward), post_rewards: nxd(d.post_reward), challenge_funding: nxd(d.challenge_funding) }; }),
    actions: db.actions.slice(0, 8).map((a) => ({ id: a.id, admin: a.admin, text: a.text, note: a.note, created_at: iso(a.at) })),
  };
}

function rewards(r: Request): T.Rewards {
  const { db } = r;
  const kind: T.RewardKind = r.query.get('kind') === 'post_reward' ? 'post_reward' : 'referral_reward';
  const { from, dates } = range(db, days(r));
  const views = new Map(db.views.map((v) => [v.id, v]));
  const ads = new Map(db.ads.map((a) => [a.id, a.advertiser]));
  const all: { e: Entry; ref: string }[] = [];
  for (const t of db.txns) if (t.kind === 'ad_view' && t.at >= from) for (const e of t.entries) if (e.label === kind && e.amount > 0) all.push({ e, ref: t.ref });
  const totals = new Map<string, { amount: number; count: number }>();
  const byDay = new Map(dates.map((d) => [d, { amount: 0, count: 0 }]));
  for (const { e } of all) {
    for (const slot of [totals.get(e.account) ?? totals.set(e.account, { amount: 0, count: 0 }).get(e.account)!, byDay.get(dayOf(e.at))!]) { slot.amount += e.amount; slot.count++; }
  }
  const text = q(r);
  const list = all.filter(({ e }) => matches(db.users.get(e.account)!, text)).reverse();
  return {
    ...paged(r, list, ({ e, ref }) => { const v = views.get(ref)!; return { id: e.id, person: person(db, e.account), viewer: person(db, v.viewer), post: { id: v.post, title: postTitle(db, v.post) }, advertiser: ads.get(v.ad)!, amount: nxd(e.amount), created_at: iso(e.at) }; }),
    total_paid: nxd(sum(all, (x) => x.e.amount)), activities: all.length, people: totals.size, rate: nxd(db.rules[kind]),
    top: [...totals].sort((a, b) => b[1].amount - a[1].amount).slice(0, 5).map(([id, t]) => ({ person: person(db, id), amount: nxd(t.amount), count: t.count })),
    series: dates.map((date) => ({ date, amount: nxd(byDay.get(date)!.amount), count: byDay.get(date)!.count })),
  };
}

/** Which ledger labels each filter on the transactions screen shows. */
export const transactionGroups: Record<string, string[]> = {
  commissions: ['referral_reward'],
  content: ['post_reward'],
  challenges: ['challenge_entry', 'challenge_funding', 'challenge_payout'],
  subscriptions: ['channel_payment', 'channel_income', 'channel_fee'],
  ads: ['ad_revenue', 'sourced_ad_fee'],
  fees: ['application_fee'],
  deposits: ['deposit'],
  withdrawals: ['withdrawal', 'withdrawal_returned'],
};

const routes: [method: string, path: string, handler: Handler][] = [
  ['GET', '/v1/admin/queues', queues],
  ['GET', '/v1/admin/overview', overview],

  ['GET', '/v1/admin/users', (r) => {
    const referrals = referralsOf(r.db);
    const [plan, status, text] = [r.query.get('plan'), r.query.get('status'), q(r)];
    const list = [...r.db.users.values()].filter((u) => (!plan || u.plan === plan) && (!status || u.status === status) && matches(u, text)).sort((a, b) => b.at - a.at);
    return paged(r, list, (u) => userRow(r.db, u, referrals));
  }],
  ['GET', '/v1/admin/users/:id', ({ db, id }): T.UserDetail => {
    const u = found(db.users.get(id), 'Person');
    const referrals = referralsOf(db);
    const mine: Entry[] = [];
    for (const t of db.txns) for (const e of t.entries) if (owner(e.account) === id) mine.push(e);
    const total = (label: string) => nxd(sum(mine.filter((e) => e.label === label), (e) => e.amount));
    return {
      ...userRow(db, u, referrals), bio: u.bio, onboarded: u.onboarded, status_reason: u.statusReason, referral_code: u.code, referred_by: u.referredBy ? person(db, u.referredBy) : null,
      network: network(db, u, referrals), posts: [...db.posts.values()].filter((p) => p.author === id && !p.removedAt).length,
      followers: u.followers, friends: u.friends, watch_minutes: Math.floor(u.watchSeconds / 60),
      earnings: ['referral_reward', 'post_reward', 'challenge_payout', 'channel_income'].map((label): T.Line => ({ label, coin: 'nxd', amount: total(label) })),
      applications: db.applications.filter((a) => a.user === id).sort((a, b) => b.at - a.at).map((a) => ({ id: a.id, plan: a.plan, status: a.status, created_at: iso(a.at) })),
      entries: mine.slice(-8).reverse().map((e) => entry(db, e)),
    };
  }],
  ['POST', '/v1/admin/users/:id/status', (r) => {
    const u = found(r.db.users.get(r.id), 'Person');
    const status = r.body.status as T.UserStatus;
    if (!['active', 'suspended', 'banned'].includes(status)) throw bad('Choose a status.');
    if (u.status === status) throw conflict('Someone already made this change. Reload to see it.');
    const why = status === 'active' ? '' : reason(r);
    Object.assign(u, { status, statusReason: why });
    r.db.log(`${{ active: 'Restored', suspended: 'Suspended', banned: 'Banned' }[status]} @${u.username}`, why, Date.now());
  }],

  ['GET', '/v1/admin/applications', (r) => {
    const [plan, status, text] = [r.query.get('plan'), r.query.get('status'), q(r)];
    return paged(r, waitingFirst(r.db.applications.filter((a) => a.plan === plan && (!status || a.status === status) && matches(r.db.users.get(a.user)!, text))), (a) => application(r.db, a));
  }],
  ['GET', '/v1/admin/applications/:id', ({ db, id }): T.ApplicationDetail => {
    const a = found(db.applications.find((x) => x.id === id), 'Application');
    const u = db.users.get(a.user)!;
    const people = referralsOf(db).get(u.id) ?? [];
    return {
      ...application(db, a), document: { url: a.plan === 'personal' ? selfie(a.id) : proof(a.name, a.id), mime: 'image/svg+xml' }, contact: u.email ?? u.phone ?? '', joined_at: iso(u.at),
      referrals: people.length, friends: u.friends,
      posts: [...db.posts.values()].filter((p) => p.author === u.id && !p.removedAt).length, watch_minutes: Math.floor(u.watchSeconds / 60),
      earlier: db.applications.filter((x) => x.user === u.id && x.id !== a.id && x.at < a.at).map((x) => ({ plan: x.plan, status: x.status, review_note: x.note, created_at: iso(x.at) })),
    };
  }],
  ['POST', '/v1/admin/applications/:id/review', (r) => {
    const a = found(r.db.applications.find((x) => x.id === r.id), 'Application');
    if (a.status !== 'pending') throw conflict('Someone already reviewed this application.');
    const { approve, note } = decision(r);
    const u = r.db.users.get(a.user)!;
    Object.assign(a, { status: approve ? 'approved' : 'rejected', note, reviewedAt: Date.now() });
    if (a.plan === 'personal') u.proven = a.status;
    if (approve) u.plan = a.plan;
    r.db.log(`${approve ? 'Approved' : 'Rejected'} the ${a.plan === 'personal' ? 'Personal' : 'Business'} application of @${u.username}`, note, Date.now());
  }],

  ['GET', '/v1/admin/referrals', (r) => {
    const earned = earnedBy(r.db, 'referral_reward');
    const [state, text, all] = [r.query.get('state'), q(r), referralsOf(r.db)];
    const list = [...all.keys()].filter((id) => matches(r.db.users.get(id)!, text)).map((id) => referrer(r.db, id, all, earned.get(id) ?? 0))
      .filter((x) => !state || (state === 'flagged' ? x.signals.length > 0 : x.open_today === (state === 'open')))
      .sort((a, b) => b.signals.length - a.signals.length || b.direct - a.direct);
    return paged(r, list, (x) => x);
  }],
  ['GET', '/v1/admin/referrals/:id', ({ db, id }): T.ReferralDetail => {
    found(db.users.get(id), 'Person');
    const all = referralsOf(db);
    const today = rewardDay(db.now);
    const views = new Map(db.views.map((v) => [v.id, v.viewer]));
    const [ads, earned] = [new Map<string, number>(), new Map<string, number>()];
    for (const v of db.views) if (v.finished) ads.set(v.viewer, (ads.get(v.viewer) ?? 0) + 1);
    for (const t of db.txns) if (t.kind === 'ad_view') for (const e of t.entries) if (e.account === id && e.label === 'referral_reward') { const viewer = views.get(t.ref)!; earned.set(viewer, (earned.get(viewer) ?? 0) + e.amount); }
    return {
      ...referrer(db, id, all, sum(earned.values(), (x) => x)),
      invited: [...(all.get(id) ?? [])].sort((a, b) => b.watchSeconds - a.watchSeconds).map((p) => ({ person: person(db, p.id), joined_at: iso(p.at), onboarded: p.onboarded, watch_minutes: Math.floor(p.watchSeconds / 60), seconds_today: db.watched.get(`${today}/${p.id}`) ?? 0, ads_finished: ads.get(p.id) ?? 0, earned: nxd(earned.get(p.id) ?? 0) })),
    };
  }],
  ['GET', '/v1/admin/rewards', rewards],

  ['GET', '/v1/admin/posts', (r) => {
    const [format, state, text] = [r.query.get('format'), r.query.get('state') ?? 'live', q(r)];
    const open = new Map<string, number>();
    for (const x of r.db.reports) if (x.status === 'open') open.set(x.post, (open.get(x.post) ?? 0) + 1);
    const list = [...r.db.posts.values()].filter((p) => (!format || p.format === format) && (state === 'removed' ? p.removedAt !== null : p.removedAt === null && (state !== 'reported' || open.has(p.id)))
      && (!text || matches(r.db.users.get(p.author)!, text) || `${p.title} ${p.caption}`.toLowerCase().includes(text.toLowerCase())));
    list.sort((a, b) => (state === 'reported' ? open.get(b.id)! - open.get(a.id)! : 0) || b.at - a.at);
    return paged(r, list, (p) => postRow(r.db, p));
  }],
  ['GET', '/v1/admin/posts/:id', ({ db, id }): T.PostDetail => ({
    ...postRow(db, found(db.posts.get(id), 'Post')),
    files: db.posts.get(id)!.picture ? [postRow(db, db.posts.get(id)!).media!] : [],
    reports: db.reports.filter((x) => x.post === id).sort((a, b) => b.at - a.at).map((x) => ({ id: x.id, reporter: person(db, x.reporter), reason: x.reason, detail: x.detail, status: x.status, created_at: iso(x.at) })),
  })],
  ['POST', '/v1/admin/posts/:id/remove', (r) => {
    const p = found(r.db.posts.get(r.id), 'Post');
    if (p.removedAt) throw conflict('This post is already removed.');
    const why = reason(r);
    Object.assign(p, { removedAt: Date.now(), removedReason: why });
    for (const x of r.db.reports) if (x.post === p.id && x.status === 'open') x.status = 'upheld';
    r.db.log(`Removed a post by @${r.db.users.get(p.author)!.username}`, why, Date.now());
  }],
  ['POST', '/v1/admin/posts/:id/restore', (r) => {
    const p = found(r.db.posts.get(r.id), 'Post');
    if (!p.removedAt) throw conflict('This post is already live.');
    Object.assign(p, { removedAt: null, removedReason: '' });
    r.db.log(`Restored a post by @${r.db.users.get(p.author)!.username}`, '', Date.now());
  }],
  ['POST', '/v1/admin/posts/:id/dismiss-reports', (r) => {
    const p = found(r.db.posts.get(r.id), 'Post');
    const open = r.db.reports.filter((x) => x.post === p.id && x.status === 'open');
    if (open.length === 0) throw conflict('There are no open reports on this post.');
    for (const x of open) x.status = 'dismissed';
    r.db.log(`Kept a reported post by @${r.db.users.get(p.author)!.username}`, '', Date.now());
  }],

  ['GET', '/v1/admin/challenges', (r): T.Challenges => {
    const { db } = r;
    const [status, text, average] = [r.query.get('status'), q(r), averageAd(db)];
    const all = [...db.challenges.values()].sort((a, b) => b.at - a.at);
    const active = all.filter((c) => c.status === 'active');
    return {
      ...paged(r, all.filter((c) => (!status || c.status === status) && matches(db.users.get(c.owner)!, text)), (c) => {
        const each = bps(average, c.share);
        return {
          post: { id: c.post, title: postTitle(db, c.post), removed: db.posts.get(c.post)!.removedAt !== null }, owner: person(db, c.owner), status: c.status, entry: nxd(c.entry), entry_nxc: nxd(c.entryNxC), target: nxd(c.target), funded: nxd(c.funded),
          ad_share_bps: c.share, eligible_views: c.eligible, views_left: c.status === 'paid' ? 0 : each ? Math.ceil((c.target - c.funded) / each) : null, created_at: iso(c.at), paid_at: isoOr(c.paidAt),
        };
      }),
      running: active.length, completed: all.length - active.length, entries: nxd(sum(all, (c) => c.entry)), entries_nxc: nxd(sum(all, (c) => c.entryNxC)), held: nxd(sum(active, (c) => c.funded)),
      paid_out: nxd(sum(all, (c) => (c.status === 'paid' ? c.target : 0))), average_ad: nxd(average),
    };
  }],

  ['GET', '/v1/admin/creator-ads', (r) => {
    const [status, text] = [r.query.get('status'), q(r)];
    return paged(r, waitingFirst(r.db.creatorAds.filter((a) => (!status || a.status === status) && (matches(r.db.users.get(a.owner)!, text) || `${a.advertiser} ${a.title}`.toLowerCase().includes(text.toLowerCase())))), (a) => creatorAd(r.db, a));
  }],
  ['GET', '/v1/admin/creator-ads/:id', ({ db, id }) => creatorAd(db, found(db.creatorAds.find((a) => a.id === id), 'Ad'))],
  ['POST', '/v1/admin/creator-ads/:id/review', (r) => {
    const a = found(r.db.creatorAds.find((x) => x.id === r.id), 'Ad');
    if (a.status !== 'pending') throw conflict('Someone already reviewed this ad.');
    const { approve, note } = decision(r);
    Object.assign(a, { status: approve ? 'approved' : 'rejected', note });
    r.db.log(`${approve ? 'Approved' : 'Rejected'} the ad “${a.title}” by @${r.db.users.get(a.owner)!.username}`, note, Date.now());
  }],
  ['GET', '/v1/admin/ads', (r): T.AdSummary => {
    const { db } = r;
    const { from, dates } = range(db, days(r));
    const byDay = new Map(dates.map((d) => [d, { ad_revenue: 0, sourced_ad_fee: 0 }]));
    for (const t of db.txns) if (t.at >= from) for (const e of t.entries) if (e.account === PLATFORM && (e.label === 'ad_revenue' || e.label === 'sourced_ad_fee')) byDay.get(dayOf(t.at))![e.label] += e.amount;
    return {
      sourced_fees: nxd(sum(byDay.values(), (d) => d.sourced_ad_fee)), network_revenue: nxd(sum(byDay.values(), (d) => d.ad_revenue)),
      sourced_deals: nxd(sum(db.creatorAds.filter((a) => a.post && db.posts.get(a.post)!.at >= from), (a) => a.value)), fee_bps: db.rules.sourced_ad_fee_bps,
      series: dates.map((date) => ({ date, network: nxd(byDay.get(date)!.ad_revenue), sourced: nxd(byDay.get(date)!.sourced_ad_fee) })),
      network: db.ads.map((a) => { const n = finished(db, a.id); return { id: a.id, advertiser: a.advertiser, title: a.title, duration_seconds: a.seconds, revenue_per_view: nxd(a.revenue), active: a.active, finished: n, revenue: nxd(n * a.revenue) }; }),
    };
  }],
  ['POST', '/v1/admin/ads/:id/active', (r) => {
    const a = found(r.db.ads.find((x) => x.id === r.id), 'Ad');
    a.active = r.body.active === true;
    r.db.log(`${a.active ? 'Turned on' : 'Paused'} the ad from ${a.advertiser}`, '', Date.now());
  }],

  ['GET', '/v1/admin/channels', (r): T.Channels => {
    const { db } = r;
    const text = q(r);
    const rows = db.channels.map((c) => channelRow(db, c));
    const gross = sum(db.members, (m) => m.paid);
    const fee = sum(db.txns.filter((t) => t.kind === 'channel_membership'), (t) => t.entries.find((e) => e.label === 'channel_fee')?.amount ?? 0);
    return {
      ...paged(r, rows.filter((c) => c.name.toLowerCase().includes(text.toLowerCase()) || matches(db.users.get(c.owner.id)!, text)).sort((a, b) => b.members - a.members), (c) => c),
      channels: rows.length, members: sum(rows, (c) => c.members), gross: nxd(gross), platform_fee: nxd(fee), owner_income: nxd(gross - fee), fee_bps: db.rules.channel_fee_bps,
    };
  }],
  ['GET', '/v1/admin/channels/:id', ({ db, id }): T.ChannelDetail => ({
    ...channelRow(db, found(db.channels.find((c) => c.id === id), 'Page')),
    subscribers: db.members.filter((m) => m.channel === id).sort((a, b) => b.until - a.until).map((m) => ({ person: person(db, m.user), joined_at: iso(m.at), expires_at: iso(m.until), active: m.until > db.now, paid: nxd(m.paid) })),
  })],

  ['GET', '/v1/admin/finance', (r): T.Finance => {
    const { db } = r;
    const { from } = range(db, days(r));
    const flows = new Map<string, T.Finance['flows'][number] & { micros: number }>();
    for (const t of db.txns) if (t.at >= from) for (const e of t.entries) if (e.amount > 0 && e.account !== WITHDRAWALS) {
      const [coin, key] = [coinOf(e.account), `${e.label}/${coinOf(e.account)}`];
      const f = flows.get(key) ?? flows.set(key, { label: e.label, coin, count: 0, amount: '', micros: 0 }).get(key)!;
      f.count++;
      f.micros += e.amount;
    }
    const total = (coin: T.Coin, kind?: T.AccountKind) => sum([...db.balances].filter(([id]) => coinOf(id) === coin && (!kind || accountKind(id) === kind)), ([, b]) => b);
    const side = (coin: T.Coin) => ({ platform: nxd(total(coin, 'platform')), wallets: nxd(total(coin, 'user')), pools: nxd(total(coin, 'challenge_pool')), paid_in: nxd(-total(coin, 'deposits')) });
    const order = Object.keys(labelName);
    return {
      nxd: side('nxd'), nxc: side('nxc'), withdrawals_held: nxd(total('nxd', 'withdrawals')), balanced: total('nxd') === 0 && total('nxc') === 0,
      flows: [...flows.values()].sort((a, b) => order.indexOf(a.label) - order.indexOf(b.label)).map(({ micros, ...f }) => ({ ...f, amount: nxd(micros) })),
    };
  }],
  ['GET', '/v1/admin/transactions', (r) => {
    const { db } = r;
    const [labels, text, coin] = [transactionGroups[r.query.get('type') ?? ''], q(r), r.query.get('coin')];
    // One line per transaction and person, so a payment does not show up once per account.
    const list: Entry[] = [];
    for (const t of db.txns) for (const e of t.entries) {
      const kind = accountKind(e.account);
      if ((!labels || labels.includes(e.label)) && (!coin || coinOf(e.account) === coin) && (kind === 'user' ? matches(db.users.get(owner(e.account))!, text) : !text && kind === 'platform' && !t.entries.some((o) => accountKind(o.account) === 'user' && o.label === e.label))) list.push(e);
    }
    return paged(r, list.sort((a, b) => b.at - a.at), (e) => entry(db, e));
  }],
  ['GET', '/v1/admin/transactions/:id', ({ db, id }): T.Transaction => {
    const t = found(db.txns.find((x) => x.id === id), 'Transaction');
    return { id: t.id, kind: t.kind, created_at: iso(t.at), entries: t.entries.map((e) => entry(db, e)) };
  }],
  ['GET', '/v1/admin/payouts', (r) => {
    const [status, text] = [r.query.get('status'), q(r)];
    return paged(r, waitingFirst(r.db.payouts.filter((p) => (!status || p.status === status) && matches(r.db.users.get(p.user)!, text))), (p) => payout(r.db, p));
  }],
  ['POST', '/v1/admin/payouts/:id/review', (r) => {
    const p = found(r.db.payouts.find((x) => x.id === r.id), 'Withdrawal');
    if (p.status !== 'pending') throw conflict('Someone already reviewed this withdrawal.');
    const { approve, note } = decision(r);
    Object.assign(p, { status: approve ? 'approved' : 'rejected', note, reviewedAt: Date.now() });
    if (!approve) r.db.move('withdrawal_returned', p.id, Date.now(), WITHDRAWALS, p.user, 'withdrawal_returned', p.amount);
    r.db.log(`${approve ? 'Approved' : 'Rejected'} a withdrawal of ${p.amount / ONE} NxD by @${r.db.users.get(p.user)!.username}`, note, Date.now());
  }],

  ['GET', '/v1/admin/deposits', (r) => {
    const [status, coin, text] = [r.query.get('status'), r.query.get('coin'), q(r)];
    return paged(r, waitingFirst(r.db.deposits.filter((d) => (!status || d.status === status) && (!coin || d.coin === coin) && matches(r.db.users.get(d.user)!, text))), (d) => deposit(r.db, d));
  }],
  ['GET', '/v1/admin/deposits/:id', ({ db, id }): T.DepositDetail => {
    const d = found(db.deposits.find((x) => x.id === id), 'Deposit');
    const u = db.users.get(d.user)!;
    const places = options(db, d.coin);
    // One waiting photo shows another amount, so there is something to catch.
    const shown = d.status === 'rejected' || d.amount === 100 * ONE ? d.amount / 10 : d.amount;
    return {
      ...deposit(db, d), photo: { url: receipt(nxd(shown), places[0]?.label ?? 'Sample Bank', places[0]?.account_name ?? 'Sample Company Ltd', iso(d.at).slice(0, 16).replace('T', ' ')), mime: 'image/svg+xml' },
      contact: u.email ?? u.phone ?? '', joined_at: iso(u.at), balance: nxd(db.balance(u.id)), nxc: nxd(db.balance(wallet(u.id, 'nxc'))), options: places,
      earlier: db.deposits.filter((x) => x.user === u.id && x.id !== id).sort((a, b) => b.at - a.at).slice(0, 10).map((x) => ({ id: x.id, coin: x.coin, amount: nxd(x.amount), status: x.status, review_note: x.note, created_at: iso(x.at) })),
    };
  }],
  ['POST', '/v1/admin/deposits/:id/review', (r) => {
    const d = found(r.db.deposits.find((x) => x.id === r.id), 'Deposit');
    if (d.status !== 'pending') throw conflict('Someone already decided this. Reload to see it.');
    const { approve, note } = decision(r);
    r.db.review(d, approve, note, 'Sample Admin', Date.now());
    r.db.log(`${approve ? 'Approved' : 'Rejected'} a deposit of ${nxd(d.amount)} ${coinName[d.coin]} by @${r.db.users.get(d.user)!.username}`, note, Date.now());
  }],
  ['GET', '/v1/admin/coins', ({ db }): T.Coins => ({
    nxc_price: nxd(db.nxcPrice), price_changed_at: isoOr(db.priceChanged?.at ?? null), price_changed_by: db.priceChanged?.by ?? null,
    challenge_min_entry: nxd(db.rules.challenge_min_entry), challenge_max_entry: nxd(db.rules.challenge_max_entry), options: options(db),
  })],
  ['PUT', '/v1/admin/coins/price', ({ db, body }) => {
    const price = toMicros(String(body.price));
    if (!price || price > 1_000_000 * ONE) throw bad('Enter a price above 0, up to US$1,000,000.');
    if (body.seen !== nxd(db.nxcPrice)) throw conflict(`Someone else changed the price just now. It is US$${nxd(db.nxcPrice)}. Check it and try again.`);
    if (price === db.nxcPrice) throw bad('That is already the price.');
    db.log(`Changed the NxC price from US$${nxd(db.nxcPrice)} to US$${nxd(price)}`, '', Date.now());
    db.nxcPrice = price;
    db.priceChanged = { at: Date.now(), by: 'Sample Admin' };
  }],
  ['POST', '/v1/admin/payment-options', ({ db, body }) => {
    const [coin, label, name, address] = ['coin', 'label', 'account_name', 'address'].map((key) => String(body[key] ?? '').trim()) as [T.Coin, string, string, string];
    if (!coinName[coin]) throw bad('Choose NxD or NxC.');
    if (!label || !name || !address) throw bad('Fill in every field.');
    db.options.push({ id: db.id(), coin, label, name, address, qr: body.file ? address : null, active: true });
    db.log(`Added a place to pay ${coinName[coin]}: ${label}`, `${name}, ${address}`, Date.now());
  }],
  ['POST', '/v1/admin/payment-options/:id/remove', ({ db, id }) => {
    const o = found(db.options.find((x) => x.id === id && x.active), 'Place to pay');
    o.active = false;
    db.log(`Removed a place to pay ${coinName[o.coin]}: ${o.label}`, `${o.name}, ${o.address}`, Date.now());
  }],

  ['GET', '/v1/admin/settings', ({ db }) => settings(db)],
  ['PUT', '/v1/admin/settings', saveSettings],
];

function channelRow(db: Db, c: Db['channels'][number]): T.ChannelRow {
  const members = db.members.filter((m) => m.channel === c.id);
  const gross = sum(members, (m) => m.paid);
  return {
    id: c.id, name: c.name, description: c.description, owner: person(db, c.owner), price: nxd(c.price), members: members.filter((m) => m.until > db.now).length,
    posts: [...db.posts.values()].filter((p) => p.channel === c.id && !p.removedAt).length, gross: nxd(gross), fee: nxd(bps(gross, db.rules.channel_fee_bps)), created_at: iso(c.at),
  };
}

export const routeList = routes.map(([method, path]) => `${method} ${path}`);

/** Finds the route and runs it. Throws ApiError the way the real API answers with one. */
export function handle(db: Db, method: string, url: string, body: unknown = {}): unknown {
  const { pathname, searchParams } = new URL(url, 'http://sample');
  const parts = pathname.split('/');
  for (const [verb, path, handler] of routes) {
    const wanted = path.split('/');
    if (verb !== method || wanted.length !== parts.length || !wanted.every((w, i) => w === parts[i] || w === ':id')) continue;
    return handler({ db, id: parts[wanted.indexOf(':id')] ?? '', query: searchParams, body: body as Record<string, unknown> });
  }
  throw missing('Route');
}

export { createDb };
