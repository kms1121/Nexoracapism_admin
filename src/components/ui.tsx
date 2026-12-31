import { AlertTriangle, ArrowDownRight, ArrowUpRight, ChevronDown, ChevronLeft, ChevronRight, CircleAlert, Info, LoaderCircle, Music, Search, X, type LucideIcon } from 'lucide-react';
import { useEffect, useId, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode } from 'react';

import { fileUrl } from '../api/client.ts';
import { messageOf } from '../api/errors.ts';
import type { ChallengeStatus, Coin, Media as File, PayoutStatus, Person, Plan, ReviewStatus, UserStatus } from '../api/types.ts';
import { ago, coinName, count, dateTime, planName } from '../lib/format.ts';
import { amount, short } from '../lib/money.ts';
import { useFilters, useLater, useTitle } from './hooks.ts';

export type Tone = 'plain' | 'good' | 'warn' | 'bad' | 'info' | 'accent' | 'draft';

export function Page({ title, intro, actions, children }: { title: string; intro?: ReactNode; actions?: ReactNode; children: ReactNode }) {
  useTitle(title);
  return (
    <div className="page">
      <header className="head">
        <div><h1>{title}</h1>{intro && <p>{intro}</p>}</div>
        {actions && <div className="row wrap">{actions}</div>}
      </header>
      {children}
    </div>
  );
}

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { kind?: 'plain' | 'primary' | 'danger' | 'quiet'; small?: boolean; busy?: boolean; icon?: LucideIcon };

export function Button({ kind = 'plain', small, busy, icon: Icon, children, className = '', disabled, ...rest }: ButtonProps) {
  const only = !children && Icon;
  return (
    <button type="button" {...rest} disabled={disabled || busy} aria-busy={busy || undefined} className={`btn ${kind} ${small ? 'small' : ''} ${only ? 'icon' : ''} ${className}`}>
      {busy ? <LoaderCircle size={17} className="spin" aria-hidden /> : Icon && <Icon size={small ? 16 : 18} aria-hidden />}
      {children}
    </button>
  );
}

export function Card({ title, intro, actions, children, className = '', pad = true }: { title?: ReactNode; intro?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string; pad?: boolean }) {
  return (
    <section className={`card ${className}`}>
      {title && <div className="card-head"><div><h2>{title}</h2>{intro && <p>{intro}</p>}</div>{actions}</div>}
      {pad ? <div className="pad">{children}</div> : children}
    </section>
  );
}

export function Badge({ tone = 'plain', icon: Icon, children }: { tone?: Tone; icon?: LucideIcon; children: ReactNode }) {
  return <span className={`badge ${tone}`}>{Icon && <Icon size={13} aria-hidden />}{children}</span>;
}

type AnyStatus = ReviewStatus | UserStatus | PayoutStatus | ChallengeStatus | 'published' | 'running' | 'removed' | 'live';
const statuses: Record<AnyStatus, [Tone, string]> = {
  pending: ['warn', 'Waiting'], approved: ['good', 'Approved'], rejected: ['bad', 'Rejected'], published: ['info', 'Published'],
  active: ['good', 'Active'], suspended: ['warn', 'Suspended'], banned: ['bad', 'Banned'],
  paid: ['good', 'Paid'], failed: ['bad', 'Failed'], running: ['info', 'Running'], removed: ['bad', 'Removed'], live: ['good', 'Live'],
};
export function Status({ of, label }: { of: AnyStatus; label?: string }) {
  const [tone, text] = statuses[of];
  return <Badge tone={tone}>{label ?? text}</Badge>;
}
export const PlanBadge = ({ plan }: { plan: Plan }) => <Badge tone={plan === 'business' ? 'accent' : plan === 'personal' ? 'info' : 'plain'}>{planName[plan]}</Badge>;
/** Marks a rule or feature the owner has not settled yet. */
export const Draft = ({ children = 'Not decided yet' }: { children?: ReactNode }) => <span className="badge draft">{children}</span>;

const tints = ['#6550f3', '#1a5fc0', '#0b7a6c', '#a03a7d', '#9a4a14', '#4a5578'];
export function Avatar({ person, size = 36 }: { person: Pick<Person, 'display_name' | 'avatar_url' | 'id'>; size?: number }) {
  const initials = person.display_name.split(' ').map((w) => w[0]).slice(0, 2).join('').toUpperCase();
  const tint = tints[[...person.id].reduce((n, c) => n + c.charCodeAt(0), 0) % tints.length];
  return (
    <span className="avatar" aria-hidden style={{ width: size, height: size, fontSize: size * 0.36, background: tint }}>
      {person.avatar_url ? <img src={fileUrl(person.avatar_url)} alt="" /> : initials}
    </span>
  );
}

