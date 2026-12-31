import { Check, CircleCheck, Landmark, TriangleAlert, X } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';

import type { AccountKind, Coin, Entry, Finance as Data, Payout, Transaction } from '../api/types.ts';
import { useApi, useChange, useFilters, useQueues, useReady } from '../components/hooks.ts';
import { Confirm, Drawer } from '../components/overlay.tsx';
import { ApiTable, Rows } from '../components/table.tsx';
import { Badge, Button, Card, Draft, Empty, Loaded, Money, Note, Page, PersonCell, RangePicker, SearchBox, Segments, Select, Stat, Stats, Status, Tabs, When, type Tone } from '../components/ui.tsx';
import { count, dateTime, labelOf, lastDays } from '../lib/format.ts';
import { amount, short } from '../lib/money.ts';

const accounts: Record<AccountKind, string> = { user: 'Wallet', platform: 'Platform', ad_network: 'Ad supplier', challenge_pool: 'Challenge pool', deposits: 'Paid in from outside', test_funds: 'Test money', withdrawals: 'Waiting to be sent', payments: 'Payment provider' };

/** The same label always has the same colour, on every screen. */
const tones: Record<string, Tone> = {
  ad_revenue: 'info', referral_reward: 'good', post_reward: 'good', challenge_entry: 'accent', challenge_funding: 'accent', challenge_payout: 'good',
  application_fee: 'accent', sourced_ad_fee: 'accent', channel_payment: 'plain', channel_income: 'good', channel_fee: 'accent', deposit: 'info', test_funds: 'draft', withdrawal: 'warn', withdrawal_returned: 'plain',
};
const Label = ({ of }: { of: string }) => <Badge tone={tones[of]}>{labelOf(of)}</Badge>;

export function Finance() {
  const f = useFilters();
  const days = f.get('days') || '30';
  const tab = f.get('tab') || 'transactions';
  const finance = useApi<Data>(`finance?${lastDays(days)}`);
  const waiting = useQueues().withdrawals?.count;
  const payouts = useReady('withdrawals');
  const nxc = (value: string) => `and ${short(value)} NxC`;
  return (
    <Page title="Finance" intro="Every movement of money is written down twice, once for each side, so the whole platform always adds up to zero.">
      <Loaded from={finance} rows={3}>{(d) => (
        <div className="stack" style={{ gap: 'var(--s4)' }}>
          <Stats>
            <Stat label="Platform balance" value={short(d.nxd.platform)} unit="NxD" foot={nxc(d.nxc.platform)} />
            <Stat label="In people’s wallets" value={short(d.nxd.wallets)} unit="NxD" foot={nxc(d.nxc.wallets)} />
            <Stat label="Deposits approved" value={short(d.nxd.paid_in)} unit="NxD" foot={nxc(d.nxc.paid_in)} />
            <Stat label="Held in challenge pools" value={short(d.nxd.pools)} unit="NxD" foot="Paid out in NxD" />
            {d.withdrawals_held && <Stat label="Withdrawals not sent yet" value={short(d.withdrawals_held)} unit="NxD" />}
          </Stats>
          {d.balanced ? <p className="row small muted"><CircleCheck size={17} style={{ color: 'var(--good)' }} aria-hidden />The books balance. NxD and NxC each add up to zero, and are never mixed.</p>
            : <Note tone="bad"><b>The books don’t balance.</b> Stop approving deposits and tell the backend team now.</Note>}
        </div>
      )}</Loaded>
      <Tabs label="Finance" value={tab} onChange={(t) => f.set({ tab: t === 'transactions' ? null : t, type: null, coin: null, status: null, q: null })} items={[{ key: 'transactions', label: 'Transactions' }, ...(payouts ? [{ key: 'withdrawals', label: 'Withdrawals', count: waiting }] : []), { key: 'summary', label: 'Summary' }]} />
      {tab === 'transactions' && <Transactions />}
      {tab === 'withdrawals' && payouts && <Payouts />}
      {tab === 'summary' && <Card title="Money moved, by kind" intro={`Last ${days} days`} actions={<RangePicker />} pad={false}>
        <Loaded from={finance} rows={8}>{(d) => <div style={{ paddingTop: 12 }}><Rows rows={d.flows} rowKey={(x) => x.label + x.coin} columns={[
          { head: 'Kind', cell: (x) => <Label of={x.label} /> },
          { head: 'Times', right: true, cell: (x) => count(x.count) },
          { head: 'Amount', right: true, cell: (x) => <Money value={x.amount} coin={x.coin} /> },
        ]} /></div>}</Loaded>
      </Card>}
    </Page>
  );
}

