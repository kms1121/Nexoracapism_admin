// The shapes the admin API returns. They follow the Go API's habits: snake_case names,
// times as ISO strings, and money as a decimal string, never a float.
// docs/admin-api.md lists the route behind each one.

/** NxD is the dollar wallet: 1 NxD is US$1. NxC has its own price and pays for challenges.
 *  They are never added together. An amount without a coin beside it is in NxD. */
export type Coin = 'nxd' | 'nxc';

export type Plan = 'free' | 'personal' | 'business';
export type UserStatus = 'active' | 'suspended' | 'banned';
export type ReviewStatus = 'pending' | 'approved' | 'rejected';

export type Person = {
  id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
  plan: Plan;
  status: UserStatus;
};

export type Page<T> = { items: T[]; total: number; page: number; page_size: number };

/** Parts of the site the app cannot feed yet. The API says which, and the site hides them. */
export type NotReady = 'reports' | 'withdrawals';
export type Admin = { id: string; display_name: string; email: string; not_ready: NotReady[] };

export type QueueKey = 'kyc' | 'business' | 'ads' | 'deposits' | 'reports' | 'withdrawals';
export type Queue = { key: QueueKey; count: number; oldest_at: string | null };

export type Line = { label: string; coin: Coin; amount: string };

export type AdminAction = {
  id: string;
  admin: string;
  text: string;
  note: string;
  created_at: string;
};

export type Day = {
  date: string;
  signups: number;
  views: number;
  ads_finished: number;
  ad_revenue: string;
  referral_rewards: string;
  post_rewards: string;
  challenge_funding: string;
};

export type Overview = {
  users: { total: number; new: number; new_before: number };
  plans: Record<Plan, number>;
  views: { count: number; before: number };
  ads_finished: { count: number; before: number };
  platform_balance: string;
  platform_nxc: string;
  income: Line[];
  shared: Line[];
  series: Day[];
  actions: AdminAction[];
};

export type UserRow = Person & {
  email: string | null;
  phone: string | null;
  created_at: string;
  balance: string;
  nxc: string;
  referrals: number;
  verification: 'none' | ReviewStatus;
};

/** Today's goal: rewards from referrals open once the whole network has watched long enough. */
export type Network = { people: number; seconds_today: number; open_today: boolean };

export type UserDetail = UserRow & {
  bio: string;
  onboarded: boolean;
  status_reason: string;
  referral_code: string;
  referred_by: Person | null;
  network: Network;
  posts: number;
  followers: number;
  friends: number;
  watch_minutes: number;
  earnings: Line[];
  applications: { id: string; plan: 'personal' | 'business'; status: ReviewStatus; created_at: string }[];
  entries: Entry[];
};

export type Application = {
  id: string;
  plan: 'personal' | 'business';
  status: ReviewStatus;
  person: Person;
  created_at: string;
  reviewed_at: string | null;
  review_note: string;
  fee: string;
  business_name: string;
  portfolio_url: string;
};

export type ApplicationDetail = Application & {
  document: { url: string; mime: string };
  contact: string;
  joined_at: string;
  referrals: number;
  friends: number;
  posts: number;
  watch_minutes: number;
  earlier: { plan: 'personal' | 'business'; status: ReviewStatus; review_note: string; created_at: string }[];
};

export type Signal = { kind: 'burst' | 'not_set_up' | 'no_watching'; text: string };

export type Referrer = Network & {
  person: Person;
  direct: number;
  earned: string;
  last_joined_at: string | null;
  signals: Signal[];
};

export type ReferralDetail = Referrer & {
  invited: {
    person: Person;
    joined_at: string;
    onboarded: boolean;
    watch_minutes: number;
    seconds_today: number;
    ads_finished: number;
    earned: string;
  }[];
};

export type RewardKind = 'referral_reward' | 'post_reward';

export type Reward = {
  id: string;
  person: Person;
  viewer: Person;
  post: { id: string; title: string };
  advertiser: string;
  amount: string;
  created_at: string;
};

export type Rewards = Page<Reward> & {
  total_paid: string;
  activities: number;
  people: number;
  rate: string;
  top: { person: Person; amount: string; count: number }[];
  series: { date: string; amount: string; count: number }[];
};

export type PostFormat = 'post' | 'song_mtv' | 'video';
export type ReportReason = 'spam' | 'scam' | 'copyright' | 'harassment' | 'adult' | 'violence' | 'other';

export type Media = { url: string; kind: 'image' | 'audio' | 'video'; duration_ms: number };

export type PostRow = {
  id: string;
  format: PostFormat;
  title: string;
  caption: string;
  media: Media | null;
  author: Person;
  created_at: string;
  views: number;
  likes: number;
  comments: number;
  open_reports: number;
  removed_at: string | null;
  removed_reason: string;
  channel: string | null;
  sponsor: string | null;
  challenge: { status: ChallengeStatus; funded: string; target: string } | null;
};

export type PostDetail = PostRow & {
  files: Media[];
  reports: {
    id: string;
    reporter: Person;
    reason: ReportReason;
    detail: string;
    status: 'open' | 'dismissed' | 'upheld';
    created_at: string;
  }[];
};

