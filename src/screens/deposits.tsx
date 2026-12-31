import { ArrowDownToLine, Check, X } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';

import { fileUrl } from '../api/client.ts';
import type { Deposit, DepositDetail } from '../api/types.ts';
import { useApi, useChange, useFilters, useQueues } from '../components/hooks.ts';
import { Confirm, type Ask } from '../components/overlay.tsx';
import { Back, Queue } from '../components/queue.tsx';
import { Badge, Button, Loaded, Money, Note, Page, PersonCell, Segments, Status, When } from '../components/ui.tsx';
import { coinName, date, dateTime } from '../lib/format.ts';
import { amount } from '../lib/money.ts';

export function Deposits() {
  const f = useFilters();
  const waiting = useQueues().deposits?.count;
  return (
    <Page title="Deposits" intro="People pay outside the app and send a photo of the payment. The money reaches their wallet only when you approve it.">
      <Queue<Deposit> base="deposits" filters={{ coin: f.get('coin') }} waiting={waiting} icon={ArrowDownToLine} soon="When someone sends a deposit in the app, it shows up here, oldest first."
        detail={(d) => <Money value={d.amount} coin={d.coin} />}
        extra={<Segments label="Coin" value={f.get('coin')} onChange={(coin) => f.set({ coin })} items={[{ key: '', label: 'Both coins' }, { key: 'nxd', label: 'NxD' }, { key: 'nxc', label: 'NxC' }]} />}>
        {(id, done) => <Case key={id} id={id} onDone={done} />}
      </Queue>
    </Page>
  );
}

const reasons = ['The photo can’t be read', 'The photo shows a different amount', 'We haven’t received this payment', 'You already sent this payment before'];

function Case({ id, onDone }: { id: string; onDone: () => void }) {
  const detail = useApi<DepositDetail>(`deposits/${id}`);
  const [ask, setAsk] = useState<'approve' | 'reject' | null>(null);
  const change = useChange(() => { setAsk(null); onDone(); });
  return (
    <Loaded from={detail} rows={8}>{(d) => {
      const sum = `${amount(d.amount)} ${coinName[d.coin]}`;
      const question: Ask | null = ask === null ? null : ask === 'approve' ? {
        title: `Add ${sum} to @${d.person.username}’s wallet?`, action: 'Approve',
        text: <><p>They can spend it at once, and they get a notification.</p><p style={{ marginTop: 8 }}><b>Check that the payment arrived in your own account.</b> A photo can be changed, and there is no button to take the money back.</p></>,
      } : {
        title: `Reject ${sum} from @${d.person.username}?`, action: 'Reject', danger: true, text: 'Nothing is added to their wallet. They can send it again.',
        reason: { label: 'What went wrong?', hint: 'They will read this.', ideas: reasons },
      };
      return (
        <>
          <div className="case">
            <div className="stack">
              <Back onClick={onDone}>All deposits</Back>
              <a className="shot" href={fileUrl(d.photo.url)} target="_blank" rel="noreferrer"><img src={fileUrl(d.photo.url)} alt={`Photo of the payment sent by ${d.person.display_name}. Opens in full size.`} /></a>
              <p className="dim small">Private. Only admins can open it, and the backend writes down who did.</p>
            </div>
            <div className="stack loose">
              <div className="row between wrap" style={{ alignItems: 'start' }}>
                <div><p className="muted small">Says they sent</p><p className="figure num">{amount(d.amount)} <small>{coinName[d.coin]}</small></p></div>
                <Status of={d.status} />
              </div>
              {d.status === 'rejected' && <Note tone="warn"><b>What they were told:</b> {d.review_note}</Note>}
              <div className="row between"><PersonCell person={d.person} size={44} /><Link to={`/users?open=${d.person.id}`}>See account</Link></div>
              <section>
                <h3>Compare with the photo</h3>
                <ul style={{ listStyle: 'disc', paddingLeft: 20, marginTop: 6 }} className="muted">
                  <li>It shows {sum}, sent close to {dateTime(d.created_at)}</li>
                  <li>It went to one of the places below</li>
                  <li>The same payment is in your bank or wallet, and was not used before</li>
                </ul>
              </section>
              <section>
                <div className="row between"><h3>Where {coinName[d.coin]} should go</h3><Link to="/coins">Change</Link></div>
                {d.options.length === 0 ? <p className="muted">No place to pay is set for {coinName[d.coin]}.</p>
                  : <div className="lines">{d.options.map((o) => <div key={o.id}><span>{o.label}<br /><span className="dim small">{o.account_name}</span></span><span className="mono break" style={{ textAlign: 'right' }}>{o.address}</span></div>)}</div>}
              </section>
              <dl className="facts">
                <div><dt>Sent</dt><dd>{dateTime(d.created_at)}</dd></div>
                {d.reviewed_at && <div><dt>Decided</dt><dd>{dateTime(d.reviewed_at)}{d.reviewed_by && ` by ${d.reviewed_by}`}</dd></div>}
                <div><dt>{d.contact.includes('@') ? 'Email' : 'Phone'}</dt><dd>{d.contact}</dd></div>
                <div><dt>Joined</dt><dd>{date(d.joined_at)}</dd></div>
                <div><dt>NxD wallet now</dt><dd><Money value={d.balance} unit /></dd></div>
                <div><dt>NxC wallet now</dt><dd><Money value={d.nxc} coin="nxc" /></dd></div>
              </dl>
              {d.earlier.length > 0 && <section><h3>Their other deposits</h3><ul className="list">{d.earlier.map((e) => (
                <li key={e.id}><div className="row between"><span><Money value={e.amount} coin={e.coin} /> <span className="dim small"><When at={e.created_at} /></span></span><span className="row">{e.status === 'pending' && e.coin === d.coin && e.amount === d.amount && <Badge tone="warn">Same amount</Badge>}<Status of={e.status} /></span></div>{e.review_note && <p className="muted small">{e.review_note}</p>}</li>
              ))}</ul></section>}
            </div>
          </div>
          {d.status === 'pending' && <footer className="case-foot"><Button kind="primary" icon={Check} onClick={() => setAsk('approve')}>Approve</Button><Button icon={X} onClick={() => setAsk('reject')}>Reject</Button></footer>}
          <Confirm ask={question} busy={change.isPending} onClose={() => setAsk(null)} onYes={(note) => change.mutate({ path: `deposits/${d.id}/review`, body: { decision: ask, note }, done: ask === 'approve' ? `Added ${sum} to @${d.person.username}’s wallet` : `Rejected the deposit of @${d.person.username}` })} />
        </>
      );
    }}</Loaded>
  );
}
