// Desenhos e instruções de acordes para violão, guitarra, baixo e teclado.
import { chordInfo, pcName, ptName, mod12, intervalName } from './chords.js';

const GUITAR_TUNING = [40, 45, 50, 55, 59, 64]; // Mi grave → Mi agudo
const BASS_TUNING = [28, 33, 38, 43]; // Mi, Lá, Ré, Sol
const GUITAR_STRING_NAMES = ['Mi grave', 'Lá', 'Ré', 'Sol', 'Si', 'Mi agudo'];
const BASS_STRING_NAMES = ['Mi', 'Lá', 'Ré', 'Sol'];

// Formas consagradas, usadas antes da busca automática.
const COMMON_SHAPES = [
  ['C', 'x32010'], ['C7', 'x32310'], ['C7M', 'x32000'], ['C9', 'x32030'], ['C/E', '032010'], ['C/G', '332010'], ['C/B', 'x22010'],
  ['D', 'xx0232'], ['D7', 'xx0212'], ['D7M', 'xx0222'], ['Dm', 'xx0231'], ['Dm7', 'xx0211'], ['Dsus4', 'xx0233'], ['D4', 'xx0233'],
  ['Dsus2', 'xx0230'], ['D2', 'xx0230'], ['D9', 'xx0230'], ['D/F#', '2x0232'], ['D/C', 'x30232'], ['D/A', 'x00232'],
  ['E', '022100'], ['E7', '020100'], ['E7M', '021100'], ['Em', '022000'], ['Em7', '022030'], ['Esus4', '022200'], ['E4', '022200'],
  ['E9', '024100'], ['Em9', '024000'], ['E/G#', '4x2100'], ['Em/D', 'xx0000'],
  ['F', '133211'], ['F7M', 'xx3210'], ['Fm', '133111'], ['F/A', 'x03211'], ['F9', 'xx3011'],
  ['G', '320003'], ['G7', '320001'], ['G7M', '3x4432'], ['G/B', 'x20003'], ['G/D', 'xx0003'], ['G/F#', '2x0003'],
  ['A', 'x02220'], ['A7', 'x02020'], ['A7M', 'x02120'], ['Am', 'x02210'], ['Am7', 'x02010'], ['Asus4', 'x02230'], ['A4', 'x02230'],
  ['Asus2', 'x02200'], ['A2', 'x02200'], ['A9', 'x02420'], ['Am/G', '3x2210'], ['A/C#', 'x42220'], ['A/E', '002220'],
  ['A/B', 'x22220'], ['Am/C', 'x32210'],
  ['B', 'x24442'], ['B7', 'x21202'], ['Bm', 'x24432'], ['Bm7', 'x20202'], ['Bsus4', 'x24452'], ['B4', 'x24452'],
  ['B/D#', 'x6444x'], ['B/A', 'x04442'],
  ['F#m', '244222'], ['F#m7', '242222'], ['F#', '244322'], ['F#7', '242322'],
  ['C#m', 'x46654'], ['C#m7', 'x46454'], ['G#m', '466444'], ['G#m7', '464444'],
  ['Gm', '355333'], ['Gm7', '353333'], ['Cm', 'x35543'], ['Cm7', 'x35343'], ['Bbm', 'x13321'], ['Fm7', '131111'],
  ['D#m', 'x68876'], ['Ebm', 'x68876'], ['C#', 'x46664'], ['Db', 'x46664'], ['Bb7M', 'x13231'], ['E/A', 'x02100'],
  ['Bb', 'x13331'], ['Eb', 'x68886'], ['Ab', '466544'],
];

function shapeKey(info) {
  return `${info.rootPc}|${info.intervals.join(',')}|${info.bassPc}`;
}

let shapeIndex = null;
function getShapeIndex() {
  if (shapeIndex) return shapeIndex;
  shapeIndex = new Map();
  for (const [name, frets] of COMMON_SHAPES) {
    const info = chordInfo(name);
    if (!info) continue;
    const key = shapeKey(info);
    if (!shapeIndex.has(key)) shapeIndex.set(key, []);
    if (shapeIndex.get(key).some((f) => f.map((x) => (x < 0 ? 'x' : x)).join('') === frets)) continue;
    shapeIndex.get(key).push(frets.split('').map((c) => (c === 'x' ? -1 : parseInt(c, 10))));
  }
  return shapeIndex;
}