export type ChallengeStatus = 'active' | 'paid';

export type ChallengeRow = {
  post: { id: string; title: string; removed: boolean };
  owner: Person;
  status: ChallengeStatus;
  /** In dollars. */
  entry: string;
  /** What it cost in NxC that day. null for challenges from before NxC. */
  entry_nxc: string | null;
  target: string;
  funded: string;
  ad_share_bps: number;
  eligible_views: number;
  views_left: number | null;
  created_at: string;
  paid_at: string | null;
};

export type Challenges = Page<ChallengeRow> & {
  running: number;
  completed: number;
  entries: string;
  entries_nxc: string;
  held: string;
  paid_out: string;
  average_ad: string;
};

export type CreatorAd = {
  id: string;
  owner: Person;
  advertiser: string;
  title: string;
  /** The app does not ask for a description, an audience or dates yet. */
  description?: string;
  audience?: string;
  starts_on?: string;
  ends_on?: string;
  format: 'image' | 'video';
  link: string;
  media_url: string | null;
  deal_value: string;
  fee_bps: number;
  fee: string;
  status: ReviewStatus | 'published';
  review_note: string;
  created_at: string;
  post: { id: string; views: number; likes: number } | null;
};

export type NetworkAd = {
  id: string;
  advertiser: string;
  title: string;
  duration_seconds: number;
  revenue_per_view: string;
  active: boolean;
  finished: number;
  revenue: string;
};

export type AdSummary = {
  sourced_fees: string;
  sourced_deals: string;
  network_revenue: string;
  fee_bps: number;
  series: { date: string; network: string; sourced: string }[];
  network: NetworkAd[];
};

export type ChannelRow = {
  id: string;
  name: string;
  description: string;
  owner: Person;
  price: string;
  members: number;
  posts: number;
  gross: string;
  fee: string;
  created_at: string;
};

export type Channels = Page<ChannelRow> & {
  channels: number;
  members: number;
  gross: string;
  platform_fee: string;
  owner_income: string;
  fee_bps: number;
};

export type ChannelDetail = ChannelRow & {
  subscribers: { person: Person; joined_at: string; expires_at: string; active: boolean; paid: string }[];
};

export type AccountKind = 'user' | 'platform' | 'ad_network' | 'challenge_pool' | 'deposits' | 'test_funds' | 'withdrawals' | 'payments';

export type Entry = {
  id: string;
  txn_id: string;
  label: string;
  account: AccountKind;
  coin: Coin;
  person: Person | null;
  amount: string;
  created_at: string;
};

export type Transaction = { id: string; kind: string; created_at: string; entries: Entry[] };

type Totals = { platform: string; wallets: string; pools: string; paid_in: string };
export type Finance = {
  nxd: Totals;
  nxc: Totals;
  withdrawals_held?: string;
  /** Each coin adds up to zero on its own. */
  balanced: boolean;
  flows: (Line & { count: number })[];
};

export type PaymentOption = { id: string; coin: Coin; label: string; account_name: string; address: string; qr_url: string | null };

/** Someone paid outside the app and sent a photo of it. An admin compares the two. */
export type Deposit = {
  id: string;
  coin: Coin;
  amount: string;
  status: ReviewStatus;
  review_note: string;
  person: Person;
  created_at: string;
  reviewed_at: string | null;
  reviewed_by: string | null;
};

export type DepositDetail = Deposit & {
  photo: { url: string; mime: string };
  contact: string;
  joined_at: string;
  balance: string;
  nxc: string;
  options: PaymentOption[];
  earlier: { id: string; coin: Coin; amount: string; status: ReviewStatus; review_note: string; created_at: string }[];
};

export type Coins = {
  nxc_price: string;
  price_changed_at: string | null;
  price_changed_by: string | null;
  challenge_min_entry: string;
  challenge_max_entry: string;
  options: PaymentOption[];
};

export type PayoutStatus = 'pending' | 'approved' | 'paid' | 'rejected' | 'failed';

export type Payout = {
  id: string;
  person: Person;
  amount: string;
  method: string;
  destination: string;
  status: PayoutStatus;
  review_note: string;
  balance: string;
  created_at: string;
  reviewed_at: string | null;
};

/** The rules the app already follows: one row in the API's settings table. */
export type Rules = {
  referral_reward: string;
  post_reward: string;
  watch_seconds: number;
  min_direct_referrals: number;
  network_seconds: number;
  application_fee: string;
  challenge_min_entry: string;
  challenge_max_entry: string;
  challenge_multiplier: number;
  challenge_ad_share_bps: number;
  sourced_ad_fee_bps: number;
  channel_fee_bps: number;
};

/** Rules the owner has not settled. The app does not follow them yet. null means not decided. */
export type DraftRules = {
  referral_deadline_days: number | null;
  plan_length_days: number | null;
  business_min_friends: number | null;
  business_min_samples: number | null;
  withdrawal_min: string | null;
  withdrawal_fee_bps: number | null;
};

export type Settings = {
  rules: Rules;
  drafts: DraftRules;
  /** A new day for rewards starts at midnight in this time zone. */
  day_zone: string;
  updated_at: string | null;
  updated_by: string | null;
};
