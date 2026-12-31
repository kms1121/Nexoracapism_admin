import { Plus, QrCode, Trash2, Wallet } from 'lucide-react';
import { useState, type FormEvent } from 'react';

import { fileUrl } from '../api/client.ts';
import type { Coin, Coins as Data, PaymentOption } from '../api/types.ts';
import { useApi, useChange } from '../components/hooks.ts';
import { Confirm, Drawer } from '../components/overlay.tsx';
import { Button, Card, Draft, Empty, Field, Loaded, Note, Page, Segments } from '../components/ui.tsx';
import { ago, coinName } from '../lib/format.ts';
import { amount, fromMicros, micros, nxcFor, ONE, toMicros } from '../lib/money.ts';

const MOST = 1_000_000 * ONE;
const coins: Coin[] = ['nxd', 'nxc'];

export function Coins() {
  const data = useApi<Data>('coins');
  return (
    <Page title="Coins" intro="What one NxC costs, and where people send their payments. The app shows a change at once.">
      <Loaded from={data} rows={8}>{(d) => (
        <div className="stack" style={{ gap: 'var(--s4)' }}>
          <Price key={d.nxc_price} data={d} />
          <Places options={d.options} />
        </div>
      )}</Loaded>
    </Page>
  );
}

const inNxC = (dollars: number, price: number) => `${amount(fromMicros(nxcFor(dollars, price)))} NxC`;

function Price({ data }: { data: Data }) {
  const [text, setText] = useState('');
  const [asking, setAsking] = useState(false);
  const change = useChange(() => setAsking(false));
  const now = micros(data.nxc_price);
  const next = toMicros(text);
  const wrong = text.trim() === '' ? undefined : next === null ? 'Enter a price with up to 6 decimals.' : next === 0 || next > MOST ? 'Enter a price above 0, up to US$1,000,000.' : next === now ? 'That is already the price.' : undefined;
  const ready = next !== null && !wrong;
  const entries = [data.challenge_min_entry, '10', data.challenge_max_entry].filter((e, i, list) => list.indexOf(e) === i);
  const cost = (price: number) => entries.map((e) => inNxC(micros(e), price));
  const submit = (e: FormEvent) => { e.preventDefault(); if (ready) setAsking(true); };
  return (
    <div className="grid">
      <Card className="c5" title="NxC price">
        <form className="stack loose" onSubmit={submit}>
          <div>
            <p className="figure num">US${amount(data.nxc_price)} <small>for 1 NxC</small></p>
            <p className="muted small">{data.price_changed_at ? `Set ${ago(data.price_changed_at)} by ${data.price_changed_by}` : <><Draft /> No admin has set a price here yet.</>}</p>
          </div>
          <Field label="New price" hint="In US dollars, for one NxC" error={wrong}>
            {(props) => <div className="affix" data-bad={!!wrong}><input className="input" {...props} inputMode="decimal" autoComplete="off" placeholder={amount(data.nxc_price)} value={text} onChange={(e) => setText(e.target.value)} /><span>US$</span></div>}
          </Field>
          <div><Button type="submit" kind="primary" disabled={!ready}>Change the price</Button></div>
        </form>
      </Card>
      <Card className="c7" title="What a challenge costs" intro="The entry is set in dollars and paid in NxC">
        <div className="lines">
          <div className="dim small"><span>Entry</span><span className="row" style={{ gap: 'var(--s5)' }}><span>Now</span>{ready && <span>With the new price</span>}</span></div>
          {entries.map((e, i) => <div key={e}><span>US${amount(e)}</span><span className="row num" style={{ gap: 'var(--s5)' }}><span>{cost(now)[i]}</span>{ready && <b>{cost(next)[i]}</b>}</span></div>)}
        </div>
        <p className="muted small" style={{ marginTop: 12 }}>NxD is always US$1 and has no price to set. Challenges that already started keep what they cost.</p>
      </Card>
      <Confirm busy={change.isPending} onClose={() => setAsking(false)} ask={asking && ready ? {
        title: `Change the price to US$${amount(fromMicros(next))}?`, action: 'Change the price',
        text: <><p>One NxC costs US${amount(data.nxc_price)} now. A US$10 challenge will cost {inNxC(10 * ONE, next)} instead of {inNxC(10 * ONE, now)}.</p><p style={{ marginTop: 8 }}>NxC that people already own is worth {next > now ? 'more' : 'less'} from now on. Someone paying for a challenge at this moment sees the new price first.</p></>,
      } : null} onYes={() => change.mutate({ method: 'PUT', path: 'coins/price', body: { price: fromMicros(next!), seen: data.nxc_price }, done: `One NxC now costs US$${amount(fromMicros(next!))}` })} />
    </div>
  );
}

