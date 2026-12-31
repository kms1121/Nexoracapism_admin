import { Check, ExternalLink, Megaphone, X } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';

import type { AdSummary, CreatorAd, NetworkAd } from '../api/types.ts';
import { DayChart } from '../components/charts.tsx';
import { useApi, useChange, useFilters, useQueues } from '../components/hooks.ts';
import { Confirm, Drawer } from '../components/overlay.tsx';
import { ApiTable, Rows } from '../components/table.tsx';
import { Badge, Button, Card, Empty, Loaded, Media, Money, Note, Page, PersonCell, RangePicker, SearchBox, Select, Stat, Stats, Status, Tabs, When } from '../components/ui.tsx';
import { count, date, lastDays, many } from '../lib/format.ts';
import { amount, fromMicros, micros, percent, short, ONE } from '../lib/money.ts';

export function Advertising() {
  const f = useFilters();
  const days = f.get('days') || '30';
  const tab = f.get('tab') || 'creator';
  const summary = useApi<AdSummary>(`ads?${lastDays(days)}`);
  const waiting = useQueues().ads?.count;
  const money = (values: string[]) => values.map((v) => micros(v) / ONE);
  const nxd = (v: number) => `${amount(fromMicros(Math.round(v * ONE)))} NxD`;
  const dates = (s: AdSummary) => s.series.map((d) => d.date);
  return (
    <Page title="Advertising" intro="Ads that creators bring themselves, and the ads shown to viewers after 20 seconds." actions={<RangePicker />}>
      <Loaded from={summary} rows={5}>{(s) => (
        <div className="stack" style={{ gap: 'var(--s4)' }}>
          <Stats>
            <Stat label="Creator ad fees" value={short(s.sourced_fees)} unit="NxD" foot={`From deals worth ${short(s.sourced_deals)} NxD`} />
            <Stat label="Income from ads in the app" value={short(s.network_revenue)} unit="NxD" />
            <Stat label="Platform fee now" value={percent(s.fee_bps)} foot={<><Link to="/rules">Change it</Link>. Creators keep {percent(10_000 - s.fee_bps)}.</>} />
          </Stats>
          <div className="grid">
            {/* Two charts, because one deal brings in more than a month of ads in the app and would flatten them. */}
            <div className="c6"><DayChart title="Creator ad fees" intro="NxD each day, taken when an ad is published" kind="bars" dates={dates(s)} show={nxd} series={[{ name: 'Creator ad fees', color: 1, values: money(s.series.map((d) => d.sourced)) }]} /></div>
            <div className="c6"><DayChart title="Income from ads in the app" intro="NxD each day, before rewards are paid" kind="bars" dates={dates(s)} show={nxd} series={[{ name: 'Ads in the app', color: 2, values: money(s.series.map((d) => d.network)) }]} /></div>
          </div>
        </div>
      )}</Loaded>
      <Tabs label="Ads" value={tab} onChange={(t) => f.set({ tab: t === 'creator' ? null : t, status: null, q: null })} items={[{ key: 'creator', label: 'Creator ads', count: waiting }, { key: 'network', label: 'Ads in the app' }]} />
      {tab === 'network' ? <Loaded from={summary} rows={5}>{(s) => <Network ads={s.network} />}</Loaded> : <CreatorAds />}
    </Page>
  );
}

function Network({ ads }: { ads: NetworkAd[] }) {
  const change = useChange();
  return (
    <div className="stack">
      <Note>These rows stand in for a real ad supplier. <span className="badge draft">Supplier not chosen yet</span> Reward rules only work when one finished ad brings in more than it pays out.</Note>
      <Card pad={false}>
        <Rows rows={ads} rowKey={(a) => a.id} columns={[
          { head: 'Advertiser', cell: (a) => <span><b>{a.advertiser}</b><br /><span className="muted small">{a.title}</span></span> },
          { head: 'Length', right: true, cell: (a) => `${a.duration_seconds} s` },
          { head: 'Pays per finished ad', right: true, cell: (a) => <Money value={a.revenue_per_view} /> },
          { head: 'Finished', right: true, cell: (a) => count(a.finished) },
          { head: 'Income, NxD', right: true, cell: (a) => <Money value={a.revenue} exact={false} /> },
          { head: 'Showing', right: true, cell: (a) => <label className="row" style={{ justifyContent: 'flex-end' }}><span className="small muted">{a.active ? 'On' : 'Paused'}</span><input type="checkbox" className="switch" aria-label={`Show the ad from ${a.advertiser}`} checked={a.active} disabled={change.isPending} onChange={(e) => change.mutate({ path: `ads/${a.id}/active`, body: { active: e.target.checked }, done: e.target.checked ? `${a.advertiser} is showing` : `Paused ${a.advertiser}` })} /></label> },
        ]} />
      </Card>
    </div>
  );
}