/** Atribui dedos (1–4) e detecta pestana. Retorna null se não der para tocar. */
function assignFingers(frets) {
  const fretted = [];
  frets.forEach((f, s) => { if (f > 0) fretted.push({ s, f }); });
  const fingers = frets.map(() => 0);
  if (!fretted.length) return { fingers, barre: null };
  const minF = Math.min(...fretted.map((n) => n.f));

  if (fretted.length <= 4) {
    const order = [...fretted].sort((a, b) => a.f - b.f || a.s - b.s);
    order.forEach((n, i) => { fingers[n.s] = i + 1; });
    return { fingers, barre: null };
  }
  // Pestana com o dedo 1 na menor casa, da corda mais grave com essa casa até a mais aguda tocada.
  const from = frets.findIndex((f) => f === minF);
  let to = frets.length - 1;
  while (to > from && frets[to] < 0) to--;
  for (let s = from; s <= to; s++) {
    if (frets[s] === 0) return null;
    if (frets[s] > 0 && frets[s] < minF) return null;
  }
  const others = fretted.filter((n) => n.f > minF).sort((a, b) => a.f - b.f || a.s - b.s);
  if (others.length > 3) return null;
  for (let s = from; s <= to; s++) if (frets[s] === minF) fingers[s] = 1;
  others.forEach((n, i) => { fingers[n.s] = i + 2; });
  return { fingers, barre: { fret: minF, from, to } };
}

function evaluate(frets, info, tuning) {
  const played = frets.map((f, s) => (f >= 0 ? s : -1)).filter((s) => s >= 0);
  if (played.length < Math.min(info.intervals.length <= 2 ? 2 : 4, tuning.length)) return null;
  const firstPlayed = played[0];
  // cordas abafadas só na região grave (e no máximo a 1ª corda no agudo)
  for (let s = firstPlayed; s < frets.length; s++) {
    if (frets[s] < 0 && !(s === frets.length - 1 && played.length >= 4)) return null;
  }
  const notes = played.map((s) => tuning[s] + frets[s]);
  if (mod12(notes[0]) !== info.bassPc) return null;
  const pcsPresent = new Set(notes.map(mod12));
  for (const i of info.essential) if (!pcsPresent.has(mod12(info.rootPc + i))) return null;
  const fing = assignFingers(frets);
  if (!fing) return null;
  const fretted = frets.filter((f) => f > 0);
  const minF = fretted.length ? Math.min(...fretted) : 0;
  const maxF = fretted.length ? Math.max(...fretted) : 0;
  if (maxF - minF > 3) return null;
  const opens = frets.filter((f) => f === 0).length;
  const missingFifth = info.intervals.includes(7) && !pcsPresent.has(mod12(info.rootPc + 7));
  const fingerCount = Math.max(0, ...fing.fingers);
  let score = minF * 1.2 + (maxF - minF) * 0.6 + fingerCount * 0.4 - played.length * 0.7 - opens * 0.3;
  if (fing.barre) score += 1.2;
  if (missingFifth) score += 0.6;
  if (opens && maxF > 5) score += 2;
  return { frets, ...fing, score, notes };
}

function searchGuitar(info, tuning, maxResults) {
  const pcs = new Set([...info.pcs, info.bassPc]);
  const results = new Map();
  for (let start = 1; start <= 12; start++) {
    const options = tuning.map((open) => {
      const opts = [-1];
      if (pcs.has(mod12(open))) opts.push(0);
      for (let f = start; f <= start + 3; f++) if (pcs.has(mod12(open + f))) opts.push(f);
      return opts;
    });
    const cur = new Array(tuning.length);
    const rec = (s) => {
      if (s === tuning.length) {
        const r = evaluate([...cur], info, tuning);
        if (r) {
          const k = r.frets.join(',');
          if (!results.has(k) || results.get(k).score > r.score) results.set(k, r);
        }
        return;
      }
      for (const o of options[s]) { cur[s] = o; rec(s + 1); }
    };
    rec(0);
  }
  return [...results.values()].sort((a, b) => a.score - b.score).slice(0, maxResults);
}

const cache = new Map();

/** Posições de violão/guitarra para um acorde. */
export function guitarVoicings(name, max = 4) {
  const key = 'g:' + name;
  if (cache.has(key)) return cache.get(key);
  const info = chordInfo(name);
  if (!info) return [];
  const out = [];
  const seen = new Set();
  for (const frets of getShapeIndex().get(shapeKey(info)) || []) {
    if (seen.has(frets.join(','))) continue;
    const fing = assignFingers(frets);
    if (!fing) continue;
    const notes = frets.map((f, s) => (f >= 0 ? GUITAR_TUNING[s] + f : null)).filter((n) => n !== null);
    out.push({ frets, ...fing, notes, score: -100 });
    seen.add(frets.join(','));
  }
  for (const v of searchGuitar(info, GUITAR_TUNING, max + 4)) {
    if (out.length >= max) break;
    if (!seen.has(v.frets.join(','))) { out.push(v); seen.add(v.frets.join(',')); }
  }
  cache.set(key, out);
  return out;
}

