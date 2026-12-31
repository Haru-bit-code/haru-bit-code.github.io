// Retrieval-only browser version of rag-document-chatbot: BM25, vector search, rank fusion, reranking.
import { shell, loadJSON, vectors, similarities, esc } from './lib/common.js';
import { bm25Index, fuse, readable, CANDIDATES, TOP_K } from './lib/retrieval.js';
import { embed, rerank } from './lib/models.js';

const SHOW = 8;
const STAGES = [
  ['bm25', 'BM25', 'Keyword match. Scores passages by the words they share with your question.'],
  ['dense', 'Vector', 'Meaning match. Cosine similarity between all-MiniLM-L6-v2 embeddings.'],
  ['hybrid', 'Fused', 'Reciprocal Rank Fusion of the BM25 and vector rankings.'],
  ['rerank', 'Reranked', 'A cross-encoder reads the question with each of the 20 fused passages and reorders them.'],
];

const CSS = `
.tabs{display:grid;grid-template-columns:repeat(4,1fr);gap:6px}
.tabs button{padding:8px 2px;font-size:.84rem}
ol{list-style:none;position:relative}
li{background:#101d2b;border:1px solid #364858;border-radius:12px;padding:10px 12px;margin-bottom:8px}
li.top{border-color:#ff9b66}
.head{display:flex;gap:8px;align-items:baseline;flex-wrap:wrap;font-size:.84rem}
.rank{font-weight:700;color:#ff9b66;min-width:2.2em}
.move{margin-left:auto;color:#aebdca}
.move.up{color:#3ddc84}.move.down{color:#ff8b8a}
summary{cursor:pointer;margin-top:4px}
summary span{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;font-size:.88rem;color:#c0cdd8;overflow-wrap:anywhere}
details[open] summary span{display:block;-webkit-line-clamp:none}
summary{list-style:none}summary::-webkit-details-marker{display:none}
.ask{display:flex;gap:8px}.ask input{flex:1;min-width:0}
`;

