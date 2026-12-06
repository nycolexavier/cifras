import { loadPublished, getEdits, setEdits, mergeSongs, getSettings, saveSettings } from './store.js';
import { renderSong, detectKey, keyAfter, chordsInText, transposeText } from './song.js';
import { chordCard } from './diagrams.js';
import { transposeChord } from './chords.js';
import { slugify } from './importer.js';

const $ = (sel, el = document) => el.querySelector(sel);
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const norm = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

const INSTRUMENTS = [
  ['violao', 'Violão'],
  ['guitarra', 'Guitarra'],
  ['baixo', 'Baixo'],
  ['teclado', 'Teclado'],
];

let published = [];
let songs = [];
let settings = getSettings();
const app = $('#app');

function refreshSongs() {
  songs = mergeSongs(published, getEdits());
}

function setTitle(t) {
  document.title = t ? `${t} · Cifras` : 'Cifras';
}

// ---------- Lista ----------

function viewList() {
  setTitle('');
  const q = sessionStorage.getItem('cifras.busca') || '';
  if (!songs.length) {
    app.innerHTML = `
      <section class="empty">
        <h2>Nenhuma música publicada ainda</h2>
        <p>Quem administra o site precisa gerar o arquivo de músicas na <a href="converter.html">página de conversão</a>
        e enviá-lo para a pasta <code>dados/</code> do repositório.</p>
        <p><a class="btn" href="#/nova">Escrever uma cifra neste aparelho</a></p>
      </section>`;
    return;
  }
  app.innerHTML = `
    <div class="searchbar">
      <input id="q" type="search" placeholder="Buscar por título ou trecho…" value="${esc(q)}" autocomplete="off" aria-label="Buscar música">
    </div>
    <p class="count" id="count"></p>
    <ul class="songlist" id="list"></ul>
    <p class="list-actions"><a class="btn ghost" href="#/nova">+ Nova música</a></p>`;
  const input = $('#q');
  const draw = () => {
    const term = norm(input.value.trim());
    sessionStorage.setItem('cifras.busca', input.value);
    const found = songs.filter((s) => !term || norm(s.title).includes(term) || norm(s.text).includes(term));
    $('#count').textContent = `${found.length} ${found.length === 1 ? 'música' : 'músicas'}`;
    let letter = '';
    $('#list').innerHTML = found.map((s) => {
      const l = norm(s.title)[0]?.toUpperCase() || '#';
      const head = !term && l !== letter ? `<li class="letter">${(letter = l)}</li>` : '';
      const key = detectKey(s.text);
      const tr = settings.transpose[s.id] || 0;
      const k = key ? keyAfter(key, tr).name : '';
      return `${head}<li><a href="#/m/${encodeURIComponent(s.id)}"><span class="t">${esc(s.title)}</span>${s.edited ? '<span class="tag">editada</span>' : ''}<span class="key">${esc(k)}</span></a></li>`;
    }).join('');
  };
  input.addEventListener('input', draw);
  draw();
}

// ---------- Música ----------

function chordModal(name, flat) {
  const dlg = $('#chord-dialog');
  let variant = 0;
  const draw = () => {
    const card = chordCard(name, settings.instrument, variant);
    $('.dlg-body', dlg).innerHTML = `
      <div class="dlg-head">
        <h3>${esc(name)}</h3>
        <div class="seg small">${INSTRUMENTS.map(([k, l]) => `<button type="button" data-inst="${k}" class="${settings.instrument === k ? 'on' : ''}">${l}</button>`).join('')}</div>
      </div>
      ${card.html}
      ${card.variants > 1 ? `<button type="button" class="btn ghost" id="next-variant">${settings.instrument === 'teclado' ? 'Outra inversão' : 'Outra posição'} (${(variant % card.variants) + 1}/${card.variants})</button>` : ''}`;
    $('#next-variant', dlg)?.addEventListener('click', () => { variant++; draw(); });
    dlg.querySelectorAll('[data-inst]').forEach((b) => b.addEventListener('click', () => {
      settings.instrument = b.dataset.inst;
      saveSettings(settings);
      variant = 0;
      draw();
      document.dispatchEvent(new Event('instrument-changed'));
    }));
  };
  draw();
  if (!dlg.open) dlg.showModal();
}

