import { Coins } from 'lucide-react';
import { Link } from 'react-router';

import type { Reward, RewardKind, Rewards } from '../api/types.ts';
import { DayChart } from '../components/charts.tsx';
import { useApi, useFilters } from '../components/hooks.ts';
import { PageTable } from '../components/table.tsx';
import { Card, Empty, Failed, Money, Note, Page, PersonCell, RangePicker, SearchBox, Stat, Stats, Tabs, When } from '../components/ui.tsx';
import { count, labelOf, utcOffset } from '../lib/format.ts';
import { amount, fromMicros, micros, ONE } from '../lib/money.ts';

const about: Record<RewardKind, { intro: string; who: string }> = {
  referral_reward: { intro: 'Paid to the person who invited the viewer, if they are on Personal or Business and their network reached the goal for that day.', who: 'Referrer' },
  post_reward: { intro: 'Paid to a Business author when someone finishes an ad on their post. Posts in a running challenge fund the challenge instead.', who: 'Author' },
};

export function Commissions() {
  const f = useFilters();
  const kind: RewardKind = f.get('kind') === 'post_reward' ? 'post_reward' : 'referral_reward';
  const days = f.get('days') || '30';
  const list = useApi<Rewards>(f.path('rewards', { kind, days, utc_offset: utcOffset(), q: f.get('q') }));
  const d = list.data;
  const each = d ? micros(d.rate) : 0;
  return (
    <Page title="Commissions" intro="Referral commission and content earnings are two separate programmes with their own rate, totals and records." actions={<RangePicker />}>
      <Tabs label="Programme" value={kind} onChange={(k) => f.set({ kind: k === 'referral_reward' ? null : k })} items={[{ key: 'referral_reward', label: 'Referral commission' }, { key: 'post_reward', label: 'Content earnings' }]} />
      <p className="muted">{about[kind].intro}</p>
      {list.error ? <Card><Failed error={list.error} retry={() => list.refetch()} /></Card> : <>
        <Stats>
          <Stat label={`Paid in ${days} days`} value={d ? amount(d.total_paid) : '–'} unit="NxD" />
          <Stat label="Qualifying activities" value={d ? count(d.activities) : '–'} foot="20 seconds watched and the ad finished" />
          <Stat label="People paid" value={d ? count(d.people) : '–'} />
          <Stat label="Rate for each" value={d ? d.rate : '–'} unit="NxD" foot={each > 0 && `${count(Math.ceil(ONE / each))} activities make 1 NxD`} />
        </Stats>
        <Note>Each activity is paid at once, so nothing is ever “pending”. One person can earn someone a reward only once per post, however often they watch.</Note>
        {d && <div className="grid">
          <div className="c8"><DayChart title={labelOf(kind)} intro="NxD paid each day" kind="bars" dates={d.series.map((s) => s.date)} show={(v) => `${amount(fromMicros(Math.round(v * ONE)))} NxD`} series={[{ name: labelOf(kind), color: kind === 'referral_reward' ? 3 : 4, values: d.series.map((s) => micros(s.amount) / ONE) }]} /></div>
          <Card className="c4" title="Who earned most">
            {d.top.length === 0 ? <p className="muted">Nobody yet.</p> : <ul className="list" style={{ marginTop: -8 }}>{d.top.map((t) => <li key={t.person.id} className="row between"><Link to={`/users?open=${t.person.id}`} style={{ textDecoration: 'none', color: 'inherit', minWidth: 0 }}><PersonCell person={t.person} detail={`${count(t.count)} activities`} /></Link><Money value={t.amount} /></li>)}</ul>}
          </Card>
        </div>}
        <div className="bar"><h2 className="grow">Every payment</h2><SearchBox placeholder={`Search by ${about[kind].who.toLowerCase()}`} /></div>
        <Card pad={false}>
          <PageTable<Reward> list={list} rowKey={(r) => r.id} empty={<Empty icon={Coins} title="No payments here">Try a longer time range, or clear the search.</Empty>} columns={[
            { head: about[kind].who, cell: (r) => <PersonCell person={r.person} /> },
            { head: 'Viewer', cell: (r) => <Link to={`/users?open=${r.viewer.id}`}>@{r.viewer.username}</Link> },
            { head: 'Post', width: '26%', cell: (r) => <Link to={`/content?state=live&open=${r.post.id}`} className="clamp">{r.post.title}</Link> },
            { head: 'Ad', extra: true, cell: (r) => r.advertiser },
            { head: 'Paid, NxD', right: true, cell: (r) => <Money value={r.amount} /> },
            { head: 'When', right: true, cell: (r) => <When at={r.created_at} /> },
          ]} />
        </Card>
      </>}
    </Page>
  );
}
