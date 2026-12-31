import { Check, CircleCheck, CircleDashed, ExternalLink, FileCheck, X } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router';

import { fileUrl } from '../api/client.ts';
import type { Application, ApplicationDetail, Settings } from '../api/types.ts';
import { useApi, useChange, useQueues } from '../components/hooks.ts';
import { Confirm, type Ask } from '../components/overlay.tsx';
import { Back, Queue } from '../components/queue.tsx';
import { Button, Draft, Loaded, Money, Note, Page, PersonCell, Status, When } from '../components/ui.tsx';
import { count, date, dateTime, minutes, planName } from '../lib/format.ts';

type Plan = 'personal' | 'business';
const words = {
  personal: { title: 'Identity checks', intro: 'People who want a Personal account send a live selfie. Nothing checks it automatically, so a person decides.', queue: 'kyc' },
  business: { title: 'Business applications', intro: 'Personal accounts that want to earn from their posts, run challenges and sell subscriptions.', queue: 'business' },
} as const;

export const KycReview = () => <Review key="personal" plan="personal" />;
export const BusinessReview = () => <Review key="business" plan="business" />;

function Review({ plan }: { plan: Plan }) {
  const waiting = useQueues()[words[plan].queue]?.count;
  return (
    <Page title={words[plan].title} intro={words[plan].intro}>
      <Queue<Application> base="applications" filters={{ plan }} waiting={waiting} icon={FileCheck} soon="New applications show up here, oldest first."
        detail={(a) => (plan === 'business' ? a.business_name : undefined)}>
        {(id, done) => <Case key={id} id={id} onDone={done} />}
      </Queue>
    </Page>
  );
}

/** met is null when only a person can tell. */
function Rule({ met, title, detail, draft }: { met: boolean | null; title: string; detail: ReactNode; draft?: boolean }) {
  return (
    <li>{met ? <CircleCheck size={19} className="ok" aria-label="Met" /> : <CircleDashed size={19} className="no" aria-label={met === null ? 'Check by hand' : 'Not met'} />}
      <div><b>{title}</b><div className="muted small">{detail}</div></div>{draft ? <Draft /> : <span />}</li>
  );
}

const reasons: Record<Plan, string[]> = {
  personal: ['The photo is too dark to see your face', 'Your face isn’t fully visible', 'This looks like a picture of a screen', 'The photo doesn’t match your profile'],
  business: ['The portfolio link doesn’t open', 'The document can’t be read', 'We need at least 3 examples of your own work', 'The work shown isn’t yours'],
};

