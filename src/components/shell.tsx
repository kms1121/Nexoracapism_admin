import { ArrowDownToLine, BadgeCheck, BookOpen, Briefcase, ChevronDown, CircleDollarSign, Coins, FlaskConical, Gauge, Landmark, LogOut, Megaphone, Menu as MenuIcon, Moon, Palette, Search, ShieldAlert, SlidersHorizontal, Sun, Target, UserPlus, Users, type LucideIcon } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Link, NavLink, Outlet, useNavigate } from 'react-router';

import { api, sampleMode, sampleSwitches } from '../api/client.ts';
import type { Admin, QueueKey } from '../api/types.ts';
import { useQueues } from './hooks.ts';
import { Drawer, Menu, toast } from './overlay.tsx';
import { Avatar, Button } from './ui.tsx';

type Item = { to: string; label: string; icon: LucideIcon; queue?: QueueKey };
const groups: { name: string; items: Item[] }[] = [
  { name: '', items: [{ to: '/', label: 'Overview', icon: Gauge }] },
  { name: 'People', items: [
    { to: '/users', label: 'Users', icon: Users },
    { to: '/kyc', label: 'Identity checks', icon: BadgeCheck, queue: 'kyc' },
    { to: '/business', label: 'Business applications', icon: Briefcase, queue: 'business' },
    { to: '/referrals', label: 'Referrals', icon: UserPlus },
  ] },
  { name: 'Content', items: [
    { to: '/content', label: 'Moderation', icon: ShieldAlert, queue: 'reports' },
    { to: '/challenges', label: 'Challenges', icon: Target },
    { to: '/advertising', label: 'Advertising', icon: Megaphone, queue: 'ads' },
    { to: '/subscriptions', label: 'Subscriptions', icon: BookOpen },
  ] },
  { name: 'Money', items: [
    { to: '/deposits', label: 'Deposits', icon: ArrowDownToLine, queue: 'deposits' },
    { to: '/coins', label: 'Coins', icon: CircleDollarSign },
    { to: '/commissions', label: 'Commissions', icon: Coins },
    { to: '/finance', label: 'Finance', icon: Landmark, queue: 'withdrawals' },
  ] },
  { name: 'Platform', items: [{ to: '/rules', label: 'Platform rules', icon: SlidersHorizontal }] },
];

function Nav({ onGo }: { onGo?: () => void }) {
  const queues = useQueues();
  return (
    <nav className="nav" aria-label="Main">
      {groups.map((g) => (
        <div key={g.name}>
          {g.name && <h2>{g.name}</h2>}
          {g.items.map(({ to, label, icon: Icon, queue }) => {
            const waiting = queue ? queues[queue]?.count : 0;
            return <NavLink key={to} to={to} end={to === '/'} onClick={onGo}><Icon size={18} aria-hidden />{label}{waiting ? <span className="pill" aria-label={`${waiting} waiting`}>{waiting}</span> : null}</NavLink>;
          })}
        </div>
      ))}
    </nav>
  );
}

const Brand = () => <Link to="/" className="brand"><span className="mark"><img src="/logo-mark.png" alt="" /></span><span>Nexoracapism<small>Admin</small></span></Link>;

export function useTheme(): [string, () => void] {
  const [theme, setTheme] = useState(document.documentElement.dataset.theme ?? 'light');
  return [theme, () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem('nx_admin_theme', next); } catch { /* private window: keep it for this visit */ }
    setTheme(next);
  }];
}

function SampleMenu() {
  const client = useQueryClient();
  const [, redraw] = useState(0);
  const flip = (key: keyof typeof sampleSwitches) => { sampleSwitches[key] = !sampleSwitches[key]; redraw((n) => n + 1); void client.resetQueries({ predicate: (q) => q.queryKey[0] !== 'me' }); };
  return (
    <Menu button={(p) => <Button small icon={FlaskConical} aria-label="Sample data" {...p}><span className="hide-phone">Sample data</span></Button>}>
      {(close) => <>
        <p>Everything here is made up, and changes are lost when you reload. Nothing reaches the real API.</p>
        <label className="item">Slow connection<input type="checkbox" className="switch" checked={sampleSwitches.slow} onChange={() => flip('slow')} /></label>
        <label className="item">Requests fail<input type="checkbox" className="switch" checked={sampleSwitches.broken} onChange={() => flip('broken')} /></label>
        <Link to="/design" className="item" onClick={close}><Palette size={17} aria-hidden />Design system</Link>
      </>}
    </Menu>
  );
}

export function Shell({ admin }: { admin: Admin }) {
  const [menu, setMenu] = useState(false);
  const [theme, flipTheme] = useTheme();
  const navigate = useNavigate();
  const client = useQueryClient();
  const find = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const text = String(new FormData(e.currentTarget).get('q')).trim();
    navigate(text ? `/users?q=${encodeURIComponent(text)}` : '/users');
    e.currentTarget.reset();
  };
  const signOut = async () => {
    try { await api('POST', '/v1/admin/logout'); await client.resetQueries(); navigate('/'); } catch { toast('Couldn’t sign out. Try again.', 'bad'); }
  };
  return (
    <div className="shell">
      <a className="skip" href="#main">Skip to content</a>
      <aside className="side"><Brand /><Nav /></aside>
      <Drawer side="left" open={menu} title="Menu" onClose={() => setMenu(false)}><Nav onGo={() => setMenu(false)} /></Drawer>
      <div>
        <header className="top">
          <Button className="menu-button" kind="quiet" icon={MenuIcon} aria-label="Open menu" onClick={() => setMenu(true)} />
          <form className="with-icon find" role="search" onSubmit={find}><Search size={17} aria-hidden /><input className="input" name="q" placeholder="Find a person" aria-label="Find a person by name, username, email or phone" /></form>
          <span className="grow" />
          {sampleMode && <SampleMenu />}
          <Button kind="quiet" icon={theme === 'dark' ? Sun : Moon} aria-label={theme === 'dark' ? 'Use light mode' : 'Use dark mode'} onClick={flipTheme} />
          <Menu button={(p) => <button type="button" className="btn quiet" style={{ padding: '0 6px' }} aria-label="Your account" {...p}><Avatar person={{ id: admin.id, display_name: admin.display_name, avatar_url: null }} size={30} /><ChevronDown size={16} aria-hidden /></button>}>
            {() => <><p><b style={{ color: 'var(--text)' }}>{admin.display_name}</b><br />{admin.email}</p><button type="button" className="item" onClick={signOut}><LogOut size={17} aria-hidden />Sign out</button></>}
          </Menu>
        </header>
        <main id="main" className="main" tabIndex={-1} style={{ outline: 'none' }}><Outlet /></main>
      </div>
    </div>
  );
}
