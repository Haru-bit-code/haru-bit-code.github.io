// One worker shared by every demo on the page, so a model is downloaded and loaded once.
let worker;
let nextId = 0;
const waiting = new Map();

function call(message, onProgress) {
  if (!worker) {
    worker = new Worker(new URL('./model-worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }) => {
      const job = waiting.get(data.id);
      if (!job) return;
      if (data.progress) return job.onProgress?.(data.progress);
      waiting.delete(data.id);
      data.error ? job.reject(new Error(data.error)) : job.resolve(data.result);
    };
    worker.onerror = (e) => {
      for (const job of waiting.values()) job.reject(new Error(e.message || 'The model worker failed to start.'));
      waiting.clear();
      worker = null;
    };
  }
  const id = ++nextId;
  return new Promise((resolve, reject) => {
    waiting.set(id, { resolve, reject, onProgress });
    worker.postMessage({ id, ...message });
  });
}

export const embed = (text, dtype, onProgress) => call({ task: 'embed', text, dtype }, onProgress);
export const rerank = (query, texts, dtype, onProgress) => call({ task: 'rerank', query, texts, dtype }, onProgress);
