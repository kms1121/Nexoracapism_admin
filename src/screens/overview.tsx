import { ArrowDownToLine, BadgeCheck, Briefcase, Landmark, Megaphone, ShieldAlert, type LucideIcon } from 'lucide-react';
import type { CSSProperties } from 'react';
import { Link } from 'react-router';

import type { Overview as Data, QueueKey } from '../api/types.ts';
import { DayChart, Split } from '../components/charts.tsx';
import { useApi, useFilters, useQueues } from '../components/hooks.ts';
import { Bone, Card, Delta, Empty, Loaded, Money, Page, RangePicker, Stat, Stats, When } from '../components/ui.tsx';
import { count, labelOf, lastDays, planName, waited } from '../lib/format.ts';
import { amount, fromMicros, micros, short } from '../lib/money.ts';

const lanes: { key: QueueKey; to: string; label: string; icon: LucideIcon }[] = [
  { key: 'deposits', to: '/deposits', label: 'Deposits', icon: ArrowDownToLine },
  { key: 'kyc', to: '/kyc', label: 'Identity checks', icon: BadgeCheck },
  { key: 'business', to: '/business', label: 'Business applications', icon: Briefcase },
  { key: 'reports', to: '/content', label: 'Reported posts', icon: ShieldAlert },
  { key: 'ads', to: '/advertising?status=pending', label: 'Creator ads', icon: Megaphone },
  { key: 'withdrawals', to: '/finance?tab=withdrawals', label: 'Withdrawals', icon: Landmark },
];
const LATE = 48 * 3_600_000;

function Waiting() {
  const queues = useQueues();
  const loaded = Object.keys(queues).length > 0;
  const total = Object.values(queues).reduce((n, q) => n + q.count, 0);
  // The API leaves out the queues that the app cannot fill yet.
  const shown = loaded ? lanes.filter((l) => queues[l.key]) : lanes.slice(0, 4);
  const late = Object.values(queues).some((q) => q.oldest_at && Date.now() - Date.parse(q.oldest_at) > LATE);
  return (
    <section className="card waiting" aria-label="Waiting for a decision">
      <div className="lead">
        <div><strong>{loaded ? count(total) : '–'}</strong><h2>waiting for a decision</h2></div>
        <p>{!loaded ? 'Counting…' : total === 0 ? 'Nothing is waiting. Nice work.' : late ? 'Some have waited more than two days.' : 'Nobody has waited more than two days.'}</p>
      </div>
      <div className="lanes" style={{ '--lanes': shown.length > 4 ? 3 : shown.length } as CSSProperties}>
        {shown.map(({ key, to, label, icon: Icon }) => {
          const queue = queues[key];
          const isLate = !!queue?.oldest_at && Date.now() - Date.parse(queue.oldest_at) > LATE;
          return (
            <Link key={key} to={to} className="lane">
              <Icon size={22} aria-hidden /><b>{queue ? count(queue.count) : <Bone w={28} h={24} />}</b><span>{label}</span>
              <small className={isLate ? 'late' : ''}>{!queue ? '…' : queue.oldest_at ? `Oldest: ${waited(queue.oldest_at)}` : 'All clear'}</small>
            </Link>
          );
        })}
      </div>
    </section>
  );
}