/** Power chord (quinta) para guitarra. */
export function powerChord(name) {
  const info = chordInfo(name);
  if (!info || !info.intervals.includes(7)) return null;
  const opts = [0, 1].map((s) => {
    const f = mod12(info.rootPc - GUITAR_TUNING[s]);
    return { s, f: f === 0 && s === 1 ? 0 : f };
  }).sort((a, b) => a.f - b.f);
  const { s, f } = opts[0];
  const frets = [-1, -1, -1, -1, -1, -1];
  frets[s] = f;
  frets[s + 1] = f + 2;
  frets[s + 2] = f + 2;
  const fingers = frets.map((x, i) => (x < 0 || x === 0 ? 0 : i === s ? 1 : i === s + 1 ? 3 : 4));
  return { frets, fingers, barre: null, power: true, notes: [] };
}

// ---------- SVG ----------

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export function fretboardSVG(voicing, tuning, opts = {}) {
  const n = tuning.length;
  const frets = voicing.frets;
  const fretted = frets.filter((f) => f > 0);
  const maxF = fretted.length ? Math.max(...fretted) : 0;
  const minF = fretted.length ? Math.min(...fretted) : 1;
  const base = maxF <= 4 ? 1 : minF;
  const rows = 4;
  const sx = 22, gx = opts.gap || 20, top = 30, gy = 24;
  const w = sx * 2 + gx * (n - 1) + 14;
  const h = top + gy * rows + 26;
  const X = (s) => sx + 10 + s * gx;
  const Y = (r) => top + r * gy;
  let svg = `<svg viewBox="0 0 ${w} ${h}" class="diagram" role="img" aria-label="${esc(opts.label || '')}">`;
  // casas
  for (let r = 0; r <= rows; r++) {
    svg += `<line x1="${X(0)}" y1="${Y(r)}" x2="${X(n - 1)}" y2="${Y(r)}" class="fret${r === 0 && base === 1 ? ' nut' : ''}"/>`;
  }
  for (let s = 0; s < n; s++) {
    svg += `<line x1="${X(s)}" y1="${Y(0)}" x2="${X(s)}" y2="${Y(rows)}" class="string"/>`;
  }
  if (base > 1) svg += `<text x="${X(0) - 8}" y="${Y(0) + gy / 2 + 4}" class="basefret" text-anchor="end">${base}ª</text>`;
  // abafadas / soltas
  frets.forEach((f, s) => {
    if (f < 0 && !opts.hideMutes) svg += `<text x="${X(s)}" y="${top - 9}" class="mute" text-anchor="middle">×</text>`;
    else if (f === 0) svg += `<circle cx="${X(s)}" cy="${top - 13}" r="5" class="open"/>`;
  });
  // pestana
  if (voicing.barre) {
    const r = voicing.barre.fret - base;
    svg += `<rect x="${X(voicing.barre.from) - 8}" y="${Y(r) + gy / 2 - 8}" width="${X(voicing.barre.to) - X(voicing.barre.from) + 16}" height="16" rx="8" class="dot"/>`;
    svg += `<text x="${X(voicing.barre.from) - 1}" y="${Y(r) + gy / 2 + 4}" class="finger" text-anchor="middle">1</text>`;
  }
  frets.forEach((f, s) => {
    if (f <= 0) return;
    if (voicing.barre && f === voicing.barre.fret && voicing.fingers[s] === 1) return;
    const r = f - base;
    const cls = opts.marks && opts.marks[s] === 'ghost' ? 'dot ghost' : 'dot';
    svg += `<circle cx="${X(s)}" cy="${Y(r) + gy / 2}" r="8" class="${cls}"/>`;
    const label = opts.noteLabels ? opts.noteLabels[s] : voicing.fingers[s] || '';
    if (label) svg += `<text x="${X(s)}" y="${Y(r) + gy / 2 + 4}" class="finger" text-anchor="middle">${esc(label)}</text>`;
  });
  // notas embaixo
  frets.forEach((f, s) => {
    if (f < 0) return;
    const nm = pcName(tuning[s] + f, opts.flat);
    svg += `<text x="${X(s)}" y="${Y(rows) + 17}" class="notename" text-anchor="middle">${nm}</text>`;
  });
  return svg + '</svg>';
}