function CreatorAds() {
  const f = useFilters();
  return (
    <>
      <div className="bar">
        <SearchBox placeholder="Advertiser, title or creator" />
        <Select label="Status" value={f.get('status')} onChange={(status) => f.set({ status })} items={[{ key: '', label: 'Any status' }, { key: 'pending', label: 'Waiting' }, { key: 'approved', label: 'Approved' }, { key: 'published', label: 'Published' }, { key: 'rejected', label: 'Rejected' }]} />
      </div>
      <Card pad={false}>
        <ApiTable<CreatorAd> path={f.path('creator-ads', { status: f.get('status'), q: f.get('q') })} rowKey={(a) => a.id} openId={f.open} onOpen={(a) => f.setOpen(a.id)}
          empty={<Empty icon={Megaphone} title={f.get('status') === 'pending' ? 'No ads are waiting' : 'Nothing matches'}>{f.get('status') === 'pending' ? 'Ads that creators submit show up here, oldest first.' : 'Try another filter or search.'}</Empty>}
          columns={[
            { head: 'Campaign', cell: (a) => <span><b>{a.title}</b><br /><span className="muted small">{a.advertiser}</span></span> },
            { head: 'Creator', cell: (a) => <PersonCell person={a.owner} size={30} /> },
            { head: 'Status', cell: (a) => <Status of={a.status} /> },
            { head: 'Deal, NxD', right: true, cell: (a) => <Money value={a.deal_value} /> },
            { head: 'Our fee, NxD', right: true, cell: (a) => <Money value={a.fee} /> },
            { head: 'Submitted', right: true, cell: (a) => <When at={a.created_at} /> },
          ]} />
      </Card>
      <AdDrawer id={f.open} onClose={() => f.setOpen(null)} />
    </>
  );
}

function AdDrawer({ id, onClose }: { id: string | null; onClose: () => void }) {
  const ad = useApi<CreatorAd>(id && `creator-ads/${id}`);
  const [ask, setAsk] = useState<'approve' | 'reject' | null>(null);
  const change = useChange(() => { setAsk(null); onClose(); });
  const a = ad.data?.id === id ? ad.data : undefined;
  return (
    <>
      <Drawer open={id !== null} title="Creator ad" onClose={onClose} footer={a?.status === 'pending' && <><Button kind="primary" icon={Check} onClick={() => setAsk('approve')}>Approve</Button><Button icon={X} onClick={() => setAsk('reject')}>Reject</Button></>}>
        <Loaded from={{ ...ad, data: a, isPlaceholderData: false }} rows={8}>{(x) => (
          <div className="stack loose">
            {x.media_url && <figure className="shot"><Media file={{ url: x.media_url, kind: x.format }} alt={`Advertisement for ${x.advertiser}`} /></figure>}
            <div className="row between" style={{ alignItems: 'start' }}><div><h2 className="break">{x.title}</h2><p className="muted">{x.advertiser}</p></div><Status of={x.status} /></div>
            {x.review_note && <Note tone="warn"><b>What the creator was told:</b> {x.review_note}</Note>}
            {x.description && <p>{x.description}</p>}
            <div className="row between"><PersonCell person={x.owner} /><Link to={`/users?open=${x.owner.id}`}>See account</Link></div>
            <dl className="facts">
              <div><dt>Format</dt><dd>{x.format === 'image' ? 'Image' : 'Video'}</dd></div>
              {x.audience && <div><dt>Audience</dt><dd>{x.audience}</dd></div>}
              {x.starts_on && x.ends_on && <div><dt>Runs</dt><dd>{date(x.starts_on)} to {date(x.ends_on)}</dd></div>}
              <div><dt>Opens</dt><dd><a href={x.link} target="_blank" rel="noreferrer noopener">{x.link.replace('https://', '')} <ExternalLink size={13} style={{ display: 'inline' }} aria-hidden /></a></dd></div>
              {x.post && <div><dt>Results</dt><dd>{many(x.post.views, 'view')}, {many(x.post.likes, 'like')}</dd></div>}
            </dl>
            <section><h3>The deal</h3>
              <div className="lines total">
                <div><span className="muted">Advertiser pays the creator</span><Money value={x.deal_value} unit /></div>
                <div><span className="muted">Platform fee, {percent(x.fee_bps)}</span><Money value={x.fee} unit /></div>
                <div><span>Creator keeps</span><Money value={fromMicros(micros(x.deal_value) - micros(x.fee))} unit /></div>
              </div>
            </section>
            {x.status === 'pending' && <Note tone="warn"><b>Check the price.</b> The advertiser pays the creator outside the app, so the amount above is only what the creator says. Ask for the agreement if it looks low, and watch for ads that promise profits.</Note>}
            {x.status === 'approved' && <Badge tone="info">Waiting for the creator to publish. The fee is taken then.</Badge>}
          </div>
        )}</Loaded>
      </Drawer>
      <Confirm busy={change.isPending} onClose={() => setAsk(null)} ask={ask === null || !a ? null : ask === 'approve' ? {
        title: `Approve “${a.title}”?`, action: 'Approve', text: `@${a.owner.username} can then publish it. Publishing takes ${amount(a.fee)} NxD from their wallet.`,
      } : { title: `Reject “${a.title}”?`, action: 'Reject', danger: true, text: 'The creator gets a notification with your reason. No fee is taken.', reason: { label: 'Why?', hint: 'The creator will read this.', ideas: ['The ad promises guaranteed profit', 'The price doesn’t match the agreement', 'The link doesn’t open', 'The image can’t be read'] } }}
        onYes={(note) => change.mutate({ path: `creator-ads/${id}/review`, body: { decision: ask, note }, done: `${ask === 'approve' ? 'Approved' : 'Rejected'} “${a!.title}”` })} />
    </>
  );
}
