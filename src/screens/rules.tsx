import { RotateCcw } from 'lucide-react';
import { useEffect, useId, useMemo, useState, type ReactNode } from 'react';
import { useBlocker } from 'react-router';

import type { Challenges, DraftRules, Rules as RuleSet, Settings } from '../api/types.ts';
import { useApi, useChange } from '../components/hooks.ts';
import { Confirm } from '../components/overlay.tsx';
import { Badge, Button, Card, Draft, Loaded, Note, Page } from '../components/ui.tsx';
import { ago, count } from '../lib/format.ts';
import { amount, bps, fromMicros, toMicros, ONE } from '../lib/money.ts';

type Kind = 'nxd' | 'percent' | 'count';
type Rule = { key: string; label: string; help: string; kind: Kind; unit: string; min?: number; max?: number; draft?: boolean };

const sections: { title: string; intro: string; rules: Rule[] }[] = [
  { title: 'Upgrades and referrals', intro: 'What someone needs for a Personal or Business account.', rules: [
    { key: 'application_fee', label: 'Application fee', help: 'Paid for each application, Personal and Business. Not refunded.', kind: 'nxd', unit: 'NxD' },
    { key: 'min_direct_referrals', label: 'Direct referrals needed', help: 'People who joined with their code. The same people count for both upgrades.', kind: 'count', unit: 'people', min: 0, max: 1000 },
    { key: 'referral_deadline_days', label: 'Deadline to qualify', help: 'How long someone has to bring in their referrals.', kind: 'count', unit: 'days', min: 1, max: 3650, draft: true },
    { key: 'plan_length_days', label: 'How long an upgrade lasts', help: 'The spec says US$2 per year. The app charges once and the upgrade has no end.', kind: 'count', unit: 'days', min: 1, max: 3650, draft: true },
  ] },
  { title: 'Business requirements', intro: 'What reviewers look for. The app doesn’t check these itself.', rules: [
    { key: 'business_min_friends', label: 'Friends', help: 'The spec says about 200 to 300.', kind: 'count', unit: 'friends', min: 0, max: 100_000, draft: true },
    { key: 'business_min_samples', label: 'Unpaid content samples', help: 'The spec says 3 to 10. The app asks for one portfolio link.', kind: 'count', unit: 'samples', min: 0, max: 100, draft: true },
  ] },
  { title: 'Rewards for watching', intro: 'Paid when someone watches long enough and finishes the ad. Changes apply to the next view.', rules: [
    { key: 'watch_seconds', label: 'Watch time before an ad', help: 'For songs and videos only playing time counts.', kind: 'count', unit: 'seconds', min: 1, max: 600 },
    { key: 'network_seconds', label: 'Daily goal for referral commission', help: 'Everyone below a person must watch this long together each day before commission opens. A new day starts at midnight in the app’s time zone.', kind: 'count', unit: 'seconds', min: 0, max: 86_400 },
    { key: 'referral_reward', label: 'Referral commission', help: 'To the person who invited the viewer.', kind: 'nxd', unit: 'NxD' },
    { key: 'post_reward', label: 'Content earning', help: 'To the Business author of the post. Separate from referral commission.', kind: 'nxd', unit: 'NxD' },
  ] },
  { title: 'Challenges', intro: 'Challenges that already started keep the terms they started with.', rules: [
    { key: 'challenge_min_entry', label: 'Smallest entry', help: 'In dollars. People pay it in NxC, at the price on the Coins page.', kind: 'nxd', unit: 'US$' },
    { key: 'challenge_max_entry', label: 'Largest entry', help: '', kind: 'nxd', unit: 'US$' },
    { key: 'challenge_multiplier', label: 'Target', help: 'The reward, as a multiple of the entry.', kind: 'count', unit: 'times', min: 1, max: 100 },
    { key: 'challenge_ad_share_bps', label: 'Ad income that fills the target', help: 'From every ad finished on that post.', kind: 'percent', unit: '%' },
  ] },
  { title: 'Platform fees', intro: 'What the platform keeps.', rules: [
    { key: 'sourced_ad_fee_bps', label: 'Creator ads', help: 'Ads already submitted keep the fee they were submitted with.', kind: 'percent', unit: '%' },
    { key: 'channel_fee_bps', label: 'Subscriptions', help: 'Applies to the next payment.', kind: 'percent', unit: '%' },
  ] },
  { title: 'Withdrawals', intro: 'Wait for a payment provider before settling these.', rules: [
    { key: 'withdrawal_min', label: 'Smallest withdrawal', help: 'Small payouts can cost more to send than they are worth.', kind: 'nxd', unit: 'NxD', draft: true },
    { key: 'withdrawal_fee_bps', label: 'Withdrawal fee', help: '', kind: 'percent', unit: '%', draft: true },
  ] },
];
const all = sections.flatMap((s) => s.rules);
const defaults: Record<string, string> = {
  application_fee: '2', min_direct_referrals: '5', watch_seconds: '20', network_seconds: '120', referral_reward: '0.00005', post_reward: '0.00005', challenge_min_entry: '1', challenge_max_entry: '100', challenge_multiplier: '10',
  challenge_ad_share_bps: '70', sourced_ad_fee_bps: '30', channel_fee_bps: '40', referral_deadline_days: '', plan_length_days: '', business_min_friends: '200', business_min_samples: '3', withdrawal_min: '', withdrawal_fee_bps: '',
};