function viewSong(id) {
  const idx = songs.findIndex((s) => s.id === id);
  const song = songs[idx];
  if (!song) {
    app.innerHTML = `<section class="empty"><h2>Música não encontrada</h2><p><a href="#/">Voltar para a lista</a></p></section>`;
    return;
  }
  setTitle(song.title);
  const key = detectKey(song.text);
  const prev = songs[idx - 1];
  const next = songs[idx + 1];

  app.innerHTML = `
    <article class="song">
      <header class="song-head">
        <a href="#/" class="back" aria-label="Voltar">←</a>
        <h2>${esc(song.title)}</h2>
      </header>
      <div class="toolbar">
        <div class="tool">
          <span class="lbl">Tom</span>
          <button type="button" class="icon" id="down" aria-label="Meio tom abaixo">−</button>
          <strong id="keyname" class="keyname"></strong>
          <button type="button" class="icon" id="up" aria-label="Meio tom acima">+</button>
          <button type="button" class="link" id="reset" hidden>original</button>
        </div>
        <div class="tool">
          <label class="lbl" for="inst">Instrumento</label>
          <select id="inst">${INSTRUMENTS.map(([k, l]) => `<option value="${k}"${settings.instrument === k ? ' selected' : ''}>${l}</option>`).join('')}</select>
        </div>
        <div class="tool">
          <span class="lbl">Letra</span>
          <button type="button" class="icon" id="fminus" aria-label="Diminuir letra">A−</button>
          <button type="button" class="icon" id="fplus" aria-label="Aumentar letra">A+</button>
        </div>
        <div class="tool right">
          <a class="btn ghost" href="#/m/${encodeURIComponent(song.id)}/editar">Editar</a>
        </div>
      </div>
      <details class="chords-panel" open>
        <summary>Acordes desta música <small>(toque em um acorde para ver como tocar)</small></summary>
        <div id="strip" class="strip"></div>
      </details>
      <div id="body" class="song-body"></div>
      ${song.info ? `<details class="info"><summary>Sobre a música</summary><pre>${esc(song.info)}</pre></details>` : ''}
      <nav class="prevnext">
        ${prev ? `<a href="#/m/${encodeURIComponent(prev.id)}">← ${esc(prev.title)}</a>` : '<span></span>'}
        ${next ? `<a href="#/m/${encodeURIComponent(next.id)}">${esc(next.title)} →</a>` : '<span></span>'}
      </nav>
    </article>`;

  const body = $('#body');
  const draw = () => {
    const semis = settings.transpose[song.id] || 0;
    const k = keyAfter(key, semis);
    const flat = k ? k.flat : false;
    $('#keyname').textContent = k ? k.name : semis ? (semis > 0 ? '+' : '') + semis : '—';
    $('#keyname').title = key ? `Tom original: ${key.name}` : '';
    $('#reset').hidden = !semis;
    body.style.fontSize = settings.fontSize + 'px';
    body.innerHTML = renderSong(song.text, semis, flat);
    const unique = [...new Set(chordsInText(song.text).map((c) => transposeChord(c, semis, flat)))];
    $('#strip').innerHTML = unique.map((c) => {
      const card = chordCard(c, settings.instrument, 0, { compact: true });
      return `<button type="button" class="mini" data-chord="${esc(c)}"><span>${esc(c)}</span>${card.svg || '<em>?</em>'}</button>`;
    }).join('');
  };
  draw();

  const setSemis = (v) => {
    v = ((v % 12) + 12) % 12;
    if (v > 6) v -= 12;
    if (v) settings.transpose[song.id] = v;
    else delete settings.transpose[song.id];
    saveSettings(settings);
    draw();
  };
  $('#up').onclick = () => setSemis((settings.transpose[song.id] || 0) + 1);
  $('#down').onclick = () => setSemis((settings.transpose[song.id] || 0) - 1);
  $('#reset').onclick = () => setSemis(0);
  $('#inst').onchange = (e) => { settings.instrument = e.target.value; saveSettings(settings); draw(); };
  $('#fplus').onclick = () => { settings.fontSize = Math.min(28, settings.fontSize + 1); saveSettings(settings); draw(); };
  $('#fminus').onclick = () => { settings.fontSize = Math.max(10, settings.fontSize - 1); saveSettings(settings); draw(); };
  app.onclick = (e) => {
    const b = e.target.closest('[data-chord]');
    if (b) chordModal(b.dataset.chord);
  };
  const onInst = () => { $('#inst') && ($('#inst').value = settings.instrument); draw(); };
  document.addEventListener('instrument-changed', onInst);
  cleanup = () => document.removeEventListener('instrument-changed', onInst);
  window.scrollTo(0, 0);
}

// ---------- Edição ----------

