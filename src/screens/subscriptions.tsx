import { BookOpen } from 'lucide-react';
import { Link } from 'react-router';

import type { ChannelDetail, ChannelRow, Channels } from '../api/types.ts';
import { Split } from '../components/charts.tsx';
import { useApi, useFilters } from '../components/hooks.ts';
import { Drawer } from '../components/overlay.tsx';
import { PageTable, Rows } from '../components/table.tsx';
import { Badge, Card, Empty, Failed, Loaded, Money, Page, PersonCell, SearchBox, Stat, Stats } from '../components/ui.tsx';
import { count, date } from '../lib/format.ts';
import { amount, fromMicros, micros, percent, short } from '../lib/money.ts';

export function Subscriptions() {
  const f = useFilters();
  const list = useApi<Channels>(f.path('channels', { q: f.get('q') }));
  const d = list.data;
  return (
    <Page title="Subscriptions" intro="Paid pages run by Business accounts. A payment covers 30 days. It ends by itself and doesn’t renew.">
      {list.error ? <Card><Failed error={list.error} retry={() => list.refetch()} /></Card> : <>
        <Stats>
          <Stat label="Pages" value={d ? count(d.channels) : '–'} />
          <Stat label="Subscribers now" value={d ? count(d.members) : '–'} />
          <Stat label="Paid by subscribers" value={d ? short(d.gross) : '–'} unit="NxD" foot="Since the start" />
          <Stat label="Platform fee now" value={d ? percent(d.fee_bps) : '–'} foot={d && <><Link to="/rules">Change it</Link>. Owners keep {percent(10_000 - d.fee_bps)}.</>} />
        </Stats>
        {d && <Card title="How the money was shared" intro="All subscription payments since the start, in NxD"><Split label="Subscription money" parts={[{ name: 'Page owners', value: micros(d.owner_income), text: amount(d.owner_income), color: 1 }, { name: 'Platform fee', value: micros(d.platform_fee), text: amount(d.platform_fee), color: 2 }]} /></Card>}
        <div className="bar"><h2 className="grow">Pages</h2><SearchBox placeholder="Page or owner" /></div>
        <Card pad={false}>
          <PageTable<ChannelRow> list={list} rowKey={(c) => c.id} openId={f.open} onOpen={(c) => f.setOpen(c.id)} empty={<Empty icon={BookOpen} title="No pages match">Try another search.</Empty>} columns={[
            { head: 'Page', cell: (c) => <b>{c.name}</b> },
            { head: 'Owner', cell: (c) => <PersonCell person={c.owner} size={30} /> },
            { head: '30 days, NxD', right: true, cell: (c) => <Money value={c.price} /> },
            { head: 'Subscribers', right: true, cell: (c) => count(c.members) },
            { head: 'Posts', right: true, cell: (c) => count(c.posts) },
            { head: 'Paid, NxD', right: true, cell: (c) => <Money value={c.gross} /> },
            { head: 'Our fee, NxD', right: true, cell: (c) => <Money value={c.fee} /> },
          ]} />
        </Card>
      </>}
      <PageDrawer id={f.open} onClose={() => f.setOpen(null)} />
    </Page>
  );
}

function PageDrawer({ id, onClose }: { id: string | null; onClose: () => void }) {
  const detail = useApi<ChannelDetail>(id && `channels/${id}`);
  const c = detail.data?.id === id ? detail.data : undefined;
  return (
    <Drawer open={id !== null} title="Subscription page" onClose={onClose}>
      <Loaded from={{ ...detail, data: c, isPlaceholderData: false }} rows={8}>{(p) => (
        <div className="stack loose">
          <div><h2>{p.name}</h2><p className="muted">{p.description}</p></div>
          <div className="row between"><PersonCell person={p.owner} /><Link to={`/users?open=${p.owner.id}`}>See account</Link></div>
          <dl className="facts">
            <div><dt>Price for 30 days</dt><dd><Money value={p.price} unit /></dd></div><div><dt>Subscribers now</dt><dd>{count(p.members)}</dd></div>
            <div><dt>Posts</dt><dd>{count(p.posts)}</dd></div><div><dt>Opened</dt><dd>{date(p.created_at)}</dd></div>
          </dl>
          <section><h3>Payments so far</h3><div className="lines total">
            <div><span className="muted">Paid by subscribers</span><Money value={p.gross} unit /></div>
            <div><span className="muted">Platform fee</span><Money value={p.fee} unit /></div>
            <div><span>Owner received</span><Money value={fromMicros(micros(p.gross) - micros(p.fee))} unit /></div>
          </div></section>
          <section><h3>Subscribers</h3>
            {p.subscribers.length === 0 ? <p className="muted">Nobody has subscribed yet.</p> : <div style={{ margin: '0 calc(var(--s5) * -1)' }}><Rows rows={p.subscribers} rowKey={(s) => s.person.id} columns={[
              { head: 'Person', cell: (s) => <PersonCell person={s.person} size={32} /> },
              { head: 'Access', cell: (s) => <Badge tone={s.active ? 'good' : 'plain'}>{s.active ? `Until ${date(s.expires_at)}` : `Ended ${date(s.expires_at)}`}</Badge> },
              { head: 'Paid', right: true, cell: (s) => <Money value={s.paid} /> },
            ]} /></div>}
          </section>
        </div>
      )}</Loaded>
    </Drawer>
  );
}
