import type { Coin, Plan, PostFormat, ReportReason } from '../api/types.ts';

const day = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
const dayShort = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' });
const full = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

/** A plain day such as 2026-12-30 has no time zone, so read it as that day here, not in London. */
const read = (iso: string) => new Date(iso.length === 10 ? `${iso}T00:00` : iso);
export const date = (iso: string) => day.format(read(iso));
export const dateShort = (iso: string) => dayShort.format(read(iso));
/** Today here, as 2026-12-30. */
export function today(now = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}
/** This time zone, in minutes ahead of UTC, so the API groups days the way the admin sees them. */
export const utcOffset = () => String(-new Date().getTimezoneOffset());
export const lastDays = (n: number | string) => `days=${n}&utc_offset=${utcOffset()}`;
export const dateTime = (iso: string) => full.format(new Date(iso));

/** "3 hours ago", then a date after a month. */
export function ago(iso: string, now = Date.now()): string {
  const minutes = Math.round((now - new Date(iso).getTime()) / 60_000);
  const plural = (n: number, unit: string) => `${n} ${unit}${n === 1 ? '' : 's'} ago`;
  if (minutes < 1) return 'just now';
  if (minutes < 60) return plural(minutes, 'minute');
  if (minutes < 60 * 24) return plural(Math.floor(minutes / 60), 'hour');
  if (minutes < 60 * 24 * 31) return plural(Math.floor(minutes / 1440), 'day');
  return date(iso);
}

/** "3 days", for how long something has waited. */
export function waited(iso: string, now = Date.now()): string {
  return ago(iso, now).replace(' ago', '').replace('just now', 'under a minute');
}

export const count = (n: number) => n.toLocaleString('en-US');
/** "1 view", "2 views" */
export const many = (n: number, one: string) => `${count(n)} ${one}${n === 1 ? '' : 's'}`;

export function minutes(n: number): string {
  const whole = Math.floor(n);
  return whole < 60 ? `${whole} min` : `${Math.floor(whole / 60)} h ${whole % 60} min`;
}

export function duration(ms: number): string {
  const seconds = Math.round(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

export const coinName: Record<Coin, string> = { nxd: 'NxD', nxc: 'NxC' };
export const planName: Record<Plan, string> = { free: 'Free', personal: 'Personal', business: 'Business' };
export const formatName: Record<PostFormat, string> = { post: 'Post', song_mtv: 'Music', video: 'Video' };

export const reasonName: Record<ReportReason, string> = {
  spam: 'Spam',
  scam: 'Scam or fraud',
  copyright: 'Copyright',
  harassment: 'Harassment',
  adult: 'Adult content',
  violence: 'Violence',
  other: 'Something else',
};

/** What each ledger label means, in words an admin would use. */
export const labelName: Record<string, string> = {
  ad_revenue: 'Ad income',
  referral_reward: 'Referral commission',
  post_reward: 'Content earning',
  challenge_entry: 'Challenge entry',
  challenge_funding: 'Challenge funding',
  challenge_payout: 'Challenge reward',
  application_fee: 'Application fee',
  sourced_ad_fee: 'Creator ad fee',
  channel_payment: 'Subscription payment',
  channel_income: 'Subscription income',
  channel_fee: 'Subscription fee',
  deposit: 'Deposit',
  test_funds: 'Test money',
  withdrawal: 'Withdrawal',
  withdrawal_returned: 'Withdrawal returned',
};
export const labelOf = (label: string) => labelName[label] ?? label.replaceAll('_', ' ');