export async function mount(element) {
  const { $, $$ } = shell(element, CSS, `
    <div><h3>DocChat: watch the ranking change</h3>
      <p class="muted">Search an 8-page physics paper. Retrieval only: you see the passages found, and no answer is written.</p></div>
    <label>Sample questions (from the project's evaluation set, results precomputed)<select id="sample"><option value="">Loading…</option></select></label>
    <form class="ask"><input type="text" id="q" aria-label="Your own question" placeholder="Or type your own question" maxlength="500"><button class="primary">Search</button></form>
    <div class="row" id="models" hidden>
      <span class="muted">BM25 is shown below. For vector search and reranking of your own question, load the two models:</span>
      <button type="button" data-dtype="fp32">Full precision (181 MB), matches Python</button>
      <button type="button" data-dtype="fp16">Half precision (91 MB), near match</button>
    </div>
    <p class="muted" id="status" aria-live="polite"></p>
    <div class="tabs" role="group" aria-label="Retrieval stage">${STAGES.map(([k, n]) => `<button type="button" data-stage="${k}" aria-pressed="false">${n}</button>`).join('')}</div>
    <div class="row"><button type="button" id="play">▶ Replay the four stages</button></div>
    <p class="muted" id="about"></p>
    <ol id="list"></ol>
    <p class="muted">Orange border: the top ${TOP_K}, which the full app sends to its language model. Scores are on different scales at each stage.</p>
    <p class="muted">Paper: Fairbairn, Olea-Romacho, Urrutia and Vaskonen, <a href="https://arxiv.org/abs/2604.24835v1" target="_blank" rel="noopener">JWST Constraints on Primordial Magnetic Fields</a>,
      <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>; text extracted and split into passages.
      <a href="https://github.com/Haru-bit-code/rag-document-chatbot" target="_blank" rel="noopener">Source and evaluation</a>.</p>`);

  let data;
  try { data = await loadJSON('data/docchat.json'); }
  catch (error) { $('#status').textContent = error.message; return () => element.shadowRoot.replaceChildren(); }
  const matrix = vectors(data.embeddings);
  const bm25 = bm25Index(data.chunks.map((c) => c.raw));
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let result = null;   // {bm25, dense?, hybrid?, rerank?}
  let stage = 'bm25';
  let dtype = null;    // chosen by the visitor before any model download
  let timer = 0;
  let run = 0;

  const stop = () => { clearTimeout(timer); };

  function show(next) {
    if (!result?.[next]) return;
    stage = next;
    const before = new Map($$('li').map((li) => [li.dataset.id, li.getBoundingClientRect().top]));
    const open = new Set($$('li').filter((li) => li.querySelector('details').open).map((li) => li.dataset.id));
    const previous = STAGES.slice(0, STAGES.findIndex(([k]) => k === next)).map(([k]) => k).reverse().find((k) => result[k]);
    $('#list').innerHTML = result[next].slice(0, SHOW).map(([id, score], i) => {
      const chunk = data.chunks[id];
      const was = previous ? result[previous].findIndex(([x]) => x === id) : -1;
      const diff = was - i;
      const move = !previous ? '' : was < 0 ? `new here` : diff > 0 ? `▲ ${diff}` : diff < 0 ? `▼ ${-diff}` : '–';
      return `<li data-id="${id}" class="${i < TOP_K ? 'top' : ''}">
        <div class="head"><span class="rank">#${i + 1}</span><span class="tag">page ${chunk.page}</span><span class="muted">score ${score.toFixed(next === 'hybrid' ? 4 : 3)}</span>
        <span class="move ${diff > 0 && was >= 0 ? 'up' : diff < 0 && was >= 0 ? 'down' : ''}">${move}</span></div>
        <details ${open.has(String(id)) ? 'open' : ''}><summary><span>${esc(readable(chunk.raw))}</span></summary></details></li>`;
    }).join('') || '<li>No passage shares a word with this question.</li>';
    if (!still) for (const li of $$('li[data-id]')) {
      const old = before.get(li.dataset.id);
      const from = old === undefined ? { opacity: 0, transform: 'translateX(24px)' }
        : { transform: `translateY(${old - li.getBoundingClientRect().top}px)` };
      li.animate([from, { opacity: 1, transform: 'none' }], { duration: 600, easing: 'cubic-bezier(.2,.7,.2,1)' });
    }
    $('#about').textContent = STAGES.find(([k]) => k === next)[2];
    $$('[data-stage]').forEach((b) => {
      b.setAttribute('aria-pressed', b.dataset.stage === next);
      b.disabled = !result[b.dataset.stage];
    });
  }

  function play() {
    stop();
    const available = STAGES.map(([k]) => k).filter((k) => result[k]);
    let i = 0;
    const step = () => { show(available[i++]); if (i < available.length) timer = setTimeout(step, 1500); };
    step();
  }

  async function search(question) {
    const mine = ++run;
    stop();
    result = { bm25: bm25(question) };
    $('#models').hidden = !!dtype;
    $('#status').textContent = '';
    show('bm25');
    if (!dtype) return;
    const onProgress = (p) => {
      if (mine === run) $('#status').textContent = p.loaded < p.total
        ? `Downloading ${p.model.split('/')[1]}: ${Math.round(p.loaded / 1e6)} of ${Math.round(p.total / 1e6)} MB`
        : 'Running the models in your browser…';
    };
    const bm = result.bm25;
    try {
      $('#status').textContent = 'Running the models in your browser…';
      const query = await embed(question, dtype, onProgress);
      if (mine !== run) return;
      const dense = similarities(matrix, query).slice(0, CANDIDATES);
      const hybrid = fuse([dense, bm]).slice(0, CANDIDATES);
      $('#status').textContent = 'Reranking 20 passages…';
      const scores = await rerank(question, hybrid.map(([id]) => data.chunks[id].raw), dtype, onProgress);
      if (mine !== run) return;
      const reranked = hybrid.map(([id], i) => [id, scores[i]]).sort((a, b) => b[1] - a[1]);
      result = { bm25: bm, dense, hybrid, rerank: reranked };
      $('#status').textContent = `Computed in your browser (${dtype === 'fp32' ? 'full' : 'half'} precision models).`;
      play();
    } catch (error) {
      if (mine !== run) return;
      dtype = null;
      $('#models').hidden = false;
      $('#status').textContent = `The models could not run here (${error.message}). BM25 and the sample questions still work.`;
    }
  }

  function sample(id) {
    const s = data.samples.find((x) => x.id === id);
    if (!s) return;
    run++; stop();
    result = s;
    $('#q').value = '';
    $('#models').hidden = true;
    $('#status').textContent = 'Precomputed with the project\'s Python code.';
    play();
  }

  $('#sample').innerHTML = data.samples.map((s) => `<option value="${s.id}">${esc(s.question)}</option>`).join('') +
    '<option value="" hidden>Your own question</option>';
  $('#sample').addEventListener('change', (e) => sample(e.target.value));
  $('form').addEventListener('submit', (e) => {
    e.preventDefault();
    const question = $('#q').value.trim();
    if (question) { $('#sample').value = ''; search(question); }
  });
  $$('[data-dtype]').forEach((b) => b.addEventListener('click', () => {
    dtype = b.dataset.dtype;
    const question = $('#q').value.trim();
    if (question) search(question);
  }));
  $$('[data-stage]').forEach((b) => b.addEventListener('click', () => { stop(); show(b.dataset.stage); }));
  $('#play').addEventListener('click', () => result && play());
  // Start on a question where the stages visibly disagree, once the demo is on screen.
  const first = data.samples.find((s) => s.bm25[0]?.[0] !== s.rerank[0][0] && s.dense[0][0] !== s.rerank[0][0]) || data.samples[0];
  $('#sample').value = first.id;
  sample(first.id);
  stop();
  show('bm25');
  const seen = new IntersectionObserver(([entry]) => {
    if (entry.isIntersecting) { seen.disconnect(); if (result === first) play(); }
  }, { threshold: 0.2 });
  seen.observe(element);
  return () => { run++; stop(); seen.disconnect(); element.shadowRoot.replaceChildren(); };
}
