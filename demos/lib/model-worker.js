// ONNX builds of the two models the Python projects use, run with transformers.js in the visitor's browser.
import { AutoTokenizer, AutoModel, AutoModelForSequenceClassification }
  from 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.4.0';

const EMBED = 'Xenova/all-MiniLM-L6-v2';
const RERANK = 'Xenova/ms-marco-MiniLM-L-6-v2';
const cache = new Map();

function load(name, Model, dtype, id) {
  const key = name + dtype;
  if (!cache.has(key)) {
    const progress_callback = (p) => {
      if (p.status === 'progress' && p.file.endsWith('.onnx')) {
        self.postMessage({ id, progress: { model: name, loaded: p.loaded, total: p.total } });
      }
    };
    const both = Promise.all([AutoTokenizer.from_pretrained(name), Model.from_pretrained(name, { dtype, progress_callback })]);
    both.catch(() => cache.delete(key)); // allow a retry after a failed download
    cache.set(key, both);
  }
  return cache.get(key);
}

async function embed({ id, text, dtype }) {
  const [tokenizer, model] = await load(EMBED, AutoModel, dtype, id);
  // 256 tokens is the sentence-transformers limit for this model; mean pooling, then unit length.
  const { last_hidden_state: h } = await model(tokenizer(text, { truncation: true, max_length: 256 }));
  const [, n, d] = h.dims;
  const v = new Float32Array(d);
  for (let i = 0; i < n; i++) for (let j = 0; j < d; j++) v[j] += Number(h.data[i * d + j]);
  const length = Math.hypot(...v);
  return v.map((x) => x / length);
}

async function rerank({ id, query, texts, dtype }) {
  const [tokenizer, model] = await load(RERANK, AutoModelForSequenceClassification, dtype, id);
  const scores = [];
  for (let i = 0; i < texts.length; i += 4) { // small batches keep phone memory down
    const batch = texts.slice(i, i + 4);
    const inputs = tokenizer(batch.map(() => query), { text_pair: batch, padding: true, truncation: true });
    const { logits } = await model(inputs);
    scores.push(...Array.from(logits.data, Number));
  }
  return scores;
}

// Run one request at a time: the models are not re-entrant.
let queue = Promise.resolve();
self.onmessage = ({ data }) => {
  queue = queue.then(async () => {
    try {
      const result = await (data.task === 'embed' ? embed(data) : rerank(data));
      self.postMessage({ id: data.id, result });
    } catch (error) {
      self.postMessage({ id: data.id, error: String(error?.message || error) });
    }
  });
};