function keyboardSVG(leftMidi, rightMidi, flat) {
  const all = [...leftMidi, ...rightMidi];
  const lo = Math.floor(Math.min(...all) / 12) * 12;
  const hi = Math.floor(Math.max(...all) / 12) * 12 + 11;
  const whitePcs = [0, 2, 4, 5, 7, 9, 11];
  const whites = [];
  for (let m = lo; m <= hi; m++) if (whitePcs.includes(mod12(m))) whites.push(m);
  const ww = 16, wh = 70, bw = 10, bh = 44;
  const w = whites.length * ww + 2;
  let svg = `<svg viewBox="0 0 ${w} ${wh + 20}" class="diagram keyboard" role="img">`;
  const cls = (m) => (leftMidi.includes(m) ? ' left' : rightMidi.includes(m) ? ' right' : '');
  whites.forEach((m, i) => {
    svg += `<rect x="${1 + i * ww}" y="1" width="${ww}" height="${wh}" class="wkey${cls(m)}"/>`;
    if (cls(m)) svg += `<text x="${1 + i * ww + ww / 2}" y="${wh + 15}" class="notename" text-anchor="middle">${pcName(m, flat)}</text>`;
  });
  whites.forEach((m, i) => {
    const b = m + 1;
    if (b <= hi && !whitePcs.includes(mod12(b))) {
      const x = 1 + (i + 1) * ww - bw / 2;
      svg += `<rect x="${x}" y="1" width="${bw}" height="${bh}" class="bkey${cls(b)}"/>`;
      if (cls(b)) svg += `<text x="${x + bw / 2}" y="${wh + 15}" class="notename" text-anchor="middle">${pcName(b, flat)}</text>`;
    }
  });
  return svg + '</svg>';
}

// ---------- Instruções ----------

function guitarInstructions(v, flat) {
  const lines = [];
  const n = v.frets.length;
  const cordaNum = (s) => n - s; // corda 6 = Mi grave
  if (v.barre) {
    lines.push(`Pestana: dedo 1 deitado na ${v.barre.fret}ª casa, da corda ${cordaNum(v.barre.from)} até a corda ${cordaNum(v.barre.to)}.`);
  }
  const fingerNotes = [];
  v.frets.forEach((f, s) => {
    if (f <= 0) return;
    if (v.barre && v.fingers[s] === 1 && f === v.barre.fret) return;
    fingerNotes.push({ s, f, d: v.fingers[s] });
  });
  fingerNotes.sort((a, b) => a.d - b.d);
  for (const { s, f, d } of fingerNotes) {
    const nm = pcName(GUITAR_TUNING[s] + f, flat);
    lines.push(`Dedo ${d}: corda ${cordaNum(s)} (${GUITAR_STRING_NAMES[s]}), ${f}ª casa → ${nm} (${ptName(nm)}).`);
  }
  const opens = v.frets.map((f, s) => (f === 0 ? s : -1)).filter((s) => s >= 0);
  if (opens.length) lines.push(`Cordas soltas: ${opens.map((s) => `${cordaNum(s)} (${GUITAR_STRING_NAMES[s]})`).join(', ')}.`);
  const muted = v.frets.map((f, s) => (f < 0 ? s : -1)).filter((s) => s >= 0);
  if (muted.length) lines.push(`Não toque: ${muted.map((s) => `corda ${cordaNum(s)}`).join(', ')}.`);
  const first = v.frets.findIndex((f) => f >= 0);
  lines.push(`Toque a partir da corda ${cordaNum(first)}, que dá o baixo do acorde.`);
  return lines;
}

function chordNotesLine(info, flat) {
  return info.intervals
    .map((i) => {
      const nm = pcName(info.rootPc + i, flat);
      return `${nm} (${ptName(nm)}, ${intervalName(i)})`;
    })
    .join(' · ');
}

function bassPosition(pc) {
  // menor casa possível nas cordas Mi ou Lá
  const c = [0, 1].map((s) => ({ s, f: mod12(pc - BASS_TUNING[s]) }));
  c.sort((a, b) => a.f - b.f);
  return c[0];
}

/**
 * Monta o HTML completo de um acorde para o instrumento escolhido.
 * instrument: 'violao' | 'guitarra' | 'baixo' | 'teclado'
 */
