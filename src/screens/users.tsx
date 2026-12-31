import { Ban, CirclePause, RotateCcw, Users as UsersIcon } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';

import type { UserDetail, UserRow, UserStatus } from '../api/types.ts';
import { useApi, useChange, useFilters } from '../components/hooks.ts';
import { Confirm, Drawer, type Ask } from '../components/overlay.tsx';
import { ApiTable } from '../components/table.tsx';
import { Avatar, Badge, Button, Card, Empty, Loaded, Money, Note, Page, PersonCell, PlanBadge, SearchBox, Select, Status, When } from '../components/ui.tsx';
import { count, date, labelOf, minutes, planName } from '../lib/format.ts';

const checks = { none: ['plain', 'Not asked'], pending: ['warn', 'Waiting'], approved: ['good', 'Checked'], rejected: ['bad', 'Rejected'] } as const;

export function Users() {
  const f = useFilters();
  return (
    <Page title="Users" intro="Everyone with an account. Open a person to see their plan, wallet and history, or to suspend them.">
      <div className="bar">
        <SearchBox placeholder="Name, username, email or phone" />
        <Select label="Plan" value={f.get('plan')} onChange={(plan) => f.set({ plan })} items={[{ key: '', label: 'All plans' }, { key: 'free', label: 'Free' }, { key: 'personal', label: 'Personal' }, { key: 'business', label: 'Business' }]} />
        <Select label="Status" value={f.get('status')} onChange={(status) => f.set({ status })} items={[{ key: '', label: 'Any status' }, { key: 'active', label: 'Active' }, { key: 'suspended', label: 'Suspended' }, { key: 'banned', label: 'Banned' }]} />
      </div>
      <Card pad={false}>
        <ApiTable<UserRow>
          path={f.path('users', { q: f.get('q'), plan: f.get('plan'), status: f.get('status') })}
          rowKey={(u) => u.id} openId={f.open} onOpen={(u) => f.setOpen(u.id)}
          empty={<Empty icon={UsersIcon} title="Nobody matches">Try a different name, or clear a filter.</Empty>}
          columns={[
            { head: 'Person', cell: (u) => <PersonCell person={u} detail={u.email ?? u.phone} /> },
            { head: 'Plan', cell: (u) => <PlanBadge plan={u.plan} /> },
            { head: 'Status', cell: (u) => <Status of={u.status} /> },
            { head: 'Identity', cell: (u) => <Badge tone={checks[u.verification][0]}>{checks[u.verification][1]}</Badge> },
            { head: 'Referrals', right: true, cell: (u) => count(u.referrals) },
            { head: 'Wallet', right: true, cell: (u) => <span><Money value={u.balance} unit exact={false} />{u.nxc !== '0' && <><br /><span className="dim small"><Money value={u.nxc} coin="nxc" exact={false} /></span></>}</span> },
            { head: 'Joined', right: true, extra: true, cell: (u) => date(u.created_at) },
          ]}
        />
      </Card>
      <UserDrawer id={f.open} onClose={() => f.setOpen(null)} />
    </Page>
  );
}

const asks: Record<UserStatus, (u: UserDetail) => Ask> = {
  suspended: (u) => ({
    title: `Suspend @${u.username}?`, action: 'Suspend', danger: true,
    text: 'They are signed out and can’t come back in until an admin restores them. Their wallet and posts stay as they are.',
    reason: { label: 'Reason', hint: 'Kept in the admin log.', ideas: ['Spamming people', 'Fake or duplicate account', 'Waiting for proof of age'] },
  }),
  banned: (u) => ({
    title: `Ban @${u.username}?`, action: 'Ban', danger: true,
    text: 'For serious or repeated harm. They are signed out for good, unless an admin restores them. Their wallet and posts stay as they are.',
    reason: { label: 'Reason', hint: 'Kept in the admin log.', ideas: ['Scamming people', 'Selling accounts', 'Referral fraud'] },
  }),
  active: (u) => ({ title: `Restore @${u.username}?`, action: 'Restore', text: 'They can sign in again straight away.' }),
};