const types = [
  { key: '', label: 'Every kind' }, { key: 'commissions', label: 'Referral commission' }, { key: 'content', label: 'Content earnings' }, { key: 'challenges', label: 'Challenges' },
  { key: 'subscriptions', label: 'Subscriptions' }, { key: 'ads', label: 'Advertising' }, { key: 'fees', label: 'Application fees' }, { key: 'deposits', label: 'Deposits' }, { key: 'withdrawals', label: 'Withdrawals' },
];

function Transactions() {
  const f = useFilters();
  const payouts = useReady('withdrawals');
  return (
    <>
      <div className="bar"><SearchBox placeholder="Name, username, email or phone" /><Select label="Kind" value={f.get('type')} onChange={(type) => f.set({ type })} items={types.filter((t) => t.key !== 'withdrawals' || payouts)} />
        <Segments label="Coin" value={f.get('coin') as Coin | ''} onChange={(coin) => f.set({ coin })} items={[{ key: '', label: 'Both coins' }, { key: 'nxd', label: 'NxD' }, { key: 'nxc', label: 'NxC' }]} /></div>
      <Card pad={false}>
        <ApiTable<Entry> path={f.path('transactions', { type: f.get('type'), coin: f.get('coin'), q: f.get('q') })} rowKey={(e) => e.id} openId={null} onOpen={(e) => f.setOpen(e.txn_id)}
          empty={<Empty icon={Landmark} title="No transactions match">Try another kind, or clear the search.</Empty>}
          columns={[
            { head: 'Whose account', cell: (e) => (e.person ? <PersonCell person={e.person} /> : <span className="strong">{accounts[e.account]}</span>) },
            { head: 'Kind', cell: (e) => <Label of={e.label} /> },
            { head: 'Amount', right: true, cell: (e) => <span className="strong"><Money value={e.amount} coin={e.coin} sign /></span> },
            { head: 'When', right: true, cell: (e) => <When at={e.created_at} /> },
          ]} />
      </Card>
      <TransactionDrawer id={f.open} onClose={() => f.setOpen(null)} />
    </>
  );
}

function TransactionDrawer({ id, onClose }: { id: string | null; onClose: () => void }) {
  const txn = useApi<Transaction>(id && `transactions/${id}`);
  const t = txn.data?.id === id ? txn.data : undefined;
  return (
    <Drawer open={id !== null} title="Transaction" onClose={onClose}>
      <Loaded from={{ ...txn, data: t, isPlaceholderData: false }} rows={5}>{(x) => (
        <div className="stack loose">
          <dl className="facts"><div><dt>When</dt><dd>{dateTime(x.created_at)}</dd></div><div><dt>Status</dt><dd><Badge tone="good" icon={Check}>Completed</Badge></dd></div><div style={{ gridColumn: '1 / -1' }}><dt>Reference</dt><dd className="mono">{x.id}</dd></div></dl>
          <section><h3>Both sides</h3><p className="muted small">What left one account arrived in another.</p>
            <div className="lines total">
              {x.entries.map((e) => <div key={e.id}><span>{e.person ? <Link to={`/users?open=${e.person.id}`}>@{e.person.username}</Link> : accounts[e.account]}<br /><span className="dim small">{labelOf(e.label)}</span></span><Money value={e.amount} coin={e.coin} sign /></div>)}
              <div><span>Adds up to</span><span className="num">0.00</span></div>
            </div>
          </section>
        </div>
      )}</Loaded>
    </Drawer>
  );
}