function Report({ data, days }: { data: Data; days: number }) {
  const dates = data.series.map((d) => d.date);
  const income = (label: string) => data.income.find((i) => i.label === label)!.amount;
  const shared = (label: string) => data.shared.find((i) => i.label === label)!.amount;
  const ads = micros(income('ad_revenue'));
  const kept = ads - data.shared.reduce((n, s) => n + micros(s.amount), 0);
  // NxC has its own price, so it is never added to dollars.
  const dollars = data.income.filter((i) => i.coin === 'nxd');
  const total = dollars.reduce((n, i) => n + micros(i.amount), 0);
  const people = data.plans.free + data.plans.personal + data.plans.business;
  return (
    <div className="stack" style={{ gap: 'var(--s4)' }}>
      <Stats>
        <Stat label="New people" value={count(data.users.new)} foot={<Delta now={data.users.new} before={data.users.new_before} days={days} />} />
        <Stat label="Counted views" value={count(data.views.count)} foot={<Delta now={data.views.count} before={data.views.before} days={days} />} />
        <Stat label="Ads watched to the end" value={count(data.ads_finished.count)} foot={<Delta now={data.ads_finished.count} before={data.ads_finished.before} days={days} />} />
        <Stat label="Platform balance" value={short(data.platform_balance)} unit="NxD" foot={`and ${short(data.platform_nxc)} NxC, right now`} />
      </Stats>
      <div className="grid">
        <div className="c7"><DayChart title="Views and finished ads" intro="A view counts after 20 seconds. Only a finished ad brings in money." kind="lines" dates={dates} whole show={count}
          series={[{ name: 'Counted views', color: 1, values: data.series.map((d) => d.views) }, { name: 'Ads watched to the end', color: 2, values: data.series.map((d) => d.ads_finished) }]} /></div>
        <div className="c5"><DayChart title="New people" intro={`${count(data.users.total)} people in total`} kind="bars" dates={dates} whole show={count} series={[{ name: 'New people', color: 1, values: data.series.map((d) => d.signups) }]} /></div>
        <div className="c5 stack column">
          <Card title="Where ad income went" intro={`${amount(fromMicros(ads))} NxD from ads in the app`}>
            <Split label="Where ad income went" parts={[
              { name: 'Kept by the platform', value: Math.max(0, kept), text: amount(fromMicros(kept)), color: 1 },
              { name: 'Challenge funding', value: micros(shared('challenge_funding')), text: amount(shared('challenge_funding')), color: 2 },
              { name: 'Referral commission', value: micros(shared('referral_reward')), text: amount(shared('referral_reward')), color: 3 },
              { name: 'Content earnings', value: micros(shared('post_reward')), text: amount(shared('post_reward')), color: 4 },
            ]} />
          </Card>
          <Card title="Accounts by plan" intro="Everyone starts on Free">
            <div className="lines">
              {(['free', 'personal', 'business'] as const).map((p) => <div key={p}><Link to={`/users?plan=${p}`}>{planName[p]}</Link><span className="num"><b>{count(data.plans[p])}</b> <span className="dim">{((data.plans[p] / people) * 100).toFixed(1)}%</span></span></div>)}
            </div>
          </Card>
        </div>
        <div className="c7 stack column">
          <Card title="Platform income" intro={`Last ${days} days, before sharing, in NxD`}>
            <div className="lines total">
              {dollars.map((i) => <div key={i.label}><span>{labelOf(i.label)}</span><Money value={i.amount} exact={false} /></div>)}
              <div><span>Total</span><Money value={fromMicros(total)} exact={false} /></div>
            </div>
            <div className="lines">{data.income.filter((i) => i.coin === 'nxc').map((i) => <div key={i.label}><span className="muted">{labelOf(i.label)}, paid in NxC</span><Money value={i.amount} coin="nxc" exact={false} /></div>)}</div>
          </Card>
          <Card title="What admins did lately" intro="Every decision is kept, with who made it and why">
            {data.actions.length === 0 ? <Empty title="Nothing yet" /> : (
              <ul className="list" style={{ marginTop: -8 }}>
                {data.actions.slice(0, 6).map((a) => <li key={a.id}><div className="row between"><span className="strong break">{a.text}</span><span className="dim small" style={{ whiteSpace: 'nowrap' }}><When at={a.created_at} /></span></div><p className="muted small break">{a.admin}{a.note && `: ${a.note}`}</p></li>)}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}

export function Overview() {
  const days = Number(useFilters().get('days') || 30);
  const data = useApi<Data>(`overview?${lastDays(days)}`);
  return (
    <Page title="Overview">
      <Waiting />
      <div className="row between wrap"><h2>How the platform is doing</h2><RangePicker /></div>
      <Loaded from={data} rows={8}>{(d) => <Report data={d} days={days} />}</Loaded>
    </Page>
  );
}