export function PersonCell({ person, detail, size }: { person: Person; detail?: ReactNode; size?: number }) {
  return (
    <span className="person">
      <Avatar person={person} size={size} />
      <span><b className="clip">{person.display_name}</b><small className="clip">{detail ?? `@${person.username}`}</small></span>
    </span>
  );
}

/** With a coin, the coin's name is written behind the amount. unit is short for NxD. */
export const Money = ({ value, unit = false, coin = unit ? 'nxd' : undefined, exact = true, sign = false }: { value: string; unit?: boolean; coin?: Coin; exact?: boolean; sign?: boolean }) => (
  <span className="num">{sign && !value.startsWith('-') ? '+' : ''}{exact ? amount(value) : short(value)}{coin && ` ${coinName[coin]}`}</span>
);

/** A picture, video or sound from a post or an ad. In a list only the picture shows, and nothing plays. */
export function Media({ file, alt, still = false }: { file: Pick<File, 'url' | 'kind'>; alt: string; still?: boolean }) {
  const url = fileUrl(file.url);
  // The sample data has a drawing in place of every video.
  if (file.kind === 'image' || url.startsWith('data:')) return <img src={url} alt={alt} loading={still ? 'lazy' : undefined} />;
  if (file.kind === 'audio') return still ? <span className="sound"><Music size={34} strokeWidth={1.6} aria-hidden /></span> : <audio src={url} controls aria-label={alt} />;
  return <video src={url} aria-label={alt} preload="metadata" muted={still} controls={!still} playsInline />;
}
export const When = ({ at }: { at: string }) => <time dateTime={at} title={dateTime(at)}>{ago(at)}</time>;

/** Numbers side by side in one block. */
export const Stats = ({ children }: { children: ReactNode }) => <dl className="stats">{children}</dl>;
export function Stat({ label, value, unit, foot }: { label: ReactNode; value: ReactNode; unit?: string; foot?: ReactNode }) {
  return <div className="stat"><dt>{label}</dt><dd>{value} {unit && <small>{unit}</small>}</dd>{foot && <dd className="foot">{foot}</dd>}</div>;
}
export function Delta({ now, before, days }: { now: number; before: number; days: number }) {
  if (before === 0) return <>No earlier period to compare</>;
  const change = Math.round(((now - before) / before) * 100);
  const Icon = change < 0 ? ArrowDownRight : ArrowUpRight;
  return <><span className={`delta ${change < 0 ? 'down' : 'up'}`}><Icon size={14} aria-hidden />{Math.abs(change)}% {change < 0 ? 'down' : 'up'}</span> on the {days} days before</>;
}

export function Note({ tone = 'info', children }: { tone?: 'info' | 'warn' | 'bad'; children: ReactNode }) {
  const Icon = tone === 'info' ? Info : AlertTriangle;
  return <div className={`note ${tone}`} role={tone === 'bad' ? 'alert' : undefined}><Icon size={18} aria-hidden /><div>{children}</div></div>;
}

export function Empty({ icon: Icon = Search, title, children }: { icon?: LucideIcon; title: string; children?: ReactNode }) {
  return <div className="empty"><Icon size={30} strokeWidth={1.6} aria-hidden /><h3>{title}</h3>{children && <p>{children}</p>}</div>;
}
export function Failed({ error, retry }: { error: unknown; retry: () => void }) {
  return <div className="empty" role="alert"><CircleAlert size={30} strokeWidth={1.6} aria-hidden /><h3>This didn’t load</h3><p>{messageOf(error)}</p><Button onClick={retry}>Try again</Button></div>;
}
export const Bone = ({ w = '100%', h = 14 }: { w?: number | string; h?: number }) => <span className="bone" style={{ width: w, height: h }} />;
export const Bones = ({ rows = 4 }: { rows?: number }) => <div className="stack" role="status" aria-label="Loading">{Array.from({ length: rows }, (_, i) => <Bone key={i} w={`${92 - (i % 3) * 14}%`} h={16} />)}</div>;

type Query<T> = { data: T | undefined; error: unknown; isPending: boolean; isPlaceholderData: boolean; refetch: () => unknown };
/** Shows the loading, failed or finished state of one request. */
export function Loaded<T>({ from, children, rows, wait }: { from: Query<T>; children: (data: T) => ReactNode; rows?: number; wait?: ReactNode }) {
  if (from.error) return <Failed error={from.error} retry={() => from.refetch()} />;
  if (from.data === undefined) return wait ?? <div className="pad"><Bones rows={rows} /></div>;
  return <div className={from.isPlaceholderData ? 'stale' : undefined} aria-busy={from.isPlaceholderData || undefined}>{children(from.data)}</div>;
}