function Payouts() {
  const f = useFilters();
  const [ask, setAsk] = useState<{ row: Payout; yes: boolean } | null>(null);
  const change = useChange(() => setAsk(null));
  return (
    <>
      <Note tone="warn"><b>No payment provider is chosen yet.</b> <Draft /> This shows how withdrawals will work. Approving one marks it ready to send. It doesn’t send anything.</Note>
      <div className="bar"><SearchBox placeholder="Name, username, email or phone" />
        <Select label="Status" value={f.get('status')} onChange={(status) => f.set({ status })} items={[{ key: '', label: 'Any status' }, { key: 'pending', label: 'Waiting' }, { key: 'approved', label: 'Approved' }, { key: 'paid', label: 'Paid' }, { key: 'rejected', label: 'Rejected' }]} /></div>
      <Card pad={false}>
        <ApiTable<Payout> path={f.path('payouts', { status: f.get('status'), q: f.get('q') })} rowKey={(p) => p.id}
          empty={<Empty icon={Landmark} title="No withdrawals here">Try another filter, or clear the search.</Empty>}
          columns={[
            { head: 'Person', cell: (p) => <Link to={`/users?open=${p.person.id}`} style={{ color: 'inherit', textDecoration: 'none' }}><PersonCell person={p.person} /></Link> },
            { head: 'Amount, NxD', right: true, cell: (p) => <span className="strong"><Money value={p.amount} /></span> },
            { head: 'Method', cell: (p) => <span>{p.method}{p.destination && <><br /><span className="mono dim" style={{ whiteSpace: 'nowrap' }}>{p.destination}</span></>}</span> },
            { head: 'Status', cell: (p) => <span className="stack tight"><span><Status of={p.status} /></span>{p.review_note && <span className="muted small" style={{ maxWidth: 260 }}>{p.review_note}</span>}</span> },
            { head: 'Asked', right: true, cell: (p) => <When at={p.created_at} /> },
            { head: 'Decide', right: true, cell: (p) => (p.status === 'pending' ? <span className="row" style={{ justifyContent: 'flex-end' }}><Button small icon={Check} onClick={() => setAsk({ row: p, yes: true })}>Approve</Button><Button small icon={X} aria-label={`Reject the withdrawal of @${p.person.username}`} onClick={() => setAsk({ row: p, yes: false })} /></span> : <span className="dim">{p.reviewed_at ? <When at={p.reviewed_at} /> : '–'}</span>) },
          ]} />
      </Card>
      <Confirm busy={change.isPending} onClose={() => setAsk(null)} ask={ask && (ask.yes ? {
        title: `Approve ${amount(ask.row.amount)} NxD for @${ask.row.person.username}?`, action: 'Approve',
        text: <><p>To {ask.row.destination} by {ask.row.method}. The amount already left their wallet when they asked, and they have {amount(ask.row.balance)} NxD left.</p><p className="row" style={{ marginTop: 10 }}><TriangleAlert size={16} aria-hidden />Check the address and network. A sent transfer can’t be undone.</p></>,
      } : { title: `Reject ${amount(ask.row.amount)} NxD for @${ask.row.person.username}?`, action: 'Reject', danger: true, text: 'The whole amount goes back to their wallet.', reason: { label: 'Why?', hint: 'They will read this.', ideas: ['The address is for a different network', 'We need to check your account first'] } })}
        onYes={(note) => ask && change.mutate({ path: `payouts/${ask.row.id}/review`, body: { decision: ask.yes ? 'approve' : 'reject', note }, done: ask.yes ? 'Approved, ready to send' : 'Rejected, and the money is back in their wallet' })} />
    </>
  );
}
