import { Flag, UserPlus } from 'lucide-react';
import { Link } from 'react-router';

import type { ReferralDetail, Referrer, Settings } from '../api/types.ts';
import { useApi, useFilters } from '../components/hooks.ts';
import { Drawer } from '../components/overlay.tsx';
import { ApiTable, Rows } from '../components/table.tsx';
import { Badge, Card, Empty, Loaded, Meter, Money, Note, Page, PersonCell, PlanBadge, SearchBox, Tabs, When } from '../components/ui.tsx';
import { count, date, minutes } from '../lib/format.ts';

export function Referrals() {
  const f = useFilters();
  const settings = useApi<Settings>('settings').data;
  const need = settings?.rules.min_direct_referrals ?? 5;
  const goal = settings?.rules.network_seconds ?? 120;
  return (
    <Page title="Referrals" intro="Who invited whom, who earns from it today, and patterns that may mean fake accounts.">
      <Note>
        <b>When someone earns from their referrals:</b> they are on Personal or Business, at least {need} people joined with their code, and everyone below them together watched {goal} seconds that day.
        A new day starts at midnight{settings && ` in ${settings.day_zone.split('/').pop()!.replaceAll('_', ' ')}`}. You can change this in <Link to="/rules">Platform rules</Link>.
      </Note>
      <Tabs label="Show" value={f.get('state') || 'all'} onChange={(s) => f.set({ state: s === 'all' ? null : s })} items={[{ key: 'all', label: 'Everyone who invited' }, { key: 'open', label: 'Earning today' }, { key: 'closed', label: 'Not earning today' }, { key: 'flagged', label: 'Worth a look' }]} />
      <div className="bar"><SearchBox placeholder="Name, username, email or phone" /></div>
      <Card pad={false}>
        <ApiTable<Referrer>
          path={f.path('referrals', { q: f.get('q'), state: f.get('state') })} rowKey={(r) => r.person.id} openId={f.open} onOpen={(r) => f.setOpen(r.person.id)}
          empty={<Empty icon={UserPlus} title="Nobody here">{f.get('state') === 'flagged' ? 'No unusual sign-up patterns right now.' : f.get('state') === 'open' ? 'Nobody has reached today’s goal yet.' : 'Try another tab, or clear the search.'}</Empty>}
          columns={[
            { head: 'Referrer', cell: (r) => <PersonCell person={r.person} /> },
            { head: 'Plan', cell: (r) => <PlanBadge plan={r.person.plan} /> },
            { head: 'Watched today', width: 190, cell: (r) => <div className="stack tight" style={{ minWidth: 130 }}><span className="num small">{r.open_today ? 'Earning today' : `${r.seconds_today} of ${goal} seconds`}</span><Meter value={r.seconds_today} max={goal} good={r.open_today} label={`${r.seconds_today} of ${goal} seconds watched today`} /></div> },
            { head: 'Invited', right: true, cell: (r) => count(r.direct) },
            { head: 'Whole network', right: true, extra: true, cell: (r) => count(r.people) },
            { head: 'Commission, NxD', right: true, cell: (r) => <Money value={r.earned} /> },
            { head: 'Last joined', right: true, extra: true, cell: (r) => r.last_joined_at && <When at={r.last_joined_at} /> },
            { head: 'Signals', cell: (r) => (r.signals.length ? <Badge tone="warn" icon={Flag}>{r.signals.length} to check</Badge> : <span className="dim">None</span>) },
          ]}
        />
      </Card>
      <ReferralDrawer id={f.open} need={need} goal={goal} onClose={() => f.setOpen(null)} />
    </Page>
  );
}

function ReferralDrawer({ id, need, goal, onClose }: { id: string | null; need: number; goal: number; onClose: () => void }) {
  const detail = useApi<ReferralDetail>(id && `referrals/${id}`);
  const data = detail.data?.person.id === id ? detail.data : undefined;
  return (
    <Drawer open={id !== null} title="Referrals" onClose={onClose}>
      <Loaded from={{ ...detail, data, isPlaceholderData: false }} rows={9}>{(r) => {
        const missing = [
          r.person.plan === 'free' && 'they are still on Free',
          r.direct < need && `only ${r.direct} of ${need} people joined with their code`,
          r.seconds_today < goal && `their network watched ${r.seconds_today} of ${goal} seconds today`,
        ].filter(Boolean);
        return (
          <div className="stack loose">
            <div className="row between"><PersonCell person={r.person} size={48} /><Link to={`/users?open=${r.person.id}`}>See account</Link></div>
            {r.signals.length > 0 && <Note tone="warn"><b>Worth a look.</b><ul style={{ listStyle: 'disc', paddingLeft: 18 }}>{r.signals.map((s) => <li key={s.kind}>{s.text}</li>)}</ul>These are patterns, not proof. Real groups of friends can join together too.</Note>}
            <section className="stack tight">
              <div className="row between"><h3>Today</h3>{r.open_today ? <Badge tone="good">Earning</Badge> : <Badge>Not earning</Badge>}</div>
              <Meter value={r.seconds_today} max={goal} good={r.open_today} label="Today’s goal" />
              <p className="muted small">{r.open_today ? 'Every ad that a direct referral finishes today pays them.' : `Finished ads don’t pay them now, because ${missing.join(', and ')}.`}</p>
            </section>
            <dl className="facts">
              <div><dt>Invited</dt><dd>{count(r.direct)}</dd></div>
              <div><dt>Whole network</dt><dd>{count(r.people)}</dd></div>
              <div><dt>Commission so far</dt><dd><Money value={r.earned} unit /></dd></div>
            </dl>
            <section>
              <h3>People they invited</h3>
              <p className="muted small">Only what others watch counts, never the referrer’s own time.</p>
              <div style={{ margin: '0 calc(var(--s5) * -1)' }}>
                <Rows rows={r.invited} rowKey={(p) => p.person.id} columns={[
                  { head: 'Person', cell: (p) => <PersonCell person={p.person} detail={p.onboarded ? `Joined ${date(p.joined_at)}` : 'Profile not set up'} size={32} /> },
                  { head: 'Watched', right: true, cell: (p) => <span className="num">{minutes(p.watch_minutes)}<br /><span className="dim small">{p.seconds_today} s today</span></span> },
                  { head: 'Ads', right: true, cell: (p) => count(p.ads_finished) },
                  { head: 'Earned, NxD', right: true, cell: (p) => <Money value={p.earned} /> },
                ]} />
              </div>
            </section>
          </div>
        );
      }}</Loaded>
    </Drawer>
  );
}
