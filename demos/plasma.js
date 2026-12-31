// 1D electrostatic particle-in-cell simulation of the two-stream instability.
// Units: plasma frequency = 1, electron charge/mass = -1, ions are a fixed uniform background.
import { shell } from './lib/common.js';

export const LENGTH = 10 * Math.PI; // longest wave that fits has k = 0.2
const CELLS = 64;
const DT = 0.1;

export function createSim(speed, count = 6000) {
  const dx = LENGTH / CELLS;
  const x = new Float64Array(count), v = new Float64Array(count), E = new Float64Array(CELLS);
  const half = count / 2;
  for (let i = 0; i < count; i++) {
    const at = ((i % half) + 0.5) / half * LENGTH;
    let nudge = 0; // tiny seed, with opposite sign in the two beams, in the first few waves
    for (let m = 1; m <= 5; m++) nudge += Math.sin(2 * Math.PI * m * at / LENGTH + m * m);
    x[i] = (at + (i < half ? 1 : -1) * 0.002 * nudge + LENGTH) % LENGTH;
    v[i] = i < half ? speed : -speed;
  }
  const rho = new Float64Array(CELLS), edge = new Float64Array(CELLS);

  function field() {
    rho.fill(1);
    const weight = CELLS / count;
    for (let i = 0; i < count; i++) {
      const s = x[i] / dx, j = s | 0, f = s - j;
      rho[j % CELLS] -= weight * (1 - f);
      rho[(j + 1) % CELLS] -= weight * f;
    }
    let sum = 0, mean = 0;
    for (let j = 0; j < CELLS; j++) { sum += rho[j] * dx; edge[j] = sum; mean += sum; }
    mean /= CELLS;
    for (let j = 0; j < CELLS; j++) E[j] = (edge[j] + edge[(j + CELLS - 1) % CELLS]) / 2 - mean;
  }
  function fieldAt(p) {
    const s = p / dx, j = s | 0, f = s - j;
    return E[j % CELLS] * (1 - f) + E[(j + 1) % CELLS] * f;
  }
  field();
  for (let i = 0; i < count; i++) v[i] += fieldAt(x[i]) * DT / 2; // start leapfrog half a step back

  const sim = {
    x, v, E, half, time: 0,
    step() {
      for (let i = 0; i < count; i++) {
        v[i] -= fieldAt(x[i]) * DT;
        x[i] = (x[i] + v[i] * DT) % LENGTH;
        if (x[i] < 0) x[i] += LENGTH;
      }
      field();
      sim.time += DT;
    },
    energy() { let s = 0; for (let j = 0; j < CELLS; j++) s += E[j] * E[j]; return s * dx / 2; },
  };
  return sim;
}

// Cold-beam linear theory: fastest growth rate among the waves that fit in the box (0 means stable).
export function growthRate(speed) {
  let best = 0;
  for (let m = 1; m <= CELLS / 4; m++) {
    const a = (2 * Math.PI * m / LENGTH) * speed;
    const w2 = a * a + 0.5 - Math.sqrt(0.25 + 2 * a * a);
    if (w2 < 0) best = Math.max(best, Math.sqrt(-w2));
  }
  return best;
}

const CSS = `
canvas{display:block;width:100%;background:#07101a;border:1px solid #364858;border-radius:10px}
#phase{aspect-ratio:4/3}
#energy{height:110px}
@container (min-width:640px){#phase{aspect-ratio:2/1}}
.key{display:inline-block;width:10px;height:10px;border-radius:50%;margin-right:5px}
output{color:#f3f6f8;font-weight:600}
`;

