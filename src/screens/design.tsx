import { Inbox, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';

import { DayChart, Split } from '../components/charts.tsx';
import { Confirm, Drawer, toast } from '../components/overlay.tsx';
import { Badge, Bones, Button, Card, Delta, Draft, Empty, Failed, Field, Meter, Note, Page, PersonCell, PlanBadge, Segments, Select, Stat, Stats, Status, Tabs } from '../components/ui.tsx';
import { count } from '../lib/format.ts';

const colours = ['bg', 'surface', 'sunken', 'line', 'line-strong', 'text', 'muted', 'dim', 'accent', 'accent-soft', 'accent-text', 'good', 'good-soft', 'warn', 'warn-soft', 'bad', 'bad-soft', 'bad-fill', 'info', 'info-soft', 'series-1', 'series-2', 'series-3', 'series-4'];
const sizes = [['hero', 'The one big number on Overview'], ['2xl', 'Page title'], ['xl', 'Large figure'], ['lg', 'Section title'], ['md', 'Everything else'], ['sm', 'Help text'], ['xs', 'Badges and table heads']];
const person = { id: 'a1', username: 'mayachen', display_name: 'Maya Chen', avatar_url: null, plan: 'business', status: 'active' } as const;
const dates = Array.from({ length: 14 }, (_, i) => `2026-12-${String(i + 10).padStart(2, '0')}`);

/** Every shared part in one place, in its real states. For whoever builds the next screen. */
export function Design() {
  const [tab, setTab] = useState('one');
  const [range, setRange] = useState('30');
  const [box, setBox] = useState(false);
  const [side, setSide] = useState(false);
  return (
    <Page title="Design system" intro="Every shared part of this site, in its real states. Values live in src/styles/tokens.css and the parts in src/components.">
      <Card title="Colour" intro="Use the name, never the value. Each one has a light and a dark version."><div className="swatches">{colours.map((c) => <div key={c}><i style={{ background: `var(--${c})` }} /><span className="mono small">{c}</span></div>)}</div></Card>
      <Card title="Type" intro="Inter, in seven sizes"><div className="stack">{sizes.map(([size, use]) => <div key={size} className="row wrap" style={{ alignItems: 'baseline', gap: 16 }}><span style={{ fontSize: `var(--t-${size})`, lineHeight: 1.2, fontWeight: size === 'md' || size === 'sm' || size === 'xs' ? 400 : 650 }}>{use}</span><span className="mono dim small">t-{size}</span></div>)}</div></Card>
      <Card title="Buttons"><div className="row wrap">
        <Button kind="primary" icon={Plus}>Primary</Button><Button>Plain</Button><Button kind="quiet">Quiet</Button><Button kind="danger" icon={Trash2}>Danger</Button><Button kind="primary" busy>Saving</Button><Button disabled>Not available</Button><Button small>Small</Button><Button icon={Trash2} aria-label="Only an icon" />
      </div></Card>
      <Card title="Badges" intro="One colour for each meaning. “Not decided yet” marks a rule the owner still has to settle."><div className="row wrap">
        <Status of="pending" /><Status of="approved" /><Status of="rejected" /><Status of="published" /><Status of="suspended" /><Status of="banned" /><PlanBadge plan="free" /><PlanBadge plan="personal" /><PlanBadge plan="business" /><Badge tone="accent">Sponsored</Badge><Draft />
      </div></Card>
      <Card title="Fields"><div className="facts" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))' }}>
        <Field label="Normal" hint="Help goes here" placeholder="Type something" /><Field label="With a problem" defaultValue="two" error="Enter an amount with up to 6 decimals." />
        <div className="field"><label>Choice</label><Select label="Choice" value="a" onChange={() => {}} items={[{ key: 'a', label: 'All plans' }, { key: 'b', label: 'Free' }]} /></div>
        <div className="field"><label>On or off</label><input type="checkbox" className="switch" defaultChecked aria-label="On or off" /></div>
      </div></Card>
      <Card title="Moving around"><div className="stack loose">
        <Tabs label="Example" value={tab} onChange={setTab} items={[{ key: 'one', label: 'Waiting', count: 8 }, { key: 'two', label: 'Approved' }, { key: 'three', label: 'Rejected' }]} />
        <Segments label="Example range" value={range} onChange={setRange} items={[{ key: '7', label: '7 days' }, { key: '30', label: '30 days' }, { key: '90', label: '90 days' }]} />
      </div></Card>
      <Card title="Over the page"><div className="row wrap"><Button onClick={() => setBox(true)}>Ask first</Button><Button onClick={() => setSide(true)}>Side panel</Button><Button onClick={() => toast('Approved @mayachen')}>Say it worked</Button><Button onClick={() => toast('Can’t reach Nexoracapism.', 'bad')}>Say it failed</Button></div></Card>
      <Stats><Stat label="Number" value="1,284" foot={<Delta now={128} before={100} days={30} />} /><Stat label="Money" value="809.54" unit="NxD" /><Stat label="With a note" value="70%" foot="What it means, in a few words" /></Stats>
      <div className="grid">
        <div className="c6"><DayChart title="Bars" intro="For amounts each day" kind="bars" whole dates={dates} show={count} series={[{ name: 'New people', color: 1, values: [4, 6, 3, 8, 9, 7, 12, 10, 9, 14, 11, 16, 13, 18] }]} /></div>
        <div className="c6"><DayChart title="Lines" intro="For comparing two things over time" kind="lines" whole dates={dates} show={count} series={[{ name: 'Views', color: 1, values: [40, 44, 39, 52, 60, 58, 70, 66, 74, 80, 77, 90, 88, 97] }, { name: 'Finished ads', color: 2, values: [30, 36, 31, 43, 49, 47, 58, 55, 60, 67, 63, 74, 73, 80] }]} /></div>
        <Card className="c6" title="One whole, in parts"><Split label="Example" parts={[{ name: 'Owners', value: 60, text: '60.00', color: 1 }, { name: 'Platform', value: 40, text: '40.00', color: 2 }]} /></Card>
        <Card className="c6" title="People and progress"><div className="stack"><PersonCell person={person} /><Meter value={3} max={5} label="3 of 5" /><Meter value={5} max={5} good label="5 of 5" /></div></Card>
      </div>
      <div className="stack"><Note>Something useful to know.</Note><Note tone="warn">Something to be careful with.</Note><Note tone="bad">Something that went wrong.</Note></div>
      <div className="grid"><Card className="c4" title="Loading"><Bones /></Card><Card className="c4"><Empty icon={Inbox} title="Nothing here">Say what would show up here.</Empty></Card><Card className="c4"><Failed error={null} retry={() => {}} /></Card></div>
      <Confirm ask={box ? { title: 'Reject @mayachen?', action: 'Reject', danger: true, text: 'Say what happens next.', reason: { label: 'What should they fix?', hint: 'They will read this.', ideas: ['The photo is too dark'] } } : null} onClose={() => setBox(false)} onYes={() => { setBox(false); toast('Rejected @mayachen'); }} />
      <Drawer open={side} title="Side panel" onClose={() => setSide(false)} footer={<Button kind="primary" onClick={() => setSide(false)}>Done</Button>}><p>For looking at one thing without leaving the list.</p></Drawer>
    </Page>
  );
}
