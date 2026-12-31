// Browser version of the retrieval step in ai-job-agent (resume_engine/retrieve.py): top 3 résumé sections.
import { shell, loadJSON, vectors, similarities, esc } from './lib/common.js';
import { embed } from './lib/models.js';

const CSS = `
ol{list-style:none}
li{background:#101d2b;border:1px solid #364858;border-radius:12px;padding:12px 14px;margin-bottom:10px}
.head{display:flex;gap:8px;align-items:baseline;flex-wrap:wrap}
.head b{color:#ff9b66}
.head .muted{margin-left:auto}
pre{white-space:pre-wrap;overflow-wrap:anywhere;font:inherit;font-size:.86rem;color:#c0cdd8;max-height:190px;overflow:auto;margin-top:8px}
`;

export async function mount(element) {
  const { $ } = shell(element, CSS, `
    <div><h3>Job agent: which résumé sections match?</h3>
      <p class="muted">Paste a job description. The same embedding model as the project picks the 3 closest sections of the sample résumé in its repository (mine, with phone and email removed). Your text stays in your browser.</p></div>
    <label>Job description<textarea id="jd" rows="7" placeholder="Paste a job description"></textarea></label>
    <div class="row"><button type="button" class="primary" id="go" disabled>Find matching sections</button>
      <button type="button" id="sample" disabled>Use the project's sample job</button></div>
    <p class="muted">The first search downloads the model (90 MB).</p>
    <p class="muted" id="status" aria-live="polite"></p>
    <ol id="list"></ol>
    <p class="muted">This demo covers retrieval only. It does not score the job or write a cover letter; in the project those steps call a hosted language model.
      <a href="https://github.com/Haru-bit-code/ai-job-agent" target="_blank" rel="noopener">Source</a></p>`);

  let data;
  try { data = await loadJSON('data/job-agent.json'); }
  catch (error) { $('#status').textContent = error.message; return () => element.shadowRoot.replaceChildren(); }
  const matrix = vectors(data.embeddings);
  let run = 0;

  async function search() {
    const text = $('#jd').value;
    if (!text.trim()) { $('#status').textContent = 'Paste a job description first.'; return; }
    const mine = ++run;
    $('#go').disabled = true;
    $('#list').innerHTML = '';
    $('#status').textContent = 'Running the model in your browser…';
    try {
      const query = await embed(text, 'fp32', (p) => {
        if (mine === run) $('#status').textContent = p.loaded < p.total
          ? `Downloading the model: ${Math.round(p.loaded / 1e6)} of ${Math.round(p.total / 1e6)} MB`
          : 'Running the model in your browser…';
      });
      if (mine !== run) return;
      $('#list').innerHTML = similarities(matrix, query).slice(0, 3).map(([i, similarity], rank) => {
        const s = data.sections[i];
        return `<li><div class="head"><b>#${rank + 1}</b><h4>${esc(s.section)}</h4><span class="muted">cosine distance ${(1 - similarity).toFixed(4)} (lower is closer)</span></div>
          <pre tabindex="0">${esc(s.text)}</pre>
          ${s.tokens > 256 ? '<p class="muted">The model reads only the first 256 tokens of a section, so the end of this one did not affect its rank. The project behaves the same way.</p>' : ''}</li>`;
      }).join('');
      const long = text.split(/\s+/).filter(Boolean).length > 180;
      $('#status').textContent = 'Top 3 sections.' + (long ? ' Long description: the model reads only the first 256 tokens (roughly 180 to 200 words), as in the project.' : '');
    } catch (error) {
      if (mine === run) $('#status').textContent = `The model could not run here (${error.message}).`;
    } finally {
      if (mine === run) $('#go').disabled = false;
    }
  }

  $('#go').disabled = $('#sample').disabled = false;
  $('#go').addEventListener('click', search);
  $('#sample').addEventListener('click', () => { $('#jd').value = data.sample_jd; search(); });
  return () => { run++; element.shadowRoot.replaceChildren(); };
}
