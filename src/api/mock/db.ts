// A made-up Nexoracapism, built by playing 120 days of activity through the same money
// rules as the Go API (internal/app/views.go, network.go, coins.go, deposits.go). Nothing here is typed
// in by hand: every total on every screen is added up from these rows.

import { bps, ONE } from '../../lib/money.ts';
import type { Coin, DraftRules, Plan, PayoutStatus, PostFormat, ReportReason, ReviewStatus, UserStatus } from '../types.ts';
import * as words from './words.ts';

export type User = {
  id: string; username: string; name: string; email: string | null; phone: string | null; bio: string;
  plan: Plan; status: UserStatus; statusReason: string; code: string; referredBy: string | null;
  onboarded: boolean; at: number; watchSeconds: number; followers: number; friends: number; proven: 'none' | ReviewStatus;
};
export type Post = {
  id: string; author: string; format: PostFormat; title: string; caption: string; at: number; seconds: number;
  views: number; likes: number; comments: number; removedAt: number | null; removedReason: string;
  channel: string | null; creatorAd: string | null; picture: boolean;
};
export type View = { id: string; post: string; viewer: string; ad: string; at: number; finished: boolean };
export type Entry = { id: string; txn: string; label: string; account: string; amount: number; at: number };
export type Txn = { id: string; kind: string; ref: string; at: number; entries: Entry[] };
export type Challenge = { post: string; owner: string; pool: string; entry: number; entryNxC: number; target: number; funded: number; share: number; status: 'active' | 'paid'; at: number; paidAt: number | null; eligible: number };
export type Application = { id: string; user: string; plan: 'personal' | 'business'; status: ReviewStatus; fee: number; name: string; link: string; note: string; at: number; reviewedAt: number | null; pdf: boolean };
export type CreatorAd = { id: string; owner: string; advertiser: string; title: string; description: string; audience: string; format: 'image' | 'video'; link: string; value: number; feeBps: number; status: ReviewStatus | 'published'; note: string; at: number; from: number; to: number; post: string | null };
export type NetworkAd = { id: string; advertiser: string; title: string; seconds: number; revenue: number; active: boolean };
export type Channel = { id: string; owner: string; name: string; description: string; price: number; at: number };
export type Member = { channel: string; user: string; at: number; until: number; paid: number };
export type Report = { id: string; post: string; reporter: string; reason: ReportReason; detail: string; status: 'open' | 'dismissed' | 'upheld'; at: number };
export type Deposit = { id: string; user: string; coin: Coin; amount: number; status: ReviewStatus; note: string; at: number; reviewedAt: number | null; by: string | null };
export type PaymentOption = { id: string; coin: Coin; label: string; name: string; address: string; qr: string | null; active: boolean };
export type Payout = { id: string; user: string; amount: number; method: string; destination: string; status: PayoutStatus; note: string; at: number; reviewedAt: number | null };
export type Action = { id: string; admin: string; text: string; note: string; at: number };

export type MockRules = {
  referral_reward: number; post_reward: number; watch_seconds: number; min_direct_referrals: number; network_seconds: number; application_fee: number;
  challenge_min_entry: number; challenge_max_entry: number; challenge_multiplier: number;
  challenge_ad_share_bps: number; sourced_ad_fee_bps: number; channel_fee_bps: number;
};

export const defaultRules: MockRules = {
  referral_reward: 50, post_reward: 50, watch_seconds: 20, min_direct_referrals: 5, network_seconds: 120, application_fee: 2 * ONE,
  challenge_min_entry: ONE, challenge_max_entry: 100 * ONE, challenge_multiplier: 10,
  challenge_ad_share_bps: 7000, sourced_ad_fee_bps: 3000, channel_fee_bps: 4000,
};

/** From the written spec. The app follows none of these yet. */
export const defaultDrafts: DraftRules = {
  referral_deadline_days: null, plan_length_days: null,
  business_min_friends: 200, business_min_samples: 3, withdrawal_min: null, withdrawal_fee_bps: null,
};

