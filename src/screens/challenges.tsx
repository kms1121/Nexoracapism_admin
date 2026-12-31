import { Target } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';

import type { ChallengeRow, Challenges as Data, Settings } from '../api/types.ts';
import { useApi, useFilters } from '../components/hooks.ts';
import { Drawer } from '../components/overlay.tsx';
import { PageTable } from '../components/table.tsx';
import { Badge, Card, Empty, Failed, Meter, Money, Note, Page, PersonCell, SearchBox, Stat, Stats, Status, Tabs, When } from '../components/ui.tsx';
import { count, dateTime } from '../lib/format.ts';
import { amount, bps, fromMicros, micros, percent, short } from '../lib/money.ts';

const progress = (c: ChallengeRow) => {
  const share = Math.floor((micros(c.funded) / micros(c.target)) * 1000) / 10;
  return share === 0 && micros(c.funded) > 0 ? '<0.1%' : `${share}%`;
};

export function Challenges() {
  const f = useFilters();
  const list = useApi<Data>(f.path('challenges', { status: f.get('status'), q: f.get('q') }));
  const rules = useApi<Settings>('settings').data?.rules;
  const [open, setOpen] = useState<ChallengeRow | null>(null);
  const d = list.data;
  const each = d && rules ? bps(micros(d.average_ad), rules.challenge_ad_share_bps) : 0;
  const example = rules && each ? Math.ceil((10_000_000 * rules.challenge_multiplier) / each) : 0;
  return (
    <Page title="Challenges" intro="A Business account pays an entry and aims for a larger reward. The reward is paid only when ad income on that post has filled the whole target.">
      {list.error ? <Card><Failed error={list.error} retry={() => list.refetch()} /></Card> : <>
        <Stats>
          <Stat label="Running" value={d ? count(d.running) : '–'} />
          <Stat label="Completed" value={d ? count(d.completed) : '–'} />
          <Stat label="Entries paid" value={d ? short(d.entries_nxc) : '–'} unit="NxC" foot={d && `US$${short(d.entries)} at the price of each day`} />
          <Stat label="Held in pools" value={d ? short(d.held) : '–'} unit="NxD" foot="Real ad income, not promises" />
          <Stat label="Rewards paid out" value={d ? short(d.paid_out) : '–'} unit="NxD" />
        </Stats>
        {d && rules && example > 0 && <Note tone="warn"><b>Targets are far away at today’s ad prices.</b> A finished ad brings in {amount(d.average_ad)} NxD on average, so a US$10 entry needs about {count(example)} different viewers to reach {10 * rules.challenge_multiplier} NxD. Each person counts once per post. Never show a reward as guaranteed.</Note>}
        <Tabs label="Status" value={f.get('status') || 'all'} onChange={(s) => f.set({ status: s === 'all' ? null : s })} items={[{ key: 'all', label: 'All' }, { key: 'active', label: 'Running' }, { key: 'paid', label: 'Completed' }]} />
        <div className="bar"><SearchBox placeholder="Search by owner" /></div>
        <Card pad={false}>
          <PageTable<ChallengeRow> list={list} rowKey={(c) => c.post.id} openId={open?.post.id} onOpen={setOpen} empty={<Empty icon={Target} title="No challenges here">Try another tab, or clear the search.</Empty>} columns={[
            { head: 'Owner', cell: (c) => <PersonCell person={c.owner} detail={c.post.title} /> },
            { head: 'Status', cell: (c) => <span className="row"><Status of={c.status} label={c.status === 'active' ? 'Running' : 'Paid out'} />{c.post.removed && <Badge tone="bad">Post removed</Badge>}</span> },
            { head: 'Funded', width: 220, cell: (c) => <div className="stack tight" style={{ minWidth: 136 }}><span className="num small">{short(c.funded)} of {short(c.target)} · {progress(c)}</span><Meter value={micros(c.funded)} max={micros(c.target)} good={c.status === 'paid'} label="Funded" /></div> },
            { head: 'Entry', right: true, cell: (c) => <EntryPaid c={c} /> },
            { head: 'Eligible views', right: true, extra: true, cell: (c) => count(c.eligible_views) },
            { head: 'Views still needed', right: true, cell: (c) => (c.status === 'paid' ? '0' : c.views_left === null ? 'No ads' : `About ${count(c.views_left)}`) },
            { head: 'Started', right: true, extra: true, cell: (c) => <When at={c.created_at} /> },
          ]} />
        </Card>
      </>}
      <Drawer open={open !== null} title="Challenge" onClose={() => setOpen(null)}>{open && <Detail c={open} average={d?.average_ad ?? '0'} />}</Drawer>
    </Page>
  );
}

/** Challenges are paid in NxC. The ones from before NxC were paid in dollars. */
const EntryPaid = ({ c }: { c: ChallengeRow }) => <span><Money value={c.entry_nxc ?? c.entry} coin={c.entry_nxc ? 'nxc' : 'nxd'} />{c.entry_nxc && <><br /><span className="dim small">US${amount(c.entry)}</span></>}</span>;

function Detail({ c, average }: { c: ChallengeRow; average: string }) {
  const each = fromMicros(bps(micros(average), c.ad_share_bps));
  return (
    <div className="stack loose">
      <div className="row between"><PersonCell person={c.owner} size={44} /><Link to={`/content?state=${c.post.removed ? 'removed' : 'live'}&open=${c.post.id}`}>See the post</Link></div>
      <section className="stack">
        <div className="row between"><h3 className="break">{c.post.title}</h3><Status of={c.status} label={c.status === 'active' ? 'Running' : 'Paid out'} /></div>
        <Meter value={micros(c.funded)} max={micros(c.target)} good={c.status === 'paid'} label="Funded" />
        <p><b className="num">{amount(c.funded)}</b> of {amount(c.target)} NxD funded, {progress(c)}</p>
      </section>
      <section><h3>How it adds up</h3>
        <div className="lines">
          <div><span className="muted">Entry paid{c.entry_nxc && `, worth US$${amount(c.entry)} that day`}</span><Money value={c.entry_nxc ?? c.entry} coin={c.entry_nxc ? 'nxc' : 'nxd'} /></div>
          <div><span className="muted">Target, {micros(c.target) / micros(c.entry)} times the entry</span><Money value={c.target} unit /></div>
          <div><span className="muted">Share of each finished ad</span><span>{percent(c.ad_share_bps)}</span></div>
          <div><span className="muted">Eligible views so far</span><span className="num">{count(c.eligible_views)}</span></div>
          {c.status === 'active' && <>
            <div><span className="muted">One view adds, at today’s average</span><Money value={each} unit /></div>
            <div><span className="muted">Views still needed</span><b>{c.views_left === null ? 'Can’t tell without ads' : `About ${count(c.views_left)}`}</b></div>
          </>}
          <div><span className="muted">Started</span><span>{dateTime(c.created_at)}</span></div>
          {c.paid_at && <div><span className="muted">Paid out</span><span>{dateTime(c.paid_at)}</span></div>}
        </div>
      </section>
      <p className="muted small">The entry, target and share were fixed when this challenge started. Changing the platform rules doesn’t change it. While it runs, the post doesn’t earn the regular content reward.</p>
    </div>
  );
}
