import type { ReactNode } from 'react';

import type { Page } from '../api/types.ts';
import { useApi } from './hooks.ts';
import { Bone, Failed, Pager } from './ui.tsx';

export type Column<T> = { head: string; cell: (row: T) => ReactNode; right?: boolean; width?: number | string; 
  /** Left out when there is little room. Only for things the side panel or another screen also shows. */
  extra?: boolean };

type Props<T> = {
  columns: Column<T>[];
  rowKey: (row: T) => string;
  /** Opens the row. The first column becomes a button, so it works from the keyboard too. */
  onOpen?: (row: T) => void;
  openId?: string | null;
  empty: ReactNode;
};

/** A list from the API with its loading, empty, failed and paged states. */
export function ApiTable<T>({ path, ...rest }: Props<T> & { path: string }) {
  const list = useApi<Page<T>>(path);
  return <PageTable {...rest} list={list} />;
}

type List<T> = { data: Page<T> | undefined; error: unknown; isPlaceholderData: boolean; refetch: () => unknown };

export function PageTable<T>({ list, ...rest }: Props<T> & { list: List<T> }) {
  if (list.error) return <Failed error={list.error} retry={() => list.refetch()} />;
  if (list.data?.items.length === 0) return <>{rest.empty}</>;
  return (
    <div className={list.isPlaceholderData ? 'stale' : undefined} aria-busy={!list.data || list.isPlaceholderData}>
      <Rows {...rest} rows={list.data?.items} />
      {list.data && <Pager page={list.data.page} size={list.data.page_size} total={list.data.total} />}
    </div>
  );
}

export function Rows<T>({ rows, columns, rowKey, onOpen, openId }: Omit<Props<T>, 'empty'> & { rows: T[] | undefined }) {
  const side = (c: Column<T>) => `${c.right ? 'right' : ''} ${c.extra ? 'extra' : ''}`;
  return (
    <div className="scroll-x">
      <table className={`table ${onOpen ? 'click' : ''}`}>
        <thead><tr>{columns.map((c) => <th key={c.head} scope="col" className={side(c)} style={{ width: c.width }}>{c.head}</th>)}</tr></thead>
        <tbody>
          {rows ? rows.map((row) => (
            <tr key={rowKey(row)} data-on={openId === rowKey(row) || undefined} onClick={onOpen && ((e) => { if (!(e.target as HTMLElement).closest('a, button, input') && !getSelection()?.toString()) onOpen(row); })}>
              {columns.map((c, i) => (
                <td key={c.head} data-label={c.head} className={side(c)}>
                  {i === 0 && onOpen ? <button type="button" className="link" onClick={() => onOpen(row)}>{c.cell(row)}</button> : c.cell(row)}
                </td>
              ))}
            </tr>
          )) : Array.from({ length: 8 }, (_, n) => <tr key={n}>{columns.map((c, i) => <td key={c.head} data-label="" className={side(c)}><Bone w={i === 0 ? 180 : 64} h={i === 0 ? 34 : 14} /></td>)}</tr>)}
        </tbody>
      </table>
    </div>
  );
}