export const HOUR = 3_600_000;
export const DAY = 24 * HOUR;
export const PLATFORM = 'platform';
/** Holds what people asked to withdraw until it is sent or refused. */
export const WITHDRAWALS = 'withdrawals';
export const AD_NETWORK = 'ad_network';
/** Stands for the outside payment provider. The Go API has neither of these accounts yet. */
export const PAYMENTS = 'payments';
/** The other side of every approved deposit, one for each coin. */
export const DEPOSITS: Record<Coin, string> = { nxd: 'nxd_deposits', nxc: 'nxc_deposits' };
export const PLATFORM_NXC = 'platform_nxc';
/** Everyone has two wallets: their NxD one has their own ID. */
export const wallet = (user: string, coin: Coin) => (coin === 'nxc' ? `nxc:${user}` : user);
export const coinOf = (account: string): Coin => (account.startsWith('nxc') || account === PLATFORM_NXC ? 'nxc' : 'nxd');
const canOwe = new Set([AD_NETWORK, PAYMENTS, DEPOSITS.nxd, DEPOSITS.nxc]);

/** The day on which rewards count, in the time zone from the settings (Asia/Bangkok). */
export const rewardDay = (at: number) => Math.floor((at + 7 * HOUR) / DAY);

export class InsufficientBalance extends Error {}

export class Db {
  now: number;
  users = new Map<string, User>();
  posts = new Map<string, Post>();
  views: View[] = [];
  txns: Txn[] = [];
  balances = new Map<string, number>();
  challenges = new Map<string, Challenge>();
  applications: Application[] = [];
  creatorAds: CreatorAd[] = [];
  ads: NetworkAd[] = [];
  channels: Channel[] = [];
  members: Member[] = [];
  reports: Report[] = [];
  deposits: Deposit[] = [];
  payouts: Payout[] = [];
  options: PaymentOption[] = [];
  nxcPrice = ONE;
  priceChanged: { at: number; by: string } | null = null;
  /** Seconds each person watched, and seconds everyone below them watched, by day. */
  watched = new Map<string, number>();
  network = new Map<string, number>();
  actions: Action[] = [];
  rules: MockRules = { ...defaultRules };
  drafts: DraftRules = { ...defaultDrafts };
  rulesUpdated: { at: number; by: string } | null = null;

  #refs = new Set<string>();
  #random: () => number;

  constructor(now: number, seed = 20261230) {
    this.now = now;
    this.#random = mulberry32(seed);
  }