export async function mount(element) {
  const { $ } = shell(element, CSS, `
    <div><h3>Two-stream instability</h3>
      <p class="muted"><span class="tag">Browser re-implementation</span> A new particle-in-cell simulation written for this page. It is not the thesis code, which used a fluid model in Python.</p></div>
    <label>Beam speed: <output id="speed-out"></output> (cold beams; time in units of 1/plasma frequency)<input type="range" id="speed" min="0.6" max="6" step="0.1" value="3"></label>
    <div class="row"><button type="button" id="toggle">Pause</button><button type="button" id="restart">Restart</button><span class="muted" id="clock"></span></div>
    <div><h4>Phase space: position (across), velocity (up)</h4><canvas id="phase" role="img" aria-label="Live phase-space plot of two particle beams"></canvas>
      <p class="muted"><span class="key" style="background:#ff9b66"></span>beam moving right <span class="key" style="background:#6fc3ff;margin-left:10px"></span>beam moving left</p></div>
    <div><h4>Electric field energy (log scale)</h4><canvas id="energy" role="img" aria-label="Field energy against time"></canvas>
      <p class="muted" id="theory" aria-live="polite"></p></div>
    <p class="muted">6,000 electrons on 64 grid cells, periodic box of length 10π, fixed ion background. Above a speed of 5 no wave that fits in this box can grow.</p>`);

  const phase = $('#phase'), plot = $('#energy');
  let sim, history, speed, frame = 0, running = true, visible = true;

  function fit(canvas) {
    const ratio = Math.min(devicePixelRatio || 1, 2);
    const w = Math.round(canvas.clientWidth * ratio), h = Math.round(canvas.clientHeight * ratio);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    return [canvas.getContext('2d'), w, h, ratio];
  }

  function draw() {
    let [g, w, h, r] = fit(phase);
    const range = Math.max(speed * 2.2, 2);
    g.clearRect(0, 0, w, h);
    g.strokeStyle = '#2b3d50'; g.beginPath(); g.moveTo(0, h / 2); g.lineTo(w, h / 2); g.stroke();
    for (const [from, color] of [[0, '#ff9b66'], [sim.half, '#6fc3ff']]) {
      g.fillStyle = color;
      for (let i = from; i < from + sim.half; i++) g.fillRect(sim.x[i] / LENGTH * w, h / 2 - sim.v[i] / range * h / 2, 1.5 * r, 1.5 * r);
    }
    [g, w, h, r] = fit(plot);
    g.clearRect(0, 0, w, h);
    const span = Math.max(60, sim.time);
    g.strokeStyle = '#3ddc84'; g.lineWidth = 2 * r; g.beginPath();
    history.forEach(([t, e], i) => {
      const y = h - (Math.log10(Math.max(e, 1e-7)) + 7) / 10 * h; // 1e-7 to 1e3
      i ? g.lineTo(t / span * w, y) : g.moveTo(t / span * w, y);
    });
    g.stroke();
    $('#clock').textContent = `time ${sim.time.toFixed(0)} / plasma frequency`;
  }

  function advance() {
    for (let i = 0; i < 2; i++) sim.step();
    history.push([sim.time, sim.energy()]);
  }
  function loop() {
    frame = 0;
    if (!running || !visible || document.hidden) return;
    advance(); draw();
    if (sim.time >= 150) { running = false; $('#toggle').textContent = 'Run'; return; }
    frame = requestAnimationFrame(loop);
  }
  const wake = () => { if (!frame) frame = requestAnimationFrame(loop); };
  function restart() {
    speed = +$('#speed').value;
    sim = createSim(speed);
    history = [[0, sim.energy()]];
    $('#speed-out').textContent = speed.toFixed(1);
    const g = growthRate(speed);
    $('#theory').textContent = g > 0
      ? `Linear theory: unstable. The fastest wave in this box grows at ${g.toFixed(2)} × plasma frequency, so its energy rises along a straight line before the beams roll up.`
      : 'Linear theory: stable at this speed. The beams pass through each other and no vortex forms.';
    draw(); wake();
  }

  // Start paused if the visitor asked for less motion.
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) { running = false; $('#toggle').textContent = 'Run'; }
  $('#speed').addEventListener('input', restart);
  $('#restart').addEventListener('click', () => { running = true; $('#toggle').textContent = 'Pause'; restart(); });
  $('#toggle').addEventListener('click', () => {
    if (!running && sim.time >= 150) restart();
    running = !running;
    $('#toggle').textContent = running ? 'Pause' : 'Run';
    wake();
  });
  const seen = new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) wake(); });
  seen.observe(element);
  const resized = new ResizeObserver(() => sim && draw());
  resized.observe(element);
  document.addEventListener('visibilitychange', wake);
  restart();

  return () => {
    cancelAnimationFrame(frame); running = false; seen.disconnect(); resized.disconnect();
    document.removeEventListener('visibilitychange', wake);
    element.shadowRoot.replaceChildren();
  };
}
