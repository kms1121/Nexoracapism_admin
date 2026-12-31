// Drawn stand-ins for uploads, so the sample data never uses a photo of a real person.

const uri = (svg: string) => `data:image/svg+xml,${encodeURIComponent(svg)}`;

function hash(text: string): number {
  let h = 2166136261;
  for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
}

const skies = [['#1B1445', '#6550F3', '#F2879B'], ['#07203F', '#0A6CFF', '#7EE3B7'], ['#2A1033', '#B02FEF', '#FFB86B'], ['#0C2B2E', '#0098A8', '#F6E27A'], ['#1D1A3A', '#4338CA', '#7DD3FC']];

/** A night skyline, like the demo pictures in the API's seed command. */
export function picture(id: string): string {
  const h = hash(id);
  const [a, b, c] = skies[h % skies.length]!;
  let x = 0;
  let towers = '';
  for (let i = 0; x < 640; i++) {
    const n = (h >>> (i % 24)) & 63;
    const width = 34 + (n % 30);
    const top = 150 + ((n * 7 + i * 31) % 130);
    towers += `<rect x="${x}" y="${top}" width="${width}" height="${400 - top}" fill="#0B0A1E" fill-opacity="${0.72 + (n % 4) * 0.07}"/>`;
    for (let y = top + 14; y < 380; y += 26) if ((n + y + i) % 3) towers += `<rect x="${x + 8 + (y % 11)}" y="${y}" width="5" height="8" fill="${c}" fill-opacity=".75"/>`;
    x += width + 4;
  }
  return uri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 400"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${a}"/><stop offset=".7" stop-color="${b}"/><stop offset="1" stop-color="${c}"/></linearGradient></defs><rect width="640" height="400" fill="url(#g)"/><circle cx="${120 + (h % 400)}" cy="${70 + (h % 60)}" r="${20 + (h % 22)}" fill="#fff" fill-opacity=".85"/>${towers}</svg>`);
}

/** A drawn face, clearly marked as a sample. */
export function selfie(id: string): string {
  const h = hash(id);
  const skin = ['#F1C9A5', '#D9A077', '#B97A50', '#8A5636', '#E8B48C'][h % 5]!;
  const hair = ['#1C1512', '#3A2418', '#2B2B33', '#5A3A22'][(h >>> 4) % 4]!;
  const shirt = ['#6550F3', '#0098A8', '#F47230', '#33415C'][(h >>> 7) % 4]!;
  const wall = ['#E6E3F6', '#DCE9F5', '#EFE7DD', '#DFEDE6'][(h >>> 10) % 4]!;
  const long = (h >>> 12) % 2 ? `<path d="M196 230c-14 90-8 150 6 190h196c14-40 20-100 6-190z" fill="${hair}"/>` : '';
  return uri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 720"><rect width="600" height="720" fill="${wall}"/>${long}<path d="M80 720c10-130 90-190 220-190s210 60 220 190z" fill="${shirt}"/><rect x="255" y="430" width="90" height="130" rx="40" fill="${skin}"/><ellipse cx="300" cy="330" rx="112" ry="140" fill="${skin}"/><path d="M182 320c-10-120 50-170 118-170s130 48 118 170c-14-54-44-86-70-94-50 26-120 24-166 94z" fill="${hair}"/><circle cx="258" cy="334" r="9" fill="#1b1b22"/><circle cx="342" cy="334" r="9" fill="#1b1b22"/><path d="M262 400q38 30 76 0" stroke="#1b1b22" stroke-width="6" fill="none" stroke-linecap="round"/><rect y="664" width="600" height="56" fill="#000" fill-opacity=".55"/><text x="300" y="700" fill="#fff" font-family="Inter,sans-serif" font-size="24" text-anchor="middle">Sample drawing, not a real selfie</text></svg>`);
}

/** A business document, clearly marked as a sample. */
export function proof(name: string, id: string): string {
  const safe = name.replace(/[<>&"]/g, '');
  const lines = Array.from({ length: 7 }, (_, i) => `<rect x="70" y="${330 + i * 34}" width="${300 + (hash(id + i) % 160)}" height="10" rx="5" fill="#D9D8E8"/>`).join('');
  return uri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 780"><rect width="600" height="780" fill="#fff"/><rect x="24" y="24" width="552" height="732" fill="none" stroke="#C9C6E4" stroke-width="2"/><text x="70" y="110" font-family="Inter,sans-serif" font-size="17" fill="#6E7089">Business registration (sample)</text><text x="70" y="170" font-family="Inter,sans-serif" font-size="34" font-weight="700" fill="#191A2C">${safe}</text><text x="70" y="220" font-family="Inter,sans-serif" font-size="18" fill="#5D5F78">Video production, music and photography</text><line x1="70" y1="265" x2="530" y2="265" stroke="#E4E3F0" stroke-width="2"/>${lines}<circle cx="460" cy="650" r="52" fill="none" stroke="#6550F3" stroke-width="5"/><text x="460" y="656" font-family="Inter,sans-serif" font-size="17" text-anchor="middle" fill="#6550F3">SAMPLE</text></svg>`);
}

const clean = (text: string) => text.replace(/[<>&"]/g, '');

/** The photo of a payment, clearly marked as a sample. */
export function receipt(amount: string, place: string, name: string, when: string): string {
  const row = (y: number, label: string, value: string) => `<text x="60" y="${y}" font-size="22" fill="#6E7089">${label}</text><text x="540" y="${y}" font-size="22" font-weight="600" text-anchor="end" fill="#191A2C">${clean(value)}</text>`;
  return uri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 760" font-family="Inter,sans-serif"><rect width="600" height="760" fill="#EDEBF7"/><rect x="28" y="28" width="544" height="640" rx="28" fill="#fff"/><circle cx="300" cy="130" r="44" fill="#0B7A6C"/><path d="M280 131l14 14 27-29" stroke="#fff" stroke-width="8" fill="none" stroke-linecap="round" stroke-linejoin="round"/><text x="300" y="222" font-size="24" text-anchor="middle" fill="#5D5F78">Payment sent</text><text x="300" y="292" font-size="52" font-weight="700" text-anchor="middle" fill="#191A2C">US$${clean(amount)}</text><line x1="60" y1="340" x2="540" y2="340" stroke="#E4E3F0" stroke-width="2"/>${row(400, 'To', place)}${row(456, 'Name', name)}${row(512, 'When', when)}<text x="300" y="722" font-size="22" text-anchor="middle" fill="#5D5F78">Sample drawing, not a real payment</text></svg>`);
}

/** Looks like a QR code, but holds nothing. */
export function code(id: string): string {
  const h = hash(id);
  let dots = '';
  for (let y = 0; y < 21; y++) for (let x = 0; x < 21; x++) {
    const corner = (x < 8 && y < 8) || (x > 12 && y < 8) || (x < 8 && y > 12);
    if (!corner && Math.imul(h ^ (x * 73856093) ^ (y * 19349663), 2654435761) >>> 31) dots += `<rect x="${x}" y="${y}" width="1" height="1"/>`;
  }
  const eye = (x: number, y: number) => `<path d="M${x} ${y}h7v7h-7zM${x + 1} ${y + 1}v5h5v-5z" fill-rule="evenodd"/><rect x="${x + 2}" y="${y + 2}" width="3" height="3"/>`;
  return uri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="-2 -2 25 25"><rect x="-2" y="-2" width="25" height="25" fill="#fff"/><g fill="#191A2C">${eye(0, 0)}${eye(14, 0)}${eye(0, 14)}${dots}</g></svg>`);
}