export function UserDrawer({ id, onClose }: { id: string | null; onClose: () => void }) {
  const user = useApi<UserDetail>(id && `users/${id}`);
  const [next, setNext] = useState<UserStatus | null>(null);
  const change = useChange(() => setNext(null));
  const u = user.data?.id === id ? user.data : undefined;
  const words = { active: 'Restored', suspended: 'Suspended', banned: 'Banned' };
  return (
    <>
      <Drawer open={id !== null} title="Person" onClose={onClose} footer={u && (u.status === 'active'
        ? <><Button icon={CirclePause} onClick={() => setNext('suspended')}>Suspend</Button><Button icon={Ban} onClick={() => setNext('banned')}>Ban</Button></>
        : <><Button kind="primary" icon={RotateCcw} onClick={() => setNext('active')}>Restore account</Button>{u.status === 'suspended' && <Button icon={Ban} onClick={() => setNext('banned')}>Ban</Button>}</>)}>
        <Loaded from={{ ...user, data: u, isPlaceholderData: false }} rows={9}>{(p) => <Profile user={p} />}</Loaded>
      </Drawer>
      <Confirm ask={next && u ? asks[next](u) : null} busy={change.isPending} onClose={() => setNext(null)}
        onYes={(reason) => change.mutate({ path: `users/${id}/status`, body: { status: next, reason }, done: `${words[next!]} @${u!.username}` })} />
    </>
  );
}

function Profile({ user: u }: { user: UserDetail }) {
  return (
    <div className="stack loose">
      <div className="row" style={{ gap: 14, alignItems: 'start' }}>
        <Avatar person={u} size={60} />
        <div className="grow stack tight">
          <h2 className="break">{u.display_name}</h2>
          <span className="muted">@{u.username}</span>
          <div className="row wrap" style={{ marginTop: 4 }}><PlanBadge plan={u.plan} /><Status of={u.status} />{!u.onboarded && <Badge>Profile not set up</Badge>}</div>
        </div>
      </div>
      {u.status !== 'active' && <Note tone="warn"><b>{u.status === 'banned' ? 'Banned' : 'Suspended'}.</b> {u.status_reason}</Note>}
      {u.bio && <p>{u.bio}</p>}
      <dl className="facts">
        <div><dt>{u.email ? 'Email' : 'Phone'}</dt><dd>{u.email ?? u.phone}</dd></div>
        <div><dt>Joined</dt><dd>{date(u.created_at)}</dd></div>
        <div><dt>Invited by</dt><dd>{u.referred_by ? <Link to={`/users?open=${u.referred_by.id}`}>@{u.referred_by.username}</Link> : 'Nobody'}</dd></div>
        <div><dt>Friends</dt><dd>{count(u.friends)}</dd></div>
        <div><dt>Followers</dt><dd>{count(u.followers)}</dd></div>
        <div><dt>Posts</dt><dd>{count(u.posts)}</dd></div>
        <div><dt>Watch time</dt><dd>{minutes(u.watch_minutes)}</dd></div>
        <div><dt>Referrals</dt><dd>{u.referrals > 0 ? <Link to={`/referrals?open=${u.id}`}>{count(u.referrals)} invited, {count(u.network.people)} in the network</Link> : 'None'}</dd></div>
      </dl>
      <section>
        <h3>Wallet</h3>
        <div className="lines"><div><span className="muted">NxD, the dollar balance</span><b><Money value={u.balance} unit /></b></div><div><span className="muted">NxC, for challenges</span><b><Money value={u.nxc} coin="nxc" /></b></div></div>
        <p className="muted small" style={{ marginTop: 6 }}>Earned since they joined, in NxD:</p>
        <div className="lines">
          {u.earnings.map((e) => <div key={e.label}><span className="muted">{labelOf(e.label)}</span><Money value={e.amount} /></div>)}
        </div>
      </section>
      {u.applications.length > 0 && <section><h3>Applications</h3>
        <ul className="list">{u.applications.map((a) => <li key={a.id} className="row between"><Link to={`/${a.plan === 'personal' ? 'kyc' : 'business'}?status=${a.status}&open=${a.id}`}>{planName[a.plan]}</Link><span className="row"><span className="dim small"><When at={a.created_at} /></span><Status of={a.status} /></span></li>)}</ul>
      </section>}
      <section><h3>Latest transactions</h3>
        {u.entries.length === 0 ? <p className="muted">No money has moved in this wallet yet.</p> : (
          <div className="lines">{u.entries.map((e) => <div key={e.id}><span>{labelOf(e.label)}<br /><span className="dim small"><When at={e.created_at} /></span></span><Money value={e.amount} coin={e.coin} sign /></div>)}</div>
        )}
      </section>
    </div>
  );
}