function Case({ id, onDone }: { id: string; onDone: () => void }) {
  const detail = useApi<ApplicationDetail>(`applications/${id}`);
  const settings = useApi<Settings>('settings');
  const [ask, setAsk] = useState<'approve' | 'reject' | null>(null);
  const change = useChange(() => { setAsk(null); onDone(); });
  return (
    <Loaded from={detail} rows={8}>{(a) => {
      const rules = settings.data?.rules;
      const drafts = settings.data?.drafts;
      const need = rules?.min_direct_referrals ?? 5;
      const question: Ask | null = ask === null ? null : ask === 'approve' ? {
        title: `Approve ${planName[a.plan]} for @${a.person.username}?`, action: 'Approve',
        text: a.plan === 'personal' ? 'Their account changes now, and referral commission opens up for them. They get a notification.' : 'Their account changes now. They can earn from new posts, run challenges, submit ads and open subscription pages. They get a notification.',
      } : {
        title: `Reject @${a.person.username}?`, action: 'Reject', danger: true,
        text: 'They can apply again, which costs another fee. The fee they paid is not refunded.',
        reason: { label: 'What should they fix?', hint: 'They will read this.', ideas: reasons[a.plan] },
      };
      return (
        <>
          <div className="case">
            <div className="stack">
              <Back onClick={onDone}>All applications</Back>
              {a.document.mime === 'application/pdf'
                ? <a className="btn" href={fileUrl(a.document.url)} target="_blank" rel="noreferrer"><ExternalLink size={17} aria-hidden />Open the document</a>
                : <figure className="shot"><img src={fileUrl(a.document.url)} alt={a.plan === 'personal' ? `Selfie sent by ${a.person.display_name}` : `Document sent by ${a.person.display_name}`} /></figure>}
              <p className="dim small">Private. Only admins can open it. Don’t save or share it.</p>
            </div>
            <div className="stack loose">
              <div className="row between wrap" style={{ alignItems: 'start' }}>
                <PersonCell person={a.person} size={48} />
                <Status of={a.status} />
              </div>
              {a.status === 'rejected' && <Note tone="warn"><b>What they were told:</b> {a.review_note}</Note>}
              {a.plan === 'business' && <dl className="facts">
                <div><dt>Business name</dt><dd>{a.business_name}</dd></div>
                <div style={{ gridColumn: 'span 2' }}><dt>Portfolio</dt><dd><a href={a.portfolio_url} target="_blank" rel="noreferrer noopener">{a.portfolio_url.replace('https://', '')}</a></dd></div>
              </dl>}
              <section>
                <h3>{a.plan === 'personal' ? 'Look at the selfie' : 'Look at the work'}</h3>
                <ul style={{ listStyle: 'disc', paddingLeft: 20, marginTop: 6 }} className="muted">
                  {(a.plan === 'personal' ? ['One face, clear and not covered', 'A live photo, not a picture of a screen or a print', 'The same person as on their profile and posts']
                    : ['The document shows their name or business', 'The portfolio link opens and the work is their own', 'Their posts on Nexoracapism fit what they say they do']).map((t) => <li key={t}>{t}</li>)}
                </ul>
              </section>
              <section>
                <h3>Requirements</h3>
                <ul className="checks">
                  <Rule met={a.referrals >= need} title={`${need} direct referrals`} detail={<><Link to={`/referrals?open=${a.person.id}`}>{a.referrals} people joined with their code</Link></>} />
                  <Rule met title="Application fee" detail={<><Money value={a.fee} unit /> paid on {date(a.created_at)}</>} />
                  {a.plan === 'business' && <>
                    {drafts?.business_min_friends != null && <Rule draft met={a.friends >= drafts.business_min_friends} title={`About ${drafts.business_min_friends} friends`} detail={`${count(a.friends)} friends on Nexoracapism`} />}
                    {drafts?.business_min_samples != null && <Rule draft met={null} title={`${drafts.business_min_samples} unpaid content samples`} detail="The app collects one portfolio link, so count them there." />}
                  </>}
                </ul>
              </section>
              <dl className="facts">
                <div><dt>{a.contact.includes('@') ? 'Email' : 'Phone'}</dt><dd>{a.contact}</dd></div>
                <div><dt>Applied</dt><dd>{dateTime(a.created_at)}</dd></div>
                <div><dt>Joined</dt><dd>{date(a.joined_at)}</dd></div>
                <div><dt>Posts</dt><dd>{count(a.posts)}</dd></div>
                <div><dt>Own watch time</dt><dd>{minutes(a.watch_minutes)}</dd></div>
              </dl>
              {a.earlier.length > 0 && <section><h3>Earlier applications</h3><ul className="list">{a.earlier.map((e) => <li key={e.created_at}><div className="row between"><span>{planName[e.plan]}, <When at={e.created_at} /></span><Status of={e.status} /></div>{e.review_note && <p className="muted small">{e.review_note}</p>}</li>)}</ul></section>}
            </div>
          </div>
          {a.status === 'pending' && <footer className="case-foot"><Button kind="primary" icon={Check} onClick={() => setAsk('approve')}>Approve</Button><Button icon={X} onClick={() => setAsk('reject')}>Reject</Button><Link className="btn quiet" to={`/users?open=${a.person.id}`}>See their account</Link></footer>}
          <Confirm ask={question} busy={change.isPending} onClose={() => setAsk(null)} onYes={(note) => change.mutate({ path: `applications/${a.id}/review`, body: { decision: ask, note }, done: `${ask === 'approve' ? 'Approved' : 'Rejected'} @${a.person.username}` })} />
        </>
      );
    }}</Loaded>
  );
}
