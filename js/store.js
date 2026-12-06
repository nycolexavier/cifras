// Dados: músicas publicadas (dados/musicas.json) + edições feitas neste aparelho.

const LS_EDITS = 'cifras.edicoes.v1';
const LS_SETTINGS = 'cifras.preferencias.v1';

function readLS(key, fallback) {
  try {
    const v = localStorage.getItem(key);
    return v ? JSON.parse(v) : fallback;
  } catch {
    return fallback;
  }
}

function writeLS(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export async function loadPublished() {
  try {
    const r = await fetch('dados/musicas.json', { cache: 'no-cache' });
    if (!r.ok) return [];
    const j = await r.json();
    return Array.isArray(j) ? j : j.musicas || [];
  } catch {
    return [];
  }
}

export const getEdits = () => readLS(LS_EDITS, {});
export const setEdits = (e) => writeLS(LS_EDITS, e);

export function mergeSongs(published, edits) {
  const map = new Map(published.map((s) => [s.id, { ...s, edited: false, local: false }]));
  for (const [id, e] of Object.entries(edits)) {
    if (e.deleted) { map.delete(id); continue; }
    const base = map.get(id);
    if (base) map.set(id, { ...base, ...e, edited: true });
    else map.set(id, { id, page: null, info: '', ...e, edited: true, local: true });
  }
  return [...map.values()].sort((a, b) => a.title.localeCompare(b.title, 'pt-BR', { sensitivity: 'base' }));
}

export function getSettings() {
  return { instrument: 'violao', fontSize: 15, transpose: {}, ...readLS(LS_SETTINGS, {}) };
}

export function saveSettings(s) {
  writeLS(LS_SETTINGS, s);
}
