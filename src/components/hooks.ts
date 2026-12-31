import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';

import { api } from '../api/client.ts';
import { ApiError, messageOf } from '../api/errors.ts';
import type { Admin, NotReady, Queue } from '../api/types.ts';
import { toast } from './overlay.tsx';

/** Queues are asked for again this often, because the app adds to them all day. */
export const FRESH = 30_000;

/** Loads something from the admin API. While it reloads, the old answer stays on screen. */
export function useApi<T>(path: string | null, every?: number) {
  return useQuery({
    queryKey: [path],
    enabled: path !== null,
    refetchInterval: every,
    queryFn: ({ signal }) => api<T>('GET', `/v1/admin/${path}`, undefined, signal),
    placeholderData: keepPreviousData,
  });
}

export const useAdmin = () => useApi<Admin>('me');
/** False for a part of the site the app cannot feed yet. */
export function useReady(part: NotReady): boolean {
  return !useAdmin().data?.not_ready.includes(part);
}
export function useQueues(): Partial<Record<Queue['key'], Queue>> {
  const { data } = useApi<{ queues: Queue[] }>('queues', FRESH);
  return Object.fromEntries((data?.queues ?? []).map((q) => [q.key, q]));
}

type Change = { path: string; body?: unknown; method?: 'POST' | 'PUT'; done: string };

/** Sends a change, then reloads what is on screen, because most screens count the same rows. */
export function useChange(after?: () => void) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ path, body, method = 'POST' }: Change) => api(method, `/v1/admin/${path}`, body ?? {}),
    onSuccess: async (_result, { done }) => {
      after?.();
      toast(done);
      await client.invalidateQueries();
    },
    onError: (error, { path }) => {
      toast(messageOf(error), 'bad');
      // Someone else was first, so show what they did. Unsaved rules stay, to compare by hand.
      if (error instanceof ApiError && error.code === 'already_done' && path !== 'settings') void client.invalidateQueries();
    },
  });
}

/** Filters live in the address, so a filtered list can be shared, reloaded and gone back to. */
export function useFilters() {
  const [params, setParams] = useSearchParams();
  const set = useCallback((next: Record<string, string | null>, { keep = false } = {}) => {
    setParams((old) => {
      const copy = new URLSearchParams(old);
      if (!keep) { copy.delete('page'); copy.delete('open'); }
      for (const [key, value] of Object.entries(next)) value ? copy.set(key, value) : copy.delete(key);
      return copy;
    }, { replace: true });
  }, [setParams]);
  const get = (key: string) => params.get(key) ?? '';
  return {
    get, set,
    open: get('open') || null,
    setOpen: (id: string | null) => set({ open: id }, { keep: true }),
    /** The API path for a list, with only the filters that are set. */
    path: (base: string, filters: Record<string, string>) => {
      const query = new URLSearchParams();
      for (const [key, value] of Object.entries({ ...filters, page: get('page') })) if (value) query.set(key, value);
      return query.size ? `${base}?${query}` : base;
    },
  };
}

export function useLater<T>(value: T, ms: number): T {
  const [later, setLater] = useState(value);
  useEffect(() => { const timer = setTimeout(() => setLater(value), ms); return () => clearTimeout(timer); }, [value, ms]);
  return later;
}

export function useTitle(title: string) {
  useEffect(() => { document.title = `${title} · Nexoracapism Admin`; }, [title]);
}
