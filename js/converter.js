import { parseSongbook } from './importer.js';
import { loadPublished, getEdits, mergeSongs } from './store.js';

const $ = (s) => document.querySelector(s);
let parsed = [];

const pdfjsLib = window.pdfjsLib;
if (pdfjsLib) {
  pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
}

function clean(list) {
  return list.map(({ id, title, text, info, page }) => ({ id, title, text, info: info || '', page: page ?? null }));
}

function download(songs) {
  const data = { versao: 1, gerado: new Date().toISOString(), musicas: clean(songs) };
  const blob = new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'musicas.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

$('#pdf').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  if (!pdfjsLib) {
    $('#status').textContent = 'Não consegui carregar o leitor de PDF. Verifique a internet e recarregue a página.';
    return;
  }
  $('#result').hidden = true;
  $('#prog').hidden = false;
  $('#status').textContent = 'Lendo o PDF…';
  try {
    const pdf = await pdfjsLib.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
    parsed = await parseSongbook(pdf, (p) => { $('#prog').value = p; });
    $('#status').textContent = '';
    $('#prog').hidden = true;
    $('#summary').textContent = `${parsed.length} músicas encontradas.`;
    $('#titles').innerHTML = parsed.map((s) => `<li>${s.title.replace(/</g, '&lt;')}</li>`).join('');
    $('#result').hidden = false;
  } catch (err) {
    console.error(err);
    $('#prog').hidden = true;
    $('#status').textContent = 'Não consegui ler esse PDF: ' + err.message;
  }
});

$('#download').addEventListener('click', () => {
  download($('#with-edits').checked ? mergeSongs(parsed, getEdits()) : parsed);
});

$('#download-current').addEventListener('click', async () => {
  const published = await loadPublished();
  const edits = getEdits();
  if (!published.length && !Object.keys(edits).length) {
    $('#status2').textContent = 'Ainda não há músicas publicadas nem edições neste aparelho.';
    return;
  }
  const merged = mergeSongs(published, edits);
  download(merged);
  $('#status2').textContent = `Arquivo com ${merged.length} músicas (${Object.keys(edits).length} editadas neste aparelho).`;
});