type Form = Record<string, string>;
const toForm = (s: Settings): Form => Object.fromEntries(all.map((r) => {
  const value = (r.draft ? s.drafts[r.key as keyof DraftRules] : s.rules[r.key as keyof RuleSet]) ?? '';
  return [r.key, value === '' ? '' : r.kind === 'percent' ? String(Number(value) / 100) : String(value)];
}));

export function problem(r: Rule, text: string): string | undefined {
  const value = text.trim();
  if (value === '') return r.draft ? undefined : 'Enter a value.';
  if (r.kind === 'nxd') return toMicros(value) === null ? 'Enter an amount with up to 6 decimals.' : undefined;
  if (r.kind === 'percent') return /^\d{1,3}(\.\d{1,2})?$/.test(value) && Number(value) <= 100 ? undefined : 'Enter 0 to 100, with up to 2 decimals.';
  const n = Number(value);
  return /^\d+$/.test(value) && n >= r.min! && n <= r.max! ? undefined : `Enter a whole number from ${count(r.min!)} to ${count(r.max!)}.`;
}
const send = (r: Rule, text: string): string | number | null => {
  const value = text.trim();
  if (value === '') return null;
  return r.kind === 'nxd' ? fromMicros(toMicros(value)!) : r.kind === 'percent' ? Math.round(Number(value) * 100) : Number(value);
};
const read = (r: Rule, text: string) => (text.trim() === '' ? 'not decided' : r.unit === '%' ? `${text}%` : `${text} ${r.unit}`);

export function PlatformRules() {
  const settings = useApi<Settings>('settings');
  return (
    <Page title="Platform rules" intro="Fees, rewards and requirements. Rules marked “Not decided yet” are placeholders: the app doesn’t follow them.">
      <Loaded from={settings} rows={10}>{(s) => <Editor key={s.updated_at} settings={s} />}</Loaded>
    </Page>
  );
}

function Editor({ settings }: { settings: Settings }) {
  const saved = useMemo(() => toForm(settings), [settings]);
  const [form, setForm] = useState(saved);
  const [asking, setAsking] = useState(false);
  const change = useChange(() => setAsking(false));
  const changed = all.filter((r) => form[r.key]!.trim() !== saved[r.key]);
  const problems: Record<string, string | undefined> = Object.fromEntries(all.map((r) => [r.key, problem(r, form[r.key]!)]));
  if (!problems.challenge_min_entry && !problems.challenge_max_entry && toMicros(form.challenge_min_entry!)! > toMicros(form.challenge_max_entry!)!) problems.challenge_max_entry = 'Must be at least the smallest entry.';
  const wrong = Object.values(problems).filter(Boolean).length;
  const dirty = changed.length > 0 && !change.isPending;
  const blocker = useBlocker(dirty);
  useEffect(() => {
    if (!dirty) return;
    const stay = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', stay);
    return () => window.removeEventListener('beforeunload', stay);
  }, [dirty]);
  const lines = changed.map((r) => ({ label: r.label, from: read(r, saved[r.key]!), to: read(r, form[r.key]!) }));
  const save = () => {
    const pick = (draft: boolean) => Object.fromEntries(all.filter((r) => !!r.draft === draft).map((r) => [r.key, send(r, form[r.key]!)]));
    change.mutate({ method: 'PUT', path: 'settings', body: { rules: pick(false), drafts: pick(true), seen: settings.updated_at }, done: 'Saved the new rules' });
  };
  return (
    <div className="rules">
      <div className="stack" style={{ gap: 'var(--s4)' }}>
        {sections.map((s) => (
          <Card key={s.title} title={s.title} intro={s.intro} pad={false}>
            <div style={{ height: 16 }} />
            {s.rules.map((r) => <Row key={r.key} rule={r} value={form[r.key]!} was={saved[r.key]!} error={problems[r.key]} onChange={(value) => setForm({ ...form, [r.key]: value })} />)}
          </Card>
        ))}
        <div className="row between wrap small muted">
          <span>{settings.updated_at ? `Last changed ${ago(settings.updated_at)} by ${settings.updated_by}.` : 'Never changed. These are the starting values.'}</span>
          <Button small kind="quiet" icon={RotateCcw} onClick={() => setForm(defaults)}>Fill in the starting values</Button>
        </div>
        {changed.length > 0 && (
          <div className="savebar" role="region" aria-label="Unsaved changes">
            <span className="grow strong">{wrong ? `Fix ${wrong} ${wrong === 1 ? 'value' : 'values'} to save` : `${changed.length} unsaved ${changed.length === 1 ? 'change' : 'changes'}`}</span>
            <Button onClick={() => setForm(saved)}>Undo</Button>
            <Button kind="primary" disabled={wrong > 0} onClick={() => setAsking(true)}>Review and save</Button>
          </div>
        )}
      </div>
      <aside><Meaning form={form} valid={wrong === 0} /></aside>
      <Confirm busy={change.isPending} onClose={() => setAsking(false)} onYes={save} ask={asking ? {
        title: `Change ${lines.length} ${lines.length === 1 ? 'rule' : 'rules'}?`, action: 'Save changes',
        text: <><div className="lines" style={{ color: 'var(--text)' }}>{lines.map((l) => <div key={l.label}><span>{l.label}</span><span className="num" style={{ textAlign: 'right' }}><span className="dim">{l.from}</span> → <b>{l.to}</b></span></div>)}</div><p style={{ marginTop: 10 }}>This affects everyone, and is kept in the admin log.</p></>,
      } : null} />
      <Confirm onClose={() => blocker.reset?.()} onYes={() => blocker.proceed?.()} ask={blocker.state === 'blocked' ? { title: 'Leave without saving?', action: 'Leave', danger: true, text: 'Your changes to the rules will be lost.' } : null} />
    </div>
  );
}