export function Tabs<K extends string>({ label, value, onChange, items }: { label: string; value: K; onChange: (key: K) => void; items: { key: K; label: string; count?: number }[] }) {
  return (
    <div className="tabs" role="tablist" aria-label={label} onKeyDown={(e) => {
      const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
      if (!step) return;
      const next = (items.findIndex((i) => i.key === value) + step + items.length) % items.length;
      onChange(items[next]!.key);
      (e.currentTarget.children[next] as HTMLElement).focus();
    }}>
      {items.map((i) => (
        <button key={i.key} type="button" role="tab" aria-selected={i.key === value} tabIndex={i.key === value ? 0 : -1} onClick={() => onChange(i.key)}>
          {i.label}{i.count ? <span className="pill">{count(i.count)}</span> : null}
        </button>
      ))}
    </div>
  );
}

export function Segments<K extends string>({ label, value, onChange, items }: { label: string; value: K; onChange: (key: K) => void; items: { key: K; label: string }[] }) {
  return <div className="seg" role="group" aria-label={label}>{items.map((i) => <button key={i.key} type="button" aria-pressed={i.key === value} onClick={() => onChange(i.key)}>{i.label}</button>)}</div>;
}

export function Select({ label, value, onChange, items }: { label: string; value: string; onChange: (value: string) => void; items: { key: string; label: string }[] }) {
  return (
    <span className="select">
      <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>{items.map((i) => <option key={i.key} value={i.key}>{i.label}</option>)}</select>
      <ChevronDown size={16} aria-hidden />
    </span>
  );
}

export const RangePicker = () => {
  const { get, set } = useFilters();
  return <Segments label="Time range" value={get('days') || '30'} onChange={(days) => set({ days: days === '30' ? null : days }, { keep: true })} items={[{ key: '7', label: '7 days' }, { key: '30', label: '30 days' }, { key: '90', label: '90 days' }]} />;
};

/** Search that waits for a pause in typing and keeps the text in the address. */
export function SearchBox({ placeholder }: { placeholder: string }) {
  const { get, set } = useFilters();
  const saved = get('q');
  const [text, setText] = useState(saved);
  const later = useLater(text, 250);
  useEffect(() => { if (later !== saved && later === text) set({ q: later.trim() || null }); }, [later]); // eslint-disable-line
  useEffect(() => { setText((now) => (now.trim() === saved ? now : saved)); }, [saved]);
  return (
    <div className="with-icon find">
      <Search size={17} aria-hidden />
      <input className="input" type="text" inputMode="search" aria-label={placeholder} placeholder={placeholder} value={text} onChange={(e) => setText(e.target.value)} />
      {text && <Button small kind="quiet" icon={X} aria-label="Clear search" onClick={() => { setText(''); set({ q: null }); }} />}
    </div>
  );
}

export function Field({ label, hint, error, children, ...input }: { label: string; hint?: ReactNode; error?: string; children?: (props: { id: string; 'aria-invalid': boolean; 'aria-describedby': string }) => ReactNode } & Omit<InputHTMLAttributes<HTMLInputElement>, 'children'>) {
  const id = useId();
  const props = { id, 'aria-invalid': !!error, 'aria-describedby': `${id}-about` };
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {children ? children(props) : <input className="input" {...input} {...props} />}
      <span id={`${id}-about`} className={error ? 'error' : 'hint'} role={error ? 'alert' : undefined}>{error ? <><CircleAlert size={14} aria-hidden />{error}</> : hint}</span>
    </div>
  );
}

export function Meter({ value, max, label, good }: { value: number; max: number; label: string; good?: boolean }) {
  const share = max > 0 ? Math.min(1, value / max) : 1;
  return <div className={`meter ${good ? 'good' : ''}`} role="meter" aria-label={label} aria-valuenow={Math.round(share * 100)} aria-valuemin={0} aria-valuemax={100} aria-valuetext={`${Math.floor(share * 100)}%`}><i style={{ width: `${share === 0 ? 0 : Math.max(2, share * 100)}%` }} /></div>;
}

export function Pager({ page, size, total }: { page: number; size: number; total: number }) {
  const { set } = useFilters();
  const pages = Math.max(1, Math.ceil(total / size));
  if (total <= size) return total > 5 ? <div className="pager"><span>{count(total)} in total</span></div> : null;
  const go = (to: number) => { set({ page: to === 1 ? null : String(to) }, { keep: true }); window.scrollTo({ top: 0 }); };
  return (
    <nav className="pager" aria-label="Pages">
      <span className="num">{count((page - 1) * size + 1)}–{count(Math.min(page * size, total))} of {count(total)}</span>
      <span className="row">
        <Button small icon={ChevronLeft} aria-label="Previous page" disabled={page <= 1} onClick={() => go(page - 1)} />
        <span className="num">Page {page} of {pages}</span>
        <Button small icon={ChevronRight} aria-label="Next page" disabled={page >= pages} onClick={() => go(page + 1)} />
      </span>
    </nav>
  );
}
