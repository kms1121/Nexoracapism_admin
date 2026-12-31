import { Check, Eye, Film, Flag, Heart, Image, MessageCircle, Music, RotateCcw, ShieldCheck, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';

import type { Page as PageOf, PostDetail, PostFormat, PostRow } from '../api/types.ts';
import { useApi, useChange, useFilters, useQueues, useReady } from '../components/hooks.ts';
import { Confirm, Drawer } from '../components/overlay.tsx';
import { Badge, Bone, Button, Card, Empty, Failed, Loaded, Media, Meter, Money, Note, Page, Pager, PersonCell, SearchBox, Segments, Status, Tabs, When } from '../components/ui.tsx';
import { count, many, dateTime, duration, formatName, reasonName } from '../lib/format.ts';
import { micros } from '../lib/money.ts';

const icons = { post: Image, video: Film, song_mtv: Music } as const;

export function Content() {
  const f = useFilters();
  const reports = useReady('reports');
  const first = reports ? 'reported' : 'live';
  const state = f.get('state') || first;
  const list = useApi<PageOf<PostRow>>(f.path('posts', { state, format: f.get('format'), q: f.get('q') }));
  const reported = useQueues().reports?.count;
  return (
    <Page title="Moderation" intro={reports ? 'Reported posts come first, most reports at the top. You can also look through everything that is live.' : 'Everything that is live in the app. People can’t report a post there yet, so look through it yourself.'}>
      <Tabs label="Show" value={state} onChange={(s) => f.set({ state: s === first ? null : s })} items={[...(reports ? [{ key: 'reported', label: 'Reported', count: reported }] : []), { key: 'live', label: 'Live' }, { key: 'removed', label: 'Removed' }]} />
      <div className="bar">
        <SearchBox placeholder="Person, title or caption" />
        <Segments label="Kind of post" value={f.get('format')} onChange={(format) => f.set({ format })} items={[{ key: '', label: 'All' }, { key: 'post', label: 'Posts' }, { key: 'video', label: 'Videos' }, { key: 'song_mtv', label: 'Music' }]} />
      </div>
      {list.error ? <Card><Failed error={list.error} retry={() => list.refetch()} /></Card>
        : list.data?.items.length === 0 ? <Card><Empty icon={ShieldCheck} title={state === 'reported' && !f.get('q') && !f.get('format') ? 'No open reports' : 'Nothing matches'}>{state === 'reported' ? 'When someone reports a post, it shows up here.' : 'Try another filter or search.'}</Empty></Card>
          : <>
            <div className={`posts ${list.isPlaceholderData ? 'stale' : ''}`} aria-busy={!list.data}>
              {list.data ? list.data.items.map((p) => <PostCard key={p.id} post={p} onOpen={() => f.setOpen(p.id)} />)
                : Array.from({ length: 8 }, (_, i) => <div key={i} className="card post"><div className="art"><Bone h={150} /></div><div className="about"><Bone /><Bone w="60%" /></div></div>)}
            </div>
            {list.data && list.data.total > list.data.page_size && <Card pad={false}><Pager page={list.data.page} size={list.data.page_size} total={list.data.total} /></Card>}
          </>}
      <PostDrawer id={f.open} onClose={() => f.setOpen(null)} />
    </Page>
  );
}

function PostCard({ post: p, onOpen }: { post: PostRow; onOpen: () => void }) {
  const Icon = icons[p.format];
  return (
    <button type="button" className="card post" onClick={onOpen}>
      <span className="art">
        {p.media ? <Media file={p.media} alt="" still /> : <p className="clamp">{p.caption}</p>}
        {p.open_reports > 0 ? <Badge tone="bad" icon={Flag}>{p.open_reports} {p.open_reports === 1 ? 'report' : 'reports'}</Badge> : <Badge icon={Icon}>{formatName[p.format]}</Badge>}
        {p.media && p.media.duration_ms > 0 && <span className="time">{duration(p.media.duration_ms)}</span>}
      </span>
      <span className="about">
        <span className="strong clamp">{p.title || p.caption}</span>
        <PersonCell person={p.author} size={28} detail={<When at={p.created_at} />} />
        <span className="row wrap">
          <span className="dim small num">{many(p.views, 'view')}</span>
          {p.challenge && <Badge tone="info">Challenge</Badge>}{p.sponsor && <Badge tone="accent">Sponsored</Badge>}{p.channel && <Badge>Members only</Badge>}
        </span>
      </span>
    </button>
  );
}

const removeIdeas = ['Scam or fraud', 'Uses someone else’s work without permission', 'Bullying or harassment', 'Adult or violent content'];

function PostDrawer({ id, onClose }: { id: string | null; onClose: () => void }) {
  const detail = useApi<PostDetail>(id && `posts/${id}`);
  const reports = useReady('reports');
  const [ask, setAsk] = useState<'remove' | 'restore' | null>(null);
  const change = useChange(() => { setAsk(null); onClose(); });
  const p = detail.data?.id === id ? detail.data : undefined;
  const running = p?.challenge?.status === 'active';
  return (
    <>
      <Drawer open={id !== null} title={p ? formatName[p.format as PostFormat] : 'Post'} onClose={onClose} footer={p && (p.removed_at
        ? <Button kind="primary" icon={RotateCcw} onClick={() => setAsk('restore')}>Put it back</Button>
        : <><Button kind="danger" icon={Trash2} onClick={() => setAsk('remove')}>Remove post</Button>{p.open_reports > 0 && <Button icon={Check} busy={change.isPending} onClick={() => change.mutate({ path: `posts/${p.id}/dismiss-reports`, done: 'Kept the post and closed its reports' })}>Keep it, close reports</Button>}</>)}>
        <Loaded from={{ ...detail, data: p, isPlaceholderData: false }} rows={8}>{(post) => (
          <div className="stack loose">
            {post.files.map((file) => <figure key={file.url} className="shot"><Media file={file} alt="What the post shows" /></figure>)}
            <div className="row between"><PersonCell person={post.author} size={40} detail={`@${post.author.username}, ${dateTime(post.created_at)}`} /><Link to={`/users?open=${post.author.id}`}>See account</Link></div>
            <div>{post.title && <h2 className="break">{post.title}</h2>}<p className="break">{post.caption}</p></div>
            <div className="row wrap">{post.removed_at ? <Status of="removed" /> : <Status of="live" />}{post.channel && <Badge>Members of {post.channel}</Badge>}{post.sponsor && <Badge tone="accent">Paid for by {post.sponsor}</Badge>}</div>
            {post.removed_at && <Note tone="warn"><b>Removed <When at={post.removed_at} />.</b> {post.removed_reason}</Note>}
            <div className="row" style={{ gap: 20 }}>
              <span className="row num"><Eye size={17} aria-label="Views" />{count(post.views)}</span><span className="row num"><Heart size={17} aria-label="Likes" />{count(post.likes)}</span><span className="row num"><MessageCircle size={17} aria-label="Comments" />{count(post.comments)}</span>
            </div>
            {post.challenge && <section className="stack tight"><h3>Challenge</h3><Meter value={micros(post.challenge.funded)} max={micros(post.challenge.target)} good={post.challenge.status === 'paid'} label="Challenge funding" /><p className="muted small"><Money value={post.challenge.funded} /> of <Money value={post.challenge.target} unit /> funded</p></section>}
            {reports && <section>
              <h3>Reports</h3>
              {post.reports.length === 0 ? <p className="muted">Nobody has reported this post.</p> : (
                <ul className="list">{post.reports.map((r) => <li key={r.id}><div className="row between"><span className="strong">{reasonName[r.reason]}</span><span className="row"><span className="dim small"><When at={r.created_at} /></span>{r.status !== 'open' && <Badge>{r.status === 'upheld' ? 'Post removed' : 'Closed'}</Badge>}</span></div>{r.detail && <p className="break">{r.detail}</p>}<p className="dim small">From @{r.reporter.username}</p></li>)}</ul>
              )}
            </section>}
          </div>
        )}</Loaded>
      </Drawer>
      <Confirm busy={change.isPending} onClose={() => setAsk(null)} ask={ask === null || !p ? null : ask === 'remove' ? {
        title: 'Remove this post?', action: 'Remove', danger: true,
        text: <><p>It disappears for everyone at once. You can put it back later.</p>{running && <p style={{ marginTop: 8 }}><b>It has a running challenge.</b> The {p.challenge!.funded} NxD already funded stays held, and the owner has not yet decided what happens to it or to the entry.</p>}</>,
        reason: { label: 'Reason', hint: 'Kept in the admin log.', ideas: removeIdeas },
      } : { title: 'Put this post back?', action: 'Put it back', text: 'Everyone who could see it before can see it again.' }}
        onYes={(reason) => change.mutate({ path: `posts/${id}/${ask}`, body: { reason }, done: ask === 'remove' ? 'Removed the post' : 'The post is live again' })} />
    </>
  );
}
