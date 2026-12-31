import { ArrowLeft, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

import type { Page as PageOf, Person, ReviewStatus } from '../api/types.ts';
import { FRESH, useApi, useFilters } from './hooks.ts';
import { Bones, Button, Card, Empty, Failed, Pager, PersonCell, SearchBox, Tabs, When } from './ui.tsx';
import { waited } from '../lib/format.ts';

type Row = { id: string; person: Person; created_at: string; reviewed_at: string | null };

/** Things that wait for a decision: the list on the left, one of them on the right.
 *  children shows the one that is open, and calls done to go on to the next. */
export function Queue<T extends Row>({ base, filters = {}, waiting, icon, soon, detail, extra, children }: {
  base: string; filters?: Record<string, string>; waiting?: number; icon: LucideIcon; soon: string;
  detail: (row: T) => ReactNode; extra?: ReactNode; children: (id: string, done: () => void) => ReactNode;
}) {
  const f = useFilters();
  const status = (f.get('status') || 'pending') as ReviewStatus;
  const list = useApi<PageOf<T>>(f.path(base, { ...filters, status, q: f.get('q') }), status === 'pending' ? FRESH : undefined);
  // Without a choice in the address, a wide screen shows the first one in the queue.
  const shown = f.open ?? list.data?.items[0]?.id ?? null;
  const done = () => f.setOpen(null);
  return (
    <>
      <Tabs label="Status" value={status} onChange={(s) => f.set({ status: s === 'pending' ? null : s })} items={[{ key: 'pending', label: 'Waiting', count: waiting }, { key: 'approved', label: 'Approved' }, { key: 'rejected', label: 'Rejected' }]} />
      <div className="bar"><SearchBox placeholder="Name, username, email or phone" />{extra}</div>
      {list.error ? <Card><Failed error={list.error} retry={() => list.refetch()} /></Card>
        : list.data?.items.length === 0 ? <Card><Empty icon={icon} title={f.get('q') ? 'Nobody matches' : status === 'pending' ? 'The queue is empty' : `Nothing ${status} yet`}>{!f.get('q') && status === 'pending' && soon}</Empty></Card>
          : (
            <div className="review" data-open={f.open !== null}>
              <div className="card queue" style={{ overflow: 'hidden' }}>
                {!list.data ? <div className="pad"><Bones rows={6} /></div> : <>
                  <ul className={`queue-list ${list.isPlaceholderData ? 'stale' : ''}`}>
                    {list.data.items.map((row) => (
                      <li key={row.id}><button type="button" aria-current={row.id === shown} onClick={() => f.setOpen(row.id)}>
                        <PersonCell person={row.person} detail={detail(row)} />
                        <span className="dim small" style={{ whiteSpace: 'nowrap' }}>{status === 'pending' ? waited(row.created_at) : <When at={row.reviewed_at ?? row.created_at} />}</span>
                      </button></li>
                    ))}
                  </ul>
                  <Pager page={list.data.page} size={list.data.page_size} total={list.data.total} />
                </>}
              </div>
              <div className="card detail">{shown ? children(shown, done) : <div className="pad"><Bones rows={8} /></div>}</div>
            </div>
          )}
    </>
  );
}

/** Back to the list. Only shows on a phone, where the list and the case don't fit side by side. */
export const Back = ({ onClick, children }: { onClick: () => void; children: ReactNode }) => <Button small kind="quiet" icon={ArrowLeft} className="back" onClick={onClick}>{children}</Button>;