  random = () => this.#random();
  int = (from: number, to: number) => from + Math.floor(this.#random() * (to - from + 1));
  pick = <T>(list: readonly T[]): T => list[Math.floor(this.#random() * list.length)]!;
  chance = (p: number) => this.#random() < p;

  id = (): string => {
    const hex = () => Math.floor(this.#random() * 0x10000).toString(16).padStart(4, '0');
    return `${hex()}${hex()}-${hex()}-7${hex().slice(1)}-a${hex().slice(1)}-${hex()}${hex()}${hex()}`;
  };

  balance = (account: string) => this.balances.get(account) ?? 0;

  /** Counts watch time for the viewer and for everyone above them, as addWatchTime does. */
  watch(viewer: User, seconds: number, at: number): void {
    viewer.watchSeconds += seconds;
    const day = rewardDay(at);
    const add = (map: Map<string, number>, id: string) => map.set(`${day}/${id}`, (map.get(`${day}/${id}`) ?? 0) + seconds);
    add(this.watched, viewer.id);
    for (let up = this.users.get(viewer.referredBy ?? ''); up; up = this.users.get(up.referredBy ?? '')) add(this.network, up.id);
  }

  /** Whether finished ads of someone's direct referrals pay them now. A copy of rewardsOpen. */
  rewardsOpen(u: User, at = this.now): boolean {
    let direct = 0;
    for (const p of this.users.values()) if (p.referredBy === u.id && p.at <= at) direct++;
    return u.plan !== 'free' && direct >= this.rules.min_direct_referrals && (this.network.get(`${rewardDay(at)}/${u.id}`) ?? 0) >= this.rules.network_seconds;
  }

  /** Approves a deposit, which adds the money, or rejects it. */
  review(row: Deposit, approve: boolean, note: string, by: string, at: number): void {
    Object.assign(row, { status: approve ? 'approved' : 'rejected', note, reviewedAt: at, by });
    if (approve) this.move('deposit', row.id, at, DEPOSITS[row.coin], wallet(row.user, row.coin), 'deposit', row.amount);
  }

  /** Records one transaction. Like the API: it must add up to zero in one coin, cannot be recorded
   *  twice, and no wallet, pool or the platform itself may go below zero. */
  post(kind: string, ref: string, at: number, moves: [account: string, label: string, amount: number][]): void {
    const key = `${kind}/${ref}`;
    if (this.#refs.has(key)) throw new Error(`${key} is already recorded`);
    if (moves.reduce((sum, m) => sum + m[2], 0) !== 0) throw new Error(`${key} does not add up`);
    if (new Set(moves.map((m) => coinOf(m[0]))).size > 1) throw new Error(`${key} mixes two coins`);
    const totals = new Map<string, number>();
    for (const [account, , amount] of moves) totals.set(account, (totals.get(account) ?? 0) + amount);
    for (const [account, change] of totals) {
      if (!canOwe.has(account) && this.balance(account) + change < 0) throw new InsufficientBalance(key);
    }
    this.#refs.add(key);
    for (const [account, change] of totals) this.balances.set(account, this.balance(account) + change);
    const id = this.id();
    this.txns.push({
      id, kind, ref, at,
      entries: moves.filter((m) => m[2] !== 0).map(([account, label, amount], i) => ({ id: `${id}:${i}`, txn: id, label, account, amount, at })),
    });
  }

  move(kind: string, ref: string, at: number, from: string, to: string, label: string, amount: number): void {
    this.post(kind, ref, at, [[from, label, -amount], [to, label, amount]]);
  }

  log(text: string, note = '', at = this.now, admin = 'Sample Admin'): void {
    this.actions.unshift({ id: this.id(), admin, text, note, at });
  }
}

function mulberry32(seed: number): () => number {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** What one finished ad pays out. A copy of payOut in the API's views.go. */
export function payOut(db: Db, view: View): void {
  const { rules } = db;
  const ad = db.ads.find((a) => a.id === view.ad)!;
  const post = db.posts.get(view.post)!;
  const author = db.users.get(post.author)!;
  const referrer = db.users.get(db.users.get(view.viewer)!.referredBy ?? '');
  const income: [string, string, number][] = [[AD_NETWORK, 'ad_revenue', -ad.revenue], [PLATFORM, 'ad_revenue', ad.revenue]];
  const shares = [...income];
  if (referrer && db.rewardsOpen(referrer, view.at)) {
    shares.push([PLATFORM, 'referral_reward', -rules.referral_reward], [referrer.id, 'referral_reward', rules.referral_reward]);
  }
  const challenge = db.challenges.get(post.id);
  let added = 0;
  if (challenge?.status === 'active') {
    added = Math.min(bps(ad.revenue, challenge.share), challenge.target - challenge.funded);
    shares.push([PLATFORM, 'challenge_funding', -added], [challenge.pool, 'challenge_funding', added]);
  } else if (author.plan === 'business') {
    shares.push([PLATFORM, 'post_reward', -rules.post_reward], [author.id, 'post_reward', rules.post_reward]);
  }
  try {
    db.post('ad_view', view.id, view.at, shares);
  } catch (error) {
    if (!(error instanceof InsufficientBalance)) throw error;
    db.post('ad_view', view.id, view.at, income);
    return;
  }
  if (!challenge || added === 0) return;
  challenge.funded += added;
  challenge.eligible++;
  if (challenge.funded < challenge.target) return;
  db.move('challenge_payout', post.id, view.at, challenge.pool, author.id, 'challenge_payout', challenge.target);
  challenge.status = 'paid';
  challenge.paidAt = view.at;
}

export function createDb(now = Date.now()): Db {
  const db = new Db(now);
  const { int, pick, chance, id } = db;
  const events: { at: number; run: () => void }[] = [];
  const on = (at: number, run: () => void) => events.push({ at, run });
  const nxd = (n: number) => Math.round(n * ONE);

  // People --------------------------------------------------------------------------------
  const names = new Set<string>();
  const people: User[] = [];
  const addUser = (at: number, referredBy: string | null, extra: Partial<User> = {}): User => {
    let name = '';
    let username = '';
    do {
      name = `${pick(words.first)} ${pick(words.last)}`;
      username = name.toLowerCase().replace(' ', pick(['', '.', '_'])) + (chance(0.3) ? int(1, 99) : '');
    } while (names.has(username));
    names.add(username);
    const byPhone = chance(0.18);
    const user: User = {
      id: id(), username, name, bio: pick(words.bios), plan: 'free', status: 'active', statusReason: '', proven: 'none',
      email: byPhone ? null : `${username}@example.com`, phone: byPhone ? `+66 2 555 ${String(int(0, 9999)).padStart(4, '0')}` : null,
      code: Array.from({ length: 8 }, () => pick([...'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'])).join(''),
      referredBy, onboarded: chance(0.93), at, watchSeconds: 0, followers: int(0, 90), friends: int(0, 60), ...extra,
    };
    db.users.set(user.id, user);
    people.push(user);
    return user;
  };
  const start = now - 120 * DAY;
  const hosts: User[] = [];
  for (let i = 0; i < 24; i++) hosts.push(addUser(start + i * 7 * HOUR, null, { onboarded: true, friends: int(90, 340), followers: int(200, 2400) }));
  // More people join as time goes on. Early hosts bring in more than later ones.
  for (let i = 0; i < 360; i++) {
    const at = start + 9 * DAY + Math.pow((i + db.random()) / 360, 0.72) * 110.8 * DAY;
    const host = hosts[Math.floor(Math.pow(db.random(), 1.45) * hosts.length)]!;
    addUser(at, chance(0.78) ? host.id : null);
  }
  // One referrer whose sign-ups look automatic, for the fraud signals.
  const farmer = addUser(now - 26 * DAY, null, { name: 'Prime Growth', username: 'primegrowth', email: 'primegrowth@example.com', phone: null, bio: 'Fast followers. Message me.', onboarded: true, friends: 3 });
  const burst = now - 5 * DAY - 3 * HOUR;
  for (let i = 0; i < 14; i++) addUser(burst + i * 170_000, farmer.id, { onboarded: chance(0.15), followers: 0, friends: 0, bio: '' });

  // Upgrades ------------------------------------------------------------------------------
  const staff = ['Nay Lin', 'Kanya S.'];
  /** Money someone sent. It is in their wallet at the given time, once an admin approved it. */
  const deposit = (user: User, amount: number, at: number, coin: Coin = 'nxd') => {
    const row: Deposit = { id: id(), user: user.id, coin, amount, status: 'pending', note: '', at: at - int(15, 300) * 60_000, reviewedAt: null, by: null };
    on(row.at, () => db.deposits.push(row));
    on(at, () => db.review(row, true, '', staff[at % 2 < 1 ? 0 : 1]!, at));
  };
  const apply = (user: User, plan: 'personal' | 'business', at: number, result: ReviewStatus, note = '', wait = int(5, 40) * HOUR) => {
    const row: Application = {
      id: id(), user: user.id, plan, status: 'pending', fee: db.rules.application_fee, note: '', at, reviewedAt: null, pdf: chance(0.5),
      name: plan === 'business' ? pick([`${user.name.split(' ')[0]} Studio`, `${user.name} Music`, `${user.name.split(' ')[1]} Media`, `${user.name.split(' ')[0]}’s Kitchen`]) : '',
      link: plan === 'business' ? `https://portfolio.example.com/${user.username}` : '',
    };
    deposit(user, nxd(plan === 'personal' ? 5 : 3), at - 20 * 60_000);
    on(at, () => { db.applications.push(row); user.proven = plan === 'personal' ? 'pending' : user.proven; db.move('application_fee', row.id, at, user.id, PLATFORM, 'application_fee', row.fee); });
    if (result === 'pending') return at;
    const done = at + wait;
    on(done, () => {
      Object.assign(row, { status: result, note, reviewedAt: done });
      if (plan === 'personal') user.proven = result;
      if (result === 'approved') user.plan = plan;
      if (now - done < 12 * DAY) db.log(`${result === 'approved' ? 'Approved' : 'Rejected'} the ${plan === 'personal' ? 'Personal' : 'Business'} application of @${user.username}`, note, done, pick(staff));
    });
    return done;
  };
  const ready = hosts
    .map((user) => ({ user, joined: people.filter((p) => p.referredBy === user.id).map((p) => p.at).sort((a, b) => a - b) }))
    .filter((h) => h.joined.length >= 5)
    .map((h) => ({ user: h.user, since: h.joined[4]! }))
    .sort((a, b) => a.since - b.since);
  const creators: { user: User; since: number }[] = [];
  const last = ready.length;
  ready.forEach(({ user, since }, i) => {
    if (i >= last - 5) {
      apply(user, 'personal', now - [71, 50, 27, 9, 2][i - (last - 5)]! * HOUR, 'pending');
      return;
    }
    if (i === last - 6) {
      const rejected = apply(user, 'personal', Math.max(since, now - 20 * DAY) + 2 * HOUR, 'rejected', 'The photo is too dark to see your face. Take it again near a window.');
      apply(user, 'personal', Math.max(rejected + DAY, now - 14 * HOUR), 'pending');
      return;
    }
    const done = apply(user, 'personal', since + int(6, 60) * HOUR, 'approved');
    if (i < 9) creators.push({ user, since: apply(user, 'business', done + int(2, 6) * DAY, 'approved') });
    else if (i === 9) apply(user, 'business', now - 8 * DAY, 'rejected', 'The portfolio link doesn’t open. Check it and apply again.');
    else if (i < 13) apply(user, 'business', now - [90, 41, 6][i - 10]! * HOUR, 'pending');
  });
  apply(farmer, 'personal', now - 4 * DAY - 6 * HOUR, 'pending');

  // Posts ---------------------------------------------------------------------------------
  const addPost = (author: User, at: number, extra: Partial<Post> = {}): Post => {
    const format = extra.format ?? pick<PostFormat>(['post', 'post', 'post', 'video', 'video', 'song_mtv']);
    return {
      id: id(), author: author.id, format, at, caption: pick(words.captions), views: 0, likes: 0, comments: 0,
      title: format === 'song_mtv' ? pick(words.songs) : format === 'video' ? pick(words.videos) : '',
      seconds: format === 'post' ? 0 : format === 'song_mtv' ? int(150, 290) : int(40, 520),
      removedAt: null, removedReason: '', channel: null, creatorAd: null, picture: format !== 'post' || chance(0.7), ...extra,
    };
  };
  const live: Post[] = []; // public posts that viewers can open, oldest first
  const publish = (post: Post) => on(post.at, () => { db.posts.set(post.id, post); if (!post.channel) live.push(post); });
  for (let i = 0; i < 190; i++) {
    const author = chance(0.4) ? pick(hosts) : pick(people);
    if (author === farmer || author.referredBy === farmer.id) continue;
    publish(addPost(author, author.at + db.random() * (now - author.at)));
  }

  // Challenges: two early ones fill up while a high-paying launch ad runs.
  const plans: [creator: number, after: number, entry: number][] = [[0, 1, 1], [1, 1, 1], [2, 4, 5], [3, 3, 10], [4, 5, 2], [0, 999, 25], [5, 8, 1], [6, 999, 50], [7, 3, 3]];
  const running = new Set<string>();
  for (const [index, after, entry] of plans) {
    const creator = creators[index];
    if (!creator) continue;
    const at = Math.min(creator.since + after * DAY, now - int(2, 9) * DAY);
    const post = addPost(creator.user, at, { format: pick<PostFormat>(['video', 'song_mtv']) });
    deposit(creator.user, nxd(entry), at - HOUR, 'nxc');
    publish(post);
    running.add(post.id);
    on(at + 1, () => {
      const pool = `pool:${post.id}`;
      db.move('challenge_entry', post.id, at, wallet(creator.user.id, 'nxc'), PLATFORM_NXC, 'challenge_entry', nxd(entry));
      db.challenges.set(post.id, { post: post.id, owner: creator.user.id, pool, entry: nxd(entry), entryNxC: nxd(entry), target: nxd(entry) * 10, funded: 0, share: db.rules.challenge_ad_share_bps, status: 'active', at, paidAt: null, eligible: 0 });
    });
  }

  // Creator ads -----------------------------------------------------------------------------
  words.deals.forEach((deal, i) => {
    const creator = creators[i % creators.length]!;
    const waiting = i >= 5;
    const at = waiting ? now - [66, 31, 18, 5][i - 5]! * HOUR : Math.max(creator.since + 2 * DAY, now - [62, 41, 26, 15, 6][i]! * DAY);
    const row: CreatorAd = {
      id: id(), owner: creator.user.id, advertiser: deal.advertiser, title: deal.title, description: deal.description, audience: deal.audience, format: deal.format,
      link: `https://${deal.advertiser.toLowerCase().replaceAll(' ', '')}.example.com`, value: nxd(deal.value), feeBps: db.rules.sourced_ad_fee_bps,
      status: 'pending', note: '', at, from: at + 5 * DAY, to: at + 26 * DAY, post: null,
    };
    on(at, () => db.creatorAds.push(row));
    if (waiting) return;
    const done = Math.min(at + int(6, 30) * HOUR, now - 2 * HOUR);
    on(done, () => { row.status = 'approved'; });
    const post = addPost(creator.user, Math.min(done + int(4, 40) * HOUR, now - HOUR), { format: deal.format === 'video' ? 'video' : 'post', title: deal.title, caption: deal.description, creatorAd: row.id, picture: true });
    deposit(creator.user, nxd(deal.value), done + 1);
    publish(post);
    on(post.at + 1, () => {
      Object.assign(row, { status: 'published', post: post.id });
      db.move('sourced_ad_fee', row.id, post.at, creator.user.id, PLATFORM, 'sourced_ad_fee', bps(row.value, row.feeBps));
    });
  });

  // Subscriptions ---------------------------------------------------------------------------
  words.channelIdeas.forEach((idea, i) => {
    const creator = creators[(i * 2 + 1) % creators.length]!;
    const channel: Channel = { id: id(), owner: creator.user.id, name: idea.name, description: idea.description, price: nxd(idea.price), at: creator.since + (2 + i) * DAY };
    on(channel.at, () => db.channels.push(channel));
    for (let n = int(5, 12); n > 0; n--) publish(addPost(creator.user, channel.at + db.random() * (now - channel.at), { channel: channel.id }));
    const joined = new Set<string>();
    for (let n = [46, 28, 33, 17, 9][i]!; n > 0; n--) {
      const user = pick(people);
      if (user === creator.user || user.referredBy === farmer.id || joined.has(user.id)) continue;
      joined.add(user.id);
      let at = Math.max(channel.at, user.at) + db.random() * (now - Math.max(channel.at, user.at));
      deposit(user, channel.price * 2, at - 10 * 60_000);
      // Memberships end after 30 days. Some people come back and pay again.
      for (let times = 0; times < 2 && at < now; times++) {
        const paidAt = at;
        on(paidAt, () => {
          const fee = bps(channel.price, db.rules.channel_fee_bps);
          db.post('channel_membership', id(), paidAt, [[user.id, 'channel_payment', -channel.price], [creator.user.id, 'channel_income', channel.price - fee], [PLATFORM, 'channel_fee', fee]]);
          const row = db.members.find((m) => m.channel === channel.id && m.user === user.id);
          if (row) { row.until = paidAt + 30 * DAY; row.paid += channel.price; }
          else db.members.push({ channel: channel.id, user: user.id, at: paidAt, until: paidAt + 30 * DAY, paid: channel.price });
        });
        if (!chance(0.6)) break;
        at += 30 * DAY + int(1, 60) * HOUR;
      }
    }
  });

  // Views and ads -----------------------------------------------------------------------------
  db.ads = words.advertisers.map((a) => ({ id: id(), advertiser: a.advertiser, title: a.title, seconds: a.seconds, revenue: a.revenue, active: a.advertiser !== 'Northwind Air' }));
  const launch = db.ads.find((a) => !a.active)!;
  const regular = db.ads.filter((a) => a.active);
  const seen = new Set<string>();
  const lastLaunchDay = now - 30 * DAY;
  const keen = new Map(people.map((p) => [p, 0.25 + Math.pow(db.random(), 3) * 2.6]));
  for (let i = 0; i < 17_000; i++) {
    const at = start + 12 * DAY + Math.pow(db.random(), 0.62) * 107.9 * DAY;
    on(at, () => {
      const viewer = pick(people);
      if (viewer.at > at || live.length === 0 || !chance(keen.get(viewer)!) || (viewer.referredBy === farmer.id && !chance(0.02))) return;
      const wanted = chance(0.46) ? live.filter((p) => running.has(p.id)) : [];
      const post = wanted.length ? (chance(0.7) ? wanted[int(0, Math.min(1, wanted.length - 1))]! : pick(wanted)) : live[Math.floor(Math.pow(db.random(), 0.6) * live.length)]!;
      if (post.author === viewer.id || post.removedAt || seen.has(post.id + viewer.id)) return;
      seen.add(post.id + viewer.id);
      const ad = at < lastLaunchDay && chance(0.93) ? launch : pick(regular);
      const view: View = { id: id(), post: post.id, viewer: viewer.id, ad: ad.id, at, finished: chance(0.83) };
      db.views.push(view);
      post.views++;
      if (chance(0.34)) post.likes++;
      if (chance(0.07)) post.comments++;
      // Watch time includes watching again, so it can be longer than the video.
      db.watch(viewer, int(40, 760) + (view.finished ? ad.seconds : 0), at);
      if (view.finished) payOut(db, view);
    });
  }

  // Where people pay, and the deposits an admin still has to look at.
  db.options = [
    { id: id(), coin: 'nxd', label: 'Sample Bank', name: 'Sample Company Ltd', address: '000-0-00000-0', qr: null, active: true },
    { id: id(), coin: 'nxd', label: 'USDT (TRC-20)', name: 'Sample Company Ltd', address: 'T-sample-address-not-real', qr: 'usdt', active: true },
    { id: id(), coin: 'nxc', label: 'Sample Bank', name: 'Sample Company Ltd', address: '000-0-00000-0', qr: 'bank', active: true },
  ];
  ([[52, 20, 'nxd'], [27, 50, 'nxc'], [11, 5, 'nxd'], [6, 100, 'nxc'], [2, 12.5, 'nxd'], [0.4, 25, 'nxc']] as const).forEach(([hours, amount, coin], i) => {
    const row: Deposit = { id: id(), user: hosts[(i * 5 + 2) % hosts.length]!.id, coin, amount: nxd(amount), status: 'pending', note: '', at: now - hours * HOUR, reviewedAt: null, by: null };
    on(row.at, () => db.deposits.push(row));
  });
  [30, 9].forEach((ago, i) => {
    const row: Deposit = { id: id(), user: hosts[i * 5 + 2]!.id, coin: i ? 'nxc' : 'nxd', amount: nxd(10 + i * 15), status: 'pending', note: '', at: now - ago * DAY, reviewedAt: null, by: null };
    on(row.at, () => db.deposits.push(row));
    on(row.at + 5 * HOUR, () => db.review(row, false, 'The photo shows a different amount. Send a photo of the whole payment.', staff[i]!, row.at + 5 * HOUR));
  });

  // Withdrawals: the amount leaves the wallet when someone asks, and comes back if refused.
  const askers = [0, 1, 3, 2, 1, 0, 3, 4, 5, 6, 0];
  askers.forEach((index, i) => {
    const creator = creators[index % creators.length]!;
    const waiting = i >= 6;
    const at = waiting ? now - [58, 33, 20, 7, 1][i - 6]! * HOUR : now - (34 - i * 5) * DAY;
    on(at, () => {
      const amount = Math.floor((db.balance(creator.user.id) * [0.5, 0.4, 0.3][i % 3]!) / 10_000) * 10_000;
      if (amount < ONE / 2) return;
      const row: Payout = { id: id(), user: creator.user.id, amount, method: 'USDT (TRC-20)', destination: `T${Array.from({ length: 6 }, () => pick([...'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789'])).join('')}…sample`, status: 'pending', note: '', at, reviewedAt: null };
      db.payouts.push(row);
      db.move('withdrawal', row.id, at, creator.user.id, WITHDRAWALS, 'withdrawal', amount);
      if (waiting) return;
      row.reviewedAt = at + 9 * HOUR;
      if (i === 3) {
        Object.assign(row, { status: 'rejected', note: 'The address is for a different network. Check it and ask again.' });
        db.move('withdrawal_returned', row.id, row.reviewedAt, WITHDRAWALS, creator.user.id, 'withdrawal_returned', amount);
      } else {
        row.status = 'paid';
        db.move('withdrawal_sent', row.id, row.reviewedAt, WITHDRAWALS, PAYMENTS, 'withdrawal', amount);
      }
    });
  });

  // Reports ---------------------------------------------------------------------------------
  words.reported.forEach((item, i) => {
    const author = i === 4 ? farmer : pick(people.slice(60, 300).filter((p) => p.at < now - 6 * DAY));
    const post = addPost(author, now - (100 - i * 13) * HOUR, { format: item.format, title: item.title, caption: item.caption, picture: true });
    publish(post);
    item.reports.forEach(([reason, detail], n) => {
      const at = post.at + (4 + n * 5) * HOUR;
      const reporter = pick(people.slice(0, 300));
      on(at, () => db.reports.push({ id: id(), post: post.id, reporter: reporter.id, reason, detail, status: 'open', at }));
    });
  });

  events.sort((a, b) => a.at - b.at);
  for (const event of events) if (event.at <= now) event.run();

  // A few people who are already blocked, and a post that was already taken down.
  const block = (user: User, status: UserStatus, reason: string, at: number) => {
    Object.assign(user, { status, statusReason: reason });
    db.log(`${status === 'banned' ? 'Banned' : 'Suspended'} @${user.username}`, reason, at, 'Kanya S.');
  };
  const free = people.filter((p) => p.plan === 'free' && p.proven === 'none' && p !== farmer);
  block(free[40]!, 'suspended', 'Sent the same message to 80 people in an hour.', now - 6 * DAY);
  block(free[90]!, 'banned', 'Selling accounts.', now - 9 * DAY);
  block(free[150]!, 'suspended', 'Waiting for proof of age.', now - 2 * DAY);
  const taken = live.find((p) => !db.challenges.has(p.id) && !p.creatorAd && p.at > now - 30 * DAY)!;
  Object.assign(taken, { removedAt: now - 3 * DAY, removedReason: 'Re-uploaded from another creator without permission.' });
  db.log(`Removed a post by @${db.users.get(taken.author)!.username}`, taken.removedReason, now - 3 * DAY, 'Nay Lin');
  db.actions.sort((a, b) => b.at - a.at);
  return db;
}