function viewEdit(id) {
  const song = id ? songs.find((s) => s.id === id) : { id: '', title: '', text: '', info: '' };
  if (!song) { location.hash = '#/'; return; }
  const original = id ? published.find((s) => s.id === id) : null;
  const semis = id ? settings.transpose[id] || 0 : 0;
  setTitle(id ? `Editar: ${song.title}` : 'Nova música');
  app.innerHTML = `
    <section class="edit">
      <header class="song-head">
        <a href="${id ? `#/m/${encodeURIComponent(id)}` : '#/'}" class="back" aria-label="Voltar">←</a>
        <h2>${id ? 'Editar cifra' : 'Nova música'}</h2>
      </header>
      <label>Título <input id="e-title" value="${esc(song.title)}" required></label>
      <label>Cifra <small>Escreva os acordes na linha de cima da letra, alinhados com a sílaba.</small>
        <textarea id="e-text" spellcheck="false" rows="24">${esc(song.text)}</textarea>
      </label>
      ${semis ? `<p class="note">Esta música está sendo vista ${semis > 0 ? '+' : ''}${semis} semitom(ns) fora do tom original.
        <button type="button" class="link" id="bake">Gravar a cifra no tom atual</button></p>` : ''}
      <label>Sobre a música <small>(autor, gravação, observações)</small>
        <textarea id="e-info" rows="4">${esc(song.info || '')}</textarea>
      </label>
      <div class="edit-actions">
        <button type="button" class="btn" id="save">Salvar</button>
        <a class="btn ghost" href="${id ? `#/m/${encodeURIComponent(id)}` : '#/'}">Cancelar</a>
        ${id && song.edited && original ? '<button type="button" class="btn ghost danger" id="restore">Voltar à versão do livro</button>' : ''}
        ${id && song.local ? '<button type="button" class="btn ghost danger" id="del">Apagar</button>' : ''}
      </div>
      <p class="note">As edições ficam salvas neste aparelho. Para que todos vejam, quem administra o site baixa o arquivo atualizado na <a href="converter.html">página de administração</a> e publica no repositório.</p>
    </section>`;

  $('#bake')?.addEventListener('click', () => {
    const k = keyAfter(detectKey($('#e-text').value), semis);
    $('#e-text').value = transposeText($('#e-text').value, semis, k ? k.flat : false);
    delete settings.transpose[id];
    saveSettings(settings);
    $('#bake').parentElement.remove();
  });
  $('#save').onclick = () => {
    const title = $('#e-title').value.trim();
    if (!title) { $('#e-title').focus(); return; }
    const edits = getEdits();
    let newId = id;
    if (!id) {
      newId = slugify(title);
      let k = 2;
      while (songs.some((s) => s.id === newId)) newId = `${slugify(title)}-${k++}`;
    }
    edits[newId] = { ...(edits[newId] || {}), title, text: $('#e-text').value.replace(/\r/g, ''), info: $('#e-info').value };
    if (!setEdits(edits)) { alert('Não foi possível salvar neste aparelho (armazenamento cheio ou bloqueado).'); return; }
    refreshSongs();
    location.hash = `#/m/${encodeURIComponent(newId)}`;
  };
  $('#restore')?.addEventListener('click', () => {
    if (!confirm('Descartar as edições deste aparelho e voltar à versão publicada?')) return;
    const edits = getEdits();
    delete edits[id];
    setEdits(edits);
    refreshSongs();
    location.hash = `#/m/${encodeURIComponent(id)}`;
  });
  $('#del')?.addEventListener('click', () => {
    if (!confirm('Apagar esta música deste aparelho?')) return;
    const edits = getEdits();
    delete edits[id];
    setEdits(edits);
    refreshSongs();
    location.hash = '#/';
  });
}

// ---------- Rotas ----------

let cleanup = () => {};
function route() {
  cleanup();
  cleanup = () => {};
  app.onclick = null;
  const h = decodeURIComponent(location.hash.replace(/^#/, ''));
  let m;
  if ((m = /^\/m\/(.+)\/editar$/.exec(h))) viewEdit(m[1]);
  else if ((m = /^\/m\/(.+)$/.exec(h))) viewSong(m[1]);
  else if (h === '/nova') viewEdit(null);
  else viewList();
}

(async function init() {
  app.innerHTML = '<p class="loading">Carregando músicas…</p>';
  published = await loadPublished();
  refreshSongs();
  window.addEventListener('hashchange', route);
  route();
  $('#chord-dialog .close').addEventListener('click', () => $('#chord-dialog').close());
  $('#chord-dialog').addEventListener('click', (e) => { if (e.target.id === 'chord-dialog') e.target.close(); });
})();
