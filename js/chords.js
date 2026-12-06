// Teoria básica: leitura de acordes, notas e transposição.

export const SHARPS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
export const FLATS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
const LETTER_PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const PT = { C: 'Dó', D: 'Ré', E: 'Mi', F: 'Fá', G: 'Sol', A: 'Lá', B: 'Si' };

export const mod12 = (n) => ((n % 12) + 12) % 12;

export function notePc(name) {
  const m = /^([A-G])([#b]?)$/.exec(name);
  if (!m) return null;
  let pc = LETTER_PC[m[1]];
  if (m[2] === '#') pc++;
  if (m[2] === 'b') pc--;
  return mod12(pc);
}

export function pcName(pc, flat = false) {
  return (flat ? FLATS : SHARPS)[mod12(pc)];
}

// "F#" -> "Fá sustenido"
export function ptName(name) {
  if (!name) return '';
  const acc = name[1] === '#' ? '♯' : name[1] === 'b' ? '♭' : '';
  return PT[name[0]] + acc;
}

// Qualidades aceitas (notação brasileira e internacional).
const QUALITY_TOKENS = /^(?:maj|min|dim|aug|sus|add|m|M|º|°|ø|\+|-|#|b|\d|\(|\)|,|\/(?=\d))*$/;

/**
 * Lê um acorde como "C#m7(9)/G#". Retorna null se não for acorde.
 */
export function parseChord(str) {
  if (!str) return null;
  const m = /^([A-G])([#b]?)(.*?)(?:\/([A-G][#b]?))?$/.exec(str);
  if (!m) return null;
  const quality = m[3];
  if (quality === 'M') return null; // "EM" em letra maiúscula é palavra, não acorde
  if (!QUALITY_TOKENS.test(quality)) return null;
  // parênteses equilibrados
  let depth = 0;
  for (const ch of quality) {
    if (ch === '(') depth++;
    if (ch === ')') depth--;
    if (depth < 0) return null;
  }
  if (depth !== 0) return null;
  if (/^[-,]|[,]$/.test(quality) && quality !== '-') return null;
  return { root: m[1] + m[2], quality, bass: m[4] || null };
}

export const isChord = (s) => parseChord(s) !== null;

/**
 * Intervalos (em semitons a partir da tônica) de uma qualidade de acorde.
 * Retorna { all: [...], essential: [...] }.
 */
export function chordIntervals(quality) {
  let s = quality.replace(/\s/g, '');
  s = s.replace(/[º°]/g, 'dim').replace(/ø/g, 'm7(b5)');

  let maj7 = false;
  if (/7M|maj7?|M7|7\+|Δ/.test(s)) {
    maj7 = true;
    s = s.replace(/7M|maj7?|M7|7\+|Δ/g, '');
  }
  let minor = false;
  let dim = false;
  let aug = false;
  if (/^dim/.test(s)) {
    dim = true;
    s = s.slice(3);
  } else if (/^(min|m|-)/.test(s)) {
    minor = true;
    s = s.replace(/^(min|m|-)/, '');
  }
  if (/aug|^\+(?!\d{2})|#5|\+5|5\+/.test(s)) {
    aug = true;
    s = s.replace(/aug|^\+(?!\d{2})|#5|\+5|5\+/g, '');
  }
  let sus = null;
  if (/sus2/.test(s)) {
    sus = 2;
    s = s.replace('sus2', '');
  } else if (/sus4?/.test(s)) {
    sus = 4;
    s = s.replace(/sus4?/, '');
  }
  let flat5 = false;
  if (/b5|-5|5-/.test(s)) {
    flat5 = true;
    s = s.replace(/b5|-5|5-/g, '');
  }
  s = s.replace(/add/g, '');

  const nums = [...s.matchAll(/([#b+-]?)(\d+)/g)].map((x) => ({ acc: x[1], n: +x[2] }));
  let seventh = null;
  let power = false;
  const tensions = [];
  for (const { acc, n } of nums) {
    switch (n) {
      case 7: seventh = 10; break;
      case 6: tensions.push(9); break;
      case 9:
        tensions.push(acc === 'b' || acc === '-' ? 1 : acc === '#' || acc === '+' ? 3 : 2);
        break;
      case 11:
        tensions.push(acc === '#' || acc === '+' ? 6 : 5);
        break;
      case 13:
        tensions.push(acc === 'b' || acc === '-' ? 8 : 9);
        if (!seventh && !maj7) seventh = 10;
        break;
      case 4: if (!sus) sus = 4; break;
      case 2: if (!sus) sus = 2; break;
      case 5: if (nums.length === 1 && !minor && !dim && !sus && s.replace(/[()]/g, '') === '5') power = true; break;
      default: break;
    }
  }

  if (power) return { all: [0, 7], essential: [0, 7] };

  const all = new Set([0]);
  const essential = new Set([0]);
  if (sus) {
    all.add(sus === 4 ? 5 : 2);
    essential.add(sus === 4 ? 5 : 2);
  } else {
    const third = minor || dim ? 3 : 4;
    all.add(third);
    essential.add(third);
  }
  const fifth = aug ? 8 : flat5 || dim ? 6 : 7;
  all.add(fifth);
  if (fifth !== 7) essential.add(fifth);

  if (dim && !seventh && !maj7 && !flat5) {
    all.add(9); // diminuto com sétima diminuta (uso comum no Brasil)
    essential.add(9);
  }
  if (maj7) {
    all.add(11);
    essential.add(11);
  } else if (seventh) {
    all.add(seventh);
    essential.add(seventh);
  }
  for (const t of tensions) {
    all.add(t);
    essential.add(t);
  }
  return { all: [...all].sort((a, b) => a - b), essential: [...essential] };
}

/** Informações completas de um acorde. */
export function chordInfo(str) {
  const p = parseChord(str);
  if (!p) return null;
  const rootPc = notePc(p.root);
  const bassPc = p.bass ? notePc(p.bass) : rootPc;
  const iv = chordIntervals(p.quality);
  const flat = p.root.includes('b') || (p.bass || '').includes('b');
  return {
    ...p,
    name: str,
    rootPc,
    bassPc,
    intervals: iv.all,
    essential: iv.essential,
    pcs: iv.all.map((i) => mod12(rootPc + i)),
    flat,
  };
}

export function transposeChord(str, semis, flat) {
  const p = parseChord(str);
  if (!p) return str;
  const root = pcName(notePc(p.root) + semis, flat);
  const bass = p.bass ? '/' + pcName(notePc(p.bass) + semis, flat) : '';
  return root + p.quality + bass;
}

// Tons que normalmente se escrevem com bemóis.
export function keyPrefersFlats(pc, minor) {
  const flatsMajor = [5, 10, 3, 8, 1];
  const flatsMinor = [2, 7, 0, 5, 10, 3];
  return (minor ? flatsMinor : flatsMajor).includes(mod12(pc));
}

/** Nome do intervalo em português (para as instruções). */
export function intervalName(i) {
  return {
    0: 'tônica', 1: '9ª menor', 2: '9ª', 3: '3ª menor', 4: '3ª maior', 5: '4ª',
    6: '5ª diminuta', 7: '5ª', 8: '5ª aumentada', 9: '6ª', 10: '7ª', 11: '7ª maior',
  }[i];
}
