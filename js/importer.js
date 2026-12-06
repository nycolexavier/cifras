// Converte o PDF do livro de cifras em uma lista de músicas.
// Funciona com o pdf.js (no navegador) e reconstrói as colunas para manter
// os acordes alinhados com a letra.

const norm = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/[^A-Z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();

export function slugify(s) {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'musica';
}

function median(arr) {
  if (!arr.length) return 0;
  const a = [...arr].sort((x, y) => x - y);
  return a[Math.floor(a.length / 2)];
}

function groupLines(items) {
  const its = items
    .filter((it) => it.str && it.str.trim() !== '')
    .map((it) => ({ s: it.str, x: it.transform[4], y: it.transform[5], w: it.width, h: it.height || Math.abs(it.transform[3]) }))
    .sort((a, b) => b.y - a.y || a.x - b.x);
  const lines = [];
  for (const it of its) {
    let line = null;
    for (let i = lines.length - 1; i >= Math.max(0, lines.length - 3); i--) {
      const l = lines[i];
      if (Math.abs(l.y - it.y) <= Math.max(2, 0.4 * Math.max(l.h, it.h))) { line = l; break; }
    }
    if (!line) { line = { y: it.y, h: it.h, items: [] }; lines.push(line); }
    line.items.push(it);
    if (it.h > line.h) { line.h = it.h; line.y = it.y; }
  }
  for (const l of lines) {
    l.items.sort((a, b) => a.x - b.x);
    let raw = '';
    let end = null;
    for (const it of l.items) {
      if (end !== null && it.x - end > 0.15 * l.h && !raw.endsWith(' ')) raw += ' ';
      raw += it.s;
      end = it.x + it.w;
    }
    l.raw = raw.replace(/\s+/g, ' ').trim();
  }
  return lines;
}

// Junta os pedaços de uma linha, posicionando cada um na sua coluna.
function layoutLine(line, originX, cw, colFor) {
  let out = '';
  let prevEnd = null;
  const cols = [];
  for (const it of line.items) {
    const col = Math.max(0, Math.round(colFor ? colFor(it.x) : (it.x - originX) / cw));
    if (prevEnd !== null && it.x - prevEnd < cw * 0.3) {
      cols.push({ it, col: out.length });
      out += it.s;
    } else {
      if (out.length < col) out = out.padEnd(col, ' ');
      else if (out.length && !out.endsWith(' ')) out += ' ';
      cols.push({ it, col: out.length });
      out += it.s;
    }
    prevEnd = it.x + it.w;
  }
  return { text: out.replace(/\s+$/, ''), cols };
}

const CHORDISH = /^[(\[]?[A-G][#b]?[^\s]*$/;
function looksLikeChordLine(raw) {
  const toks = raw.split(/\s+/).filter((t) => !/^[-–|]+$/.test(t));
  if (!toks.length) return false;
  const c = toks.filter((t) => CHORDISH.test(t) && !/[a-z]{3,}/.test(t.replace(/sus|add|dim|aug|maj/g, '')) && !/^[A-G][A-ZÁÉÍÓÚÃÕÂÊÔÇ]{1,}/.test(t)).length;
  return c / toks.length >= 0.6;
}

function analysePage(textContent) {
  const lines = groupLines(textContent.items);
  let pageNum = null;
  let headerIdx = -1;
  lines.forEach((l, i) => {
    const m = /P\s*á\s*g\s*i\s*n\s*a\s*\|?\s*(\d+)/i.exec(l.raw);
    if (m && headerIdx < 0) { pageNum = +m[1]; headerIdx = i; }
  });
  // altura do corpo = a mais comum, ponderada pelo número de caracteres
  const hCount = new Map();
  for (const l of lines) for (const it of l.items) {
    const h = Math.round(it.h);
    hCount.set(h, (hCount.get(h) || 0) + it.s.length);
  }
  const bodyH = [...hCount.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || 12;
  const footer = [];
  const body = [];
  lines.forEach((l, i) => {
    if (i === headerIdx) return;
    if (/^[_\s]{5,}$/.test(l.raw)) return;
    if (l.h < bodyH * 0.85 && l.h <= 10) footer.push(l);
    else body.push(l);
  });
  const widths = [];
  for (const l of body) for (const it of l.items) {
    const t = it.s.trim();
    if (t.length >= 6 && !/^\.+$/.test(t) && Math.abs(it.h - bodyH) < 1.5) widths.push(it.w / it.s.length);
  }
  const cw = median(widths) || bodyH * 0.6;
  const originX = body.length ? Math.min(...body.map((l) => l.items[0].x)) : 0;
  return { pageNum, body, footer, cw, originX, bodyH };
}

function pageLines(p) {
  // Primeiro posiciona as linhas de texto; depois as de acordes, usando a linha de baixo como régua.
  const res = p.body.map((l) => ({ l, chord: looksLikeChordLine(l.raw), text: '', cols: null }));
  for (const r of res) if (!r.chord) Object.assign(r, layoutLine(r.l, p.originX, p.cw));
  res.forEach((r, i) => {
    if (!r.chord) return;
    const below = res[i + 1];
    let colFor = null;
    if (below && !below.chord && below.cols && r.l.y - below.l.y < 2.2 * p.bodyH) {
      colFor = (x) => {
        for (const { it, col } of below.cols) {
          const len = it.s.length;
          if (x >= it.x - 1 && x < it.x + it.w + 1 && len) return col + (x - it.x) / (it.w / len);
        }
        return (x - p.originX) / p.cw;
      };
    }
    Object.assign(r, layoutLine(r.l, p.originX, p.cw, colFor));
  });
  // linhas em branco entre estrofes
  const out = [];
  res.forEach((r, i) => {
    if (i > 0) {
      const gap = res[i - 1].l.y - r.l.y;
      if (gap > 1.75 * Math.max(r.l.h, res[i - 1].l.h)) out.push('');
    }
    out.push(r.text);
  });
  return out;
}

function parseIndex(pages) {
  const map = new Map();
  for (const p of pages) {
    for (const l of p.body) {
      const m = /^(.+?)\s*\.{4,}[\s.]*(\d{1,4})$/.exec(l.raw);
      if (m) map.set(+m[2], m[1].replace(/\s+/g, ' ').trim());
    }
  }
  return map;
}

function overlap(a, b) {
  const A = norm(a).split(' ').filter(Boolean);
  const B = new Set(norm(b).split(' '));
  if (!A.length) return 0;
  return A.filter((w) => B.has(w)).length / A.length;
}

/**
 * pdf: documento do pdf.js (getDocument(...).promise)
 * Retorna [{ id, title, text, info, page }]
 */
export async function parseSongbook(pdf, onProgress = () => {}) {
  const pages = [];
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const tc = await page.getTextContent();
    pages.push(analysePage(tc));
    onProgress(i / pdf.numPages);
  }
  const index = parseIndex(pages);
  const songs = [];
  let current = null;

  const startSong = (title, p) => {
    current = { title, lines: [], info: [], page: p.pageNum };
    songs.push(current);
  };

  for (const p of pages) {
    const hasIndexLines = p.body.some((l) => /\.{6,}\s*\d+$/.test(l.raw));
    if (hasIndexLines) continue;
    let lines = pageLines(p);
    if (index.size && p.pageNum != null && index.has(p.pageNum)) {
      const title = index.get(p.pageNum);
      startSong(title, p);
      const firstIdx = lines.findIndex((x) => x.trim());
      if (firstIdx >= 0 && overlap(lines[firstIdx], title) >= 0.5) lines = lines.slice(firstIdx + 1);
    } else if (!index.size) {
      const firstIdx = lines.findIndex((x) => x.trim());
      if (firstIdx < 0) continue;
      startSong(lines[firstIdx].trim(), p);
      lines = lines.slice(firstIdx + 1);
    } else if (!current) {
      continue; // páginas de abertura
    } else {
      current.lines.push('');
    }
    // remove o recuo comum
    const indent = Math.min(...lines.filter((x) => x.trim()).map((x) => x.match(/^ */)[0].length), 99);
    current.lines.push(...lines.map((x) => x.slice(indent === 99 ? 0 : indent)));
    for (const f of p.footer) {
      const t = layoutLine(f, p.originX, p.cw * 0.75).text.replace(/\s+/g, ' ').trim();
      if (t && !/^[_\s]+$/.test(t) && !current.info.includes(t)) current.info.push(t);
    }
  }

  const used = new Set();
  return songs.map((s) => {
    let id = slugify(s.title);
    let k = 2;
    while (used.has(id)) id = `${slugify(s.title)}-${k++}`;
    used.add(id);
    const text = s.lines.join('\n').replace(/^\n+|\n+$/g, '').replace(/\n{3,}/g, '\n\n');
    return { id, title: s.title, text, info: s.info.join('\n'), page: s.page };
  });
}
