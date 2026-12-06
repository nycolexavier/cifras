// Leitura do texto de uma cifra (acordes em cima da letra), transposição e HTML.
import { parseChord, transposeChord, notePc, keyPrefersFlats, pcName } from './chords.js';

const LABEL_RE = /^(INTRO|INTRODUÇÃO|INTER|INTERLÚDIO|SOLO|FINAL|FIM|PONTE|RIFF|BASE|PASSAGEM|INSTRUMENTAL|PRÉ|PRE|TAG|OUTRO)\b/i;
const NOISE_RE = /^(?:[-–—|/%.:,;*]+|\d+x|x\d+|\(?\d+x\)?|\(?x\d+\)?|\d+[.)]?)$/i;

/** Separa um pedaço de texto em partes, marcando quais são acordes. */
export function splitToken(tok) {
  const pieces = tok.split(/([–—|])/).filter((p) => p !== '');
  const out = [];
  for (const piece of pieces) {
    if (/^[–—|]$/.test(piece)) { out.push({ t: piece, chord: false }); continue; }
    const pre = /^[(\[{"'“]*/.exec(piece)[0];
    let core = piece.slice(pre.length);
    let post = '';
    let found = null;
    while (core.length) {
      // "Bb-" e "A4-": o hífen é separador, não acorde menor
      if (core.length > 1 && core.endsWith('-') && parseChord(core.slice(0, -1))) {
        found = core.slice(0, -1);
        post = '-' + post;
        break;
      }
      if (parseChord(core)) { found = core; break; }
      const last = core[core.length - 1];
      if (!/[)\]}"'”.,;:]/.test(last)) break;
      post = last + post;
      core = core.slice(0, -1);
    }
    if (found) {
      if (pre) out.push({ t: pre, chord: false });
      out.push({ t: found, chord: true });
      if (post) out.push({ t: post, chord: false });
    } else {
      out.push({ t: piece, chord: false });
    }
  }
  return out;
}

/** Classifica uma linha: 'chords' (linha de acordes), 'label' (INTRO: E A…), 'text' ou 'blank'. */
export function classifyLine(line) {
  if (!line.trim()) return { type: 'blank' };
  const tokens = [];
  for (const m of line.matchAll(/\S+/g)) tokens.push({ text: m[0], col: m.index, parts: splitToken(m[0]) });
  let chords = 0;
  let words = 0;
  let depth = 0;
  let start = 0;
  const isLabel = LABEL_RE.test(tokens[0].text);
  if (isLabel) start = 1;
  for (let i = start; i < tokens.length; i++) {
    const tk = tokens[i];
    const hasChord = tk.parts.some((p) => p.chord);
    const opens = (tk.text.match(/\(/g) || []).length;
    const closes = (tk.text.match(/\)/g) || []).length;
    if (hasChord) chords++;
    else if (!NOISE_RE.test(tk.text) && depth === 0 && opens === 0) words++;
    depth = Math.max(0, depth + opens - closes);
  }
  if (chords > 0 && chords >= words * 2) return { type: isLabel ? 'label' : 'chords', tokens };

  // Linha mista: um trecho só de acordes separado da letra por um espaço grande
  // (acontece em páginas com duas colunas ou anotações ao lado dos acordes).
  const segments = [];
  let seg = [];
  tokens.forEach((tk, i) => {
    const prev = tokens[i - 1];
    if (prev && tk.col - (prev.col + prev.text.length) >= 4) { segments.push(seg); seg = []; }
    seg.push(tk);
  });
  segments.push(seg);
  if (segments.length > 1) {
    let any = false;
    for (const sg of segments) {
      const c = sg.filter((tk) => tk.parts.some((p) => p.chord)).length;
      const w = sg.filter((tk) => !tk.parts.some((p) => p.chord) && !NOISE_RE.test(tk.text) && !/^[(→]/.test(tk.text)).length;
      const isChordSeg = c >= 1 && w === 0 && !(c === 1 && sg.length === 1 && /^[AE]$/.test(sg[0].text));
      if (isChordSeg) any = true;
      else for (const tk of sg) tk.parts = [{ t: tk.text, chord: false }];
    }
    if (any) return { type: 'mixed', tokens };
  }
  for (const tk of tokens) tk.parts = [{ t: tk.text, chord: false }];
  return { type: 'text', tokens };
}

/** Lista de acordes do texto, na ordem em que aparecem. */
export function chordsInText(text) {
  const list = [];
  for (const line of text.split('\n')) {
    const c = classifyLine(line);
    if (c.type !== 'chords' && c.type !== 'label' && c.type !== 'mixed') continue;
    for (const tk of c.tokens) for (const p of tk.parts) if (p.chord) list.push(p.t);
  }
  return list;
}

/** Tom provável: o primeiro acorde da música (fora da introdução quando possível). */
export function detectKey(text) {
  const all = chordsInText(text);
  if (!all.length) return null;
  const p = parseChord(all[0]);
  return { root: p.root, minor: /^m(?!aj)/.test(p.quality), name: p.root + (/^m(?!aj)/.test(p.quality) ? 'm' : '') };
}

export function keyAfter(key, semis) {
  if (!key) return null;
  const pc = notePc(key.root) + semis;
  const flat = keyPrefersFlats(pc, key.minor) || (semis === 0 && key.root.includes('b'));
  const root = pcName(pc, flat);
  return { root, minor: key.minor, name: root + (key.minor ? 'm' : ''), flat };
}

const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/** Reescreve uma linha de acordes transposta, mantendo o alinhamento com a letra. */
function rebuild(tokens, semis, flat) {
  let out = '';
  const spans = [];
  for (const tk of tokens) {
    if (out.length < tk.col) out = out.padEnd(tk.col, ' ');
    else if (out.length && !out.endsWith(' ')) out += ' ';
    for (const p of tk.parts) {
      const t = p.chord ? transposeChord(p.t, semis, flat) : p.t;
      if (p.chord) spans.push({ start: out.length, end: out.length + t.length, chord: t });
      out += t;
    }
  }
  return { text: out, spans };
}

/**
 * Converte o texto em HTML. Acordes viram botões (data-chord) já transpostos.
 */
export function renderSong(text, semis, flat) {
  const html = [];
  for (const line of text.replace(/\r/g, '').split('\n')) {
    const c = classifyLine(line);
    if (c.type === 'blank') { html.push('<div class="ln blank"> </div>'); continue; }
    if (c.type === 'text') {
      const isHead = /^\s*(REFRÃO|CORO|VERSO|PONTE|PRÉ-REFRÃO|FINAL|FIM)\b/i.test(line) && line.trim().length < 60;
      html.push(`<div class="ln lyric${isHead ? ' section' : ''}">${esc(line)}</div>`);
      continue;
    }
    const { text: t, spans } = rebuild(c.tokens, semis, flat);
    let h = '';
    let pos = 0;
    for (const s of spans) {
      h += esc(t.slice(pos, s.start));
      h += `<button type="button" class="ch" data-chord="${esc(s.chord)}">${esc(s.chord)}</button>`;
      pos = s.end;
    }
    h += esc(t.slice(pos));
    html.push(`<div class="ln ${c.type === 'chords' ? 'chords' : c.type}">${h}</div>`);
  }
  return html.join('');
}

/** Texto transposto (para copiar/salvar). */
export function transposeText(text, semis, flat) {
  return text.split('\n').map((line) => {
    const c = classifyLine(line);
    if (c.type !== 'chords' && c.type !== 'label' && c.type !== 'mixed') return line;
    return rebuild(c.tokens, semis, flat).text;
  }).join('\n');
}
