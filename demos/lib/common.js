// Shared shell for the demos: a shadow root, so demo styles and page styles never leak into each other.
const BASE = `
:host{display:block;color-scheme:dark}
*{box-sizing:border-box;margin:0;padding:0}
.demo{background:#0b1420;color:#f3f6f8;border:1px solid #364858;border-radius:16px;padding:clamp(14px,4vw,28px);
  font:15px/1.55 'DM Sans',system-ui,sans-serif;overflow:hidden;container-type:inline-size}
h3{font-size:1.25rem;font-weight:600;line-height:1.25}
h4{font-size:.95rem;font-weight:600;margin-bottom:6px}
a{color:#a7d0ee}
.muted{color:#aebdca;font-size:.86rem}
.tag{display:inline-block;border:1px solid #5b6f82;border-radius:99px;padding:2px 10px;font-size:.76rem;color:#c5d7e7}
.stack>*+*{margin-top:14px}
button,select,textarea,input{font:inherit;color:inherit}
button,select{min-height:44px;background:#101d2b;border:1px solid #526679;border-radius:10px;padding:8px 14px}
button{cursor:pointer}
button.primary,button[aria-pressed=true]{background:#ff9b66;border-color:#ff9b66;color:#28190e;font-weight:600}
button:disabled{opacity:.55;cursor:default}
select,textarea,input[type=text]{width:100%;max-width:100%;font-size:16px}
textarea,input[type=text]{background:#101d2b;border:1px solid #526679;border-radius:10px;padding:10px 12px;min-height:44px}
textarea{resize:vertical}
input[type=range]{width:100%;height:44px;accent-color:#ff9b66;touch-action:pan-y}
label{display:block;font-size:.86rem;color:#c0cdd8}
:focus-visible{outline:3px solid #4da4e7;outline-offset:2px}
.row{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
`;

export function shell(element, css, html) {
  const root = element.shadowRoot || element.attachShadow({ mode: 'open' });
  root.innerHTML = `<style>${BASE}${css}</style><section class="demo stack">${html}</section>`;
  return { root, $: (s) => root.querySelector(s), $$: (s) => [...root.querySelectorAll(s)] };
}

export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export async function loadJSON(path) {
  const res = await fetch(new URL('../' + path, import.meta.url));
  if (!res.ok) throw new Error(`Could not load ${path} (${res.status})`);
  return res.json();
}

export function vectors(base64) {
  return new Float32Array(Uint8Array.from(atob(base64), (c) => c.charCodeAt(0)).buffer);
}

// Cosine similarity of a unit query against a flat array of unit row vectors.
export function similarities(matrix, query) {
  const out = [];
  for (let i = 0; i * query.length < matrix.length; i++) {
    let s = 0;
    for (let d = 0; d < query.length; d++) s += matrix[i * query.length + d] * query[d];
    out.push([i, s]);
  }
  return out.sort((a, b) => b[1] - a[1] || a[0] - b[0]);
}