function Row({ rule: r, value, was, error, onChange }: { rule: Rule; value: string; was: string; error?: string; onChange: (value: string) => void }) {
  const id = useId();
  const isChanged = value.trim() !== was;
  return (
    <div className="rule">
      <div><label htmlFor={id}>{r.label}{r.draft && <Draft />}{isChanged && !error && <Badge tone="accent">Changed</Badge>}</label>{r.help && <p id={`${id}-help`}>{r.help}</p>}</div>
      <div className="field">
        <div className="affix" data-bad={!!error}>
          <input id={id} className="input" inputMode={r.kind === 'count' ? 'numeric' : 'decimal'} autoComplete="off" value={value} placeholder={r.draft ? 'Not set' : ''} aria-invalid={!!error} aria-describedby={`${id}-error ${id}-help`} onChange={(e) => onChange(e.target.value)} />
          <span>{r.unit}</span>
        </div>
        {error && <span id={`${id}-error`} className="error" role="alert">{error}</span>}
      </div>
    </div>
  );
}

/** Works out what the numbers in the form lead to, before anyone saves them. */
function Meaning({ form, valid }: { form: Form; valid: boolean }) {
  const average = toMicros(useApi<Challenges>('challenges').data?.average_ad ?? '') ?? 0;
  let body: ReactNode = <p className="muted">Fix the values marked in red to see this.</p>;
  if (valid) {
    const [referral, post] = [toMicros(form.referral_reward!)!, toMicros(form.post_reward!)!];
    const share = Math.round(Number(form.challenge_ad_share_bps) * 100);
    // A normal post pays both rewards. A challenge post pays the referrer and fills the pool.
    const normal = referral + post;
    const challenge = share >= 10_000 ? (referral > 0 ? Infinity : 0) : Math.ceil((referral * 10_000) / (10_000 - share));
    const need = Math.max(normal, challenge);
    const each = bps(average, share);
    const target = 10 * ONE * Number(form.challenge_multiplier);
    const line = (label: string, value: ReactNode) => <div><span className="muted">{label}</span><b className="num" style={{ textAlign: 'right' }}>{value}</b></div>;
    body = (
      <>
        <div className="lines">
          {line('One finished ad must bring in at least', need === Infinity ? 'Not possible' : `${amount(fromMicros(need))} NxD`)}
          {line('It brings in now, on average', average ? `${amount(fromMicros(average))} NxD` : 'No ads')}
          {line('Finished ads for a referrer to earn 1 NxD', referral ? count(Math.ceil(ONE / referral)) : 'Never')}
          {line(`Viewers to turn a US$10 entry into US$${count(target / ONE)}`, each ? count(Math.ceil(target / each)) : 'Never')}
        </div>
        {average > 0 && need > average && <Note tone="bad"><b>These rules lose money.</b> Ads bring in less than the rewards pay out, so rewards would be skipped.</Note>}
      </>
    );
  }
  return <Card title="What this leads to" intro="Worked out from the values on this page and the last 30 days of ads"><div className="stack">{body}</div></Card>;
}