export function chordCard(name, instrument, variant = 0, opts = {}) {
  const info = chordInfo(name);
  if (!info) return { html: `<p class="muted">Não reconheci o acorde “${esc(name)}”.</p>`, variants: 0 };
  const flat = info.flat;
  const notes = `<p class="chord-notes"><strong>Notas:</strong> ${chordNotesLine(info, flat)}${info.bass ? ` · baixo em ${info.bass} (${ptName(info.bass)})` : ''}</p>`;

  if (instrument === 'violao' || instrument === 'guitarra') {
    const list = [...guitarVoicings(name, 4)];
    if (instrument === 'guitarra') {
      const pc = powerChord(name);
      if (pc && !info.bass) list.push(pc);
    }
    if (!list.length) return { html: notes + '<p class="muted">Não encontrei uma posição confortável para esse acorde.</p>', variants: 0 };
    const v = list[variant % list.length];
    const svg = fretboardSVG(v, GUITAR_TUNING, { label: name, flat });
    const instr = guitarInstructions(v, flat);
    if (v.power) instr.unshift('Power chord (só tônica e quinta), bom para guitarra com distorção.');
    return {
      html: `<div class="diagram-wrap">${svg}</div>${opts.compact ? '' : notes + `<ol class="steps">${instr.map((l) => `<li>${esc(l)}</li>`).join('')}</ol>`}`,
      svg,
      variants: list.length,
    };
  }

  if (instrument === 'baixo') {
    const { s, f } = bassPosition(info.bassPc);
    const frets = [-1, -1, -1, -1];
    const marks = {};
    const labels = {};
    frets[s] = f;
    labels[s] = 'T';
    // quinta e oitava (a partir da tônica do acorde quando não há baixo invertido)
    const ref = info.bass ? null : { s, f };
    if (ref && s + 1 < 4) {
      const fifthF = f + 2;
      frets[s + 1] = fifthF;
      marks[s + 1] = 'ghost';
      labels[s + 1] = '5';
      if (s + 2 < 4) {
        frets[s + 2] = f + 2;
        marks[s + 2] = 'ghost';
        labels[s + 2] = '8';
      }
    }
    const shown = frets.map((x) => (x < 0 ? -1 : x));
    const v = { frets: shown, fingers: [0, 0, 0, 0], barre: null };
    const svg = fretboardSVG(v, BASS_TUNING, { label: name, flat, marks, noteLabels: labels, gap: 26, hideMutes: true });
    const bn = pcName(info.bassPc, flat);
    const steps = [
      `Nota principal (T): ${bn} (${ptName(bn)}) na corda ${4 - s} (${BASS_STRING_NAMES[s]}), ${f === 0 ? 'corda solta' : `${f}ª casa`}.`,
    ];
    if (info.bass) {
      steps.push(`É um acorde com baixo invertido: o baixo toca ${bn}, não a tônica ${info.root}.`);
    } else if (s + 1 < 4) {
      const fifth = pcName(info.rootPc + 7, flat);
      steps.push(`Para variar: quinta (5) ${fifth} na corda ${3 - s}, ${f + 2}ª casa.`);
      if (s + 2 < 4) steps.push(`Oitava (8): ${bn} uma oitava acima, na corda ${2 - s}, ${f + 2}ª casa.`);
    }
    steps.push('Comece tocando só a nota principal no tempo forte de cada compasso.');
    return {
      html: `<div class="diagram-wrap">${svg}</div>${opts.compact ? '' : notes + `<ol class="steps">${steps.map((l) => `<li>${esc(l)}</li>`).join('')}</ol>`}`,
      svg,
      variants: 1,
    };
  }

  // teclado
  const left = [36 + info.bassPc];
  const startR = 48 + info.rootPc;
  const right = info.intervals.map((i) => {
    const isTension = i === 1 || i === 2; // nona vai uma oitava acima
    return startR + (isTension ? i + 12 : i);
  }).sort((a, b) => a - b);
  // inversões: variante desloca a nota mais grave uma oitava acima
  for (let k = 0; k < variant % right.length; k++) {
    const lowest = right.shift();
    right.push(lowest + 12);
  }
  const svg = keyboardSVG(left, right, flat);
  const dedos = right.length === 3 ? [1, 3, 5] : right.length === 4 ? [1, 2, 3, 5] : [1, 2, 3, 4, 5];
  const rn = right.map((m) => pcName(m, flat));
  const bn = pcName(info.bassPc, flat);
  const steps = [
    `Mão esquerda: ${bn} (${ptName(bn)}), a nota do baixo — dedo 5.`,
    `Mão direita: ${rn.map((x, i) => `${x} (dedo ${dedos[i] || 5})`).join(' + ')}.`,
    variant % right.length === 0 ? 'Posição fundamental (tônica embaixo na mão direita).' : `${variant % right.length}ª inversão: mesmas notas em outra ordem, para mover menos a mão.`,
  ];
  return {
    html: `<div class="diagram-wrap">${svg}</div>${opts.compact ? '' : notes + `<ol class="steps">${steps.map((l) => `<li>${esc(l)}</li>`).join('')}</ol>`}`,
    svg,
    variants: right.length,
  };
}