function Places({ options }: { options: PaymentOption[] }) {
  const [adding, setAdding] = useState<Coin | null>(null);
  const [removing, setRemoving] = useState<PaymentOption | null>(null);
  const change = useChange(() => setRemoving(null));
  return (
    <>
      <div className="grid">
        {coins.map((coin) => {
          const mine = options.filter((o) => o.coin === coin);
          return (
            <Card key={coin} className="c6" title={`Where people pay for ${coinName[coin]}`} intro="Shown on the deposit screen in the app" actions={<Button small icon={Plus} onClick={() => setAdding(coin)}>Add</Button>}>
              {mine.length === 0 ? <Empty icon={Wallet} title={`Nobody can buy ${coinName[coin]} yet`}>Add a bank account or a wallet address first.</Empty> : (
                <ul className="list" style={{ marginTop: -8 }}>{mine.map((o) => (
                  <li key={o.id} className="row" style={{ alignItems: 'start', gap: 'var(--s3)' }}>
                    {o.qr_url ? <a href={fileUrl(o.qr_url)} target="_blank" rel="noreferrer" className="qr"><img src={fileUrl(o.qr_url)} alt={`QR code of ${o.label}`} /></a> : <span className="qr" aria-hidden><QrCode size={24} strokeWidth={1.4} /></span>}
                    <div className="grow"><b className="break">{o.label}</b><p className="muted small break">{o.account_name}</p><p className="mono break">{o.address}</p></div>
                    <Button small kind="quiet" icon={Trash2} aria-label={`Remove ${o.label}`} onClick={() => setRemoving(o)} />
                  </li>
                ))}</ul>
              )}
            </Card>
          );
        })}
      </div>
      <Add key={adding} coin={adding} onClose={() => setAdding(null)} />
      <Confirm busy={change.isPending} onClose={() => setRemoving(null)} ask={removing && {
        title: `Remove ${removing.label}?`, action: 'Remove', danger: true,
        text: `The app stops showing it for ${coinName[removing.coin]}. Someone may have just paid there, so keep checking that account for a while.`,
      }} onYes={() => removing && change.mutate({ path: `payment-options/${removing.id}/remove`, done: `Removed ${removing.label}` })} />
    </>
  );
}

const fields = [
  { key: 'label', label: 'Name of the place', hint: 'A bank or a network, as people know it', max: 60 },
  { key: 'account_name', label: 'Account name', hint: 'Who the payment goes to', max: 80 },
  { key: 'address', label: 'Account number or address', hint: 'Copy it from your bank or wallet. Don’t type it by hand.', max: 200 },
] as const;

function Add({ coin: start, onClose }: { coin: Coin | null; onClose: () => void }) {
  const [coin, setCoin] = useState<Coin>(start ?? 'nxd');
  const [values, setValues] = useState({ label: '', account_name: '', address: '' });
  const [file, setFile] = useState<File | null>(null);
  const [tried, setTried] = useState(false);
  const change = useChange(onClose);
  const badFile = file && (!/^image\/(png|jpeg|webp)$/.test(file.type) ? 'Choose a JPG, PNG or WebP picture.' : file.size > 10 * 1024 * 1024 ? 'Choose a picture under 10 MB.' : undefined);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (badFile || fields.some((f) => !values[f.key].trim())) return;
    const body = new FormData();
    body.set('coin', coin);
    for (const f of fields) body.set(f.key, values[f.key].trim());
    if (file) body.set('file', file);
    change.mutate({ path: 'payment-options', body, done: `People can now pay for ${coinName[coin]} there` });
  };
  return (
    <Drawer open={start !== null} title="Add a place to pay" onClose={onClose} footer={<><Button type="submit" form="add-place" kind="primary" busy={change.isPending}>Add it</Button><Button onClick={onClose}>Cancel</Button></>}>
      <form id="add-place" className="stack loose" onSubmit={submit} noValidate>
        <Note tone="warn"><b>People send real money here.</b> Check every character. A payment to a wrong address can’t be called back.</Note>
        <div className="field"><b className="small">For which coin?</b><div><Segments label="Coin" value={coin} onChange={setCoin} items={coins.map((key) => ({ key, label: coinName[key] }))} /></div></div>
        {fields.map((f) => <Field key={f.key} label={f.label} hint={f.hint} maxLength={f.max} autoComplete="off" value={values[f.key]} onChange={(e) => setValues({ ...values, [f.key]: e.target.value })} error={tried && !values[f.key].trim() ? 'Fill this in.' : undefined} />)}
        <Field label="QR code (optional)" hint="People can scan it instead of copying the address" error={badFile || undefined}>
          {(props) => <input className="input file" {...props} type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />}
        </Field>
      </form>
    </Drawer>
  );
}
