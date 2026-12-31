// Browser export of the XGBoost model trained by app.py in customer-churn-prediction.
import { shell, loadJSON, esc } from './lib/common.js';

// Mirrors how app.py main() builds its input row: every column it does not set stays 0.
export function inputRow({ tenure, monthly, contract, techSupport, internet }) {
  const row = { tenure, MonthlyCharges: monthly, [`Contract_${contract}`]: 1, [`InternetService_${internet}`]: 1 };
  if (techSupport === 'Yes') row.TechSupport_Yes = 1;
  return row;
}

// XGBoost works in float32, so inputs, thresholds and the running sum are rounded the same way.
export function predict(model, row) {
  const f = Math.fround;
  const x = model.features.map((name, i) => f(((row[name] || 0) - model.mean[i]) / model.scale[i]));
  let margin = f(Math.log(model.base_score / (1 - model.base_score)));
  for (const t of model.trees) {
    let n = 0;
    while (t.f[n] !== -1) n = x[t.f[n]] < f(t.v[n]) ? t.l[n] : t.r[n];
    margin = f(margin + f(t.v[n]));
  }
  return 1 / (1 + Math.exp(-margin));
}

const CSS = `
.grid{display:grid;gap:20px}
.out{order:-1}
@container (min-width:640px){.grid{grid-template-columns:1fr 1fr}.out{order:0}}
.out{background:#101d2b;border:2px solid var(--risk,#364858);border-radius:14px;padding:14px;text-align:center;align-self:start}
.pct{font-size:clamp(2.6rem,11cqw,4.6rem);font-weight:600;line-height:1.1;font-variant-numeric:tabular-nums}
.risk{color:var(--risk);font-weight:700;letter-spacing:.04em}
.bar{height:8px;background:#22344a;border-radius:9px;margin:12px 0;overflow:hidden}
.bar i{display:block;height:100%;background:var(--risk)}
output{color:#f3f6f8;font-weight:600}
details p{margin-top:8px}
summary{cursor:pointer;min-height:32px}
`;

export async function mount(element) {
  const select = (id, label, options) =>
    `<label>${label}<select id="${id}">${options.map((o) => `<option>${o}</option>`).join('')}</select></label>`;
  const { $, $$ } = shell(element, CSS, `
    <div><h3>Customer churn predictor</h3><p class="muted">The XGBoost model from the project, running in your browser.</p></div>
    <div class="grid">
      <div class="stack">
        <label>Tenure: <output id="tenure-out"></output> months<input type="range" id="tenure" min="0" max="72" value="30"></label>
        <label>Monthly charges: $<output id="monthly-out"></output><input type="range" id="monthly" min="0" max="150" value="65"></label>
        ${select('contract', 'Contract type', ['Month-to-month', 'One year', 'Two year'])}
        ${select('techSupport', 'Tech support', ['Yes', 'No'])}
        ${select('internet', 'Internet service', ['Fiber optic', 'DSL', 'No'])}
      </div>
      <div class="out" id="out">
        <p class="muted">Churn probability</p><div class="pct" id="pct">…</div>
        <div class="bar"><i id="fill"></i></div>
        <p class="risk" id="risk" aria-live="polite">Loading model…</p><p class="muted" id="advice"></p>
      </div>
    </div>
    <p class="muted" id="metrics"></p>
    <details class="muted"><summary>What this model does and does not see</summary>
      <p>As in the original app, only these five controls are set. All other customer fields are left at 0.</p>
      <p>The training pipeline reads <code>TotalCharges</code> as text and one-hot encodes it, which creates thousands of columns. The sliders never set any of them. This export keeps that behaviour unchanged.</p></details>`);

  let model;
  try { model = await loadJSON('data/churn-model.json'); }
  catch (error) { $('#risk').textContent = error.message; return () => element.shadowRoot.replaceChildren(); }

  function update() {
    const v = { tenure: +$('#tenure').value, monthly: +$('#monthly').value, contract: $('#contract').value,
      techSupport: $('#techSupport').value, internet: $('#internet').value };
    $('#tenure-out').textContent = v.tenure;
    $('#monthly-out').textContent = v.monthly;
    const p = predict(model, inputRow(v)) * 100;
    const [label, color, advice] = p < 30 ? ['LOW RISK', '#3ddc84', 'This customer is stable. Focus retention efforts elsewhere.']
      : p < 60 ? ['MEDIUM RISK', '#ffb42e', 'Monitor this customer. Consider a loyalty offer.']
        : ['HIGH RISK', '#ff6f6e', 'Act now. Offer a discount or contract upgrade immediately.'];
    $('#pct').textContent = p.toFixed(1) + '%';
    $('#fill').style.width = p + '%';
    $('#out').style.setProperty('--risk', color);
    if ($('#risk').textContent !== label) $('#risk').textContent = label;
    $('#advice').textContent = advice;
  }
  $('#contract').value = 'Month-to-month';
  $$('input,select').forEach((el) => el.addEventListener('input', update));
  $('#metrics').innerHTML = `Test set: accuracy ${(model.accuracy * 100).toFixed(1)}%, ROC-AUC ${model.roc_auc.toFixed(3)}. ` +
    `Trained on ${model.train_rows.toLocaleString('en-US')} rows of the IBM Telco dataset with XGBoost ${esc(model.versions.xgboost)}. ` +
    `<a href="https://github.com/Haru-bit-code/customer-churn-prediction" target="_blank" rel="noopener">Source</a>`;
  update();
  return () => element.shadowRoot.replaceChildren();
}
