'use strict';

const icons = {
  grid: '<rect x="3" y="3" width="7" height="7" rx=".5"/><rect x="14" y="3" width="7" height="7" rx=".5"/><rect x="3" y="14" width="7" height="7" rx=".5"/><rect x="14" y="14" width="7" height="7" rx=".5"/>',
  pin: '<path d="M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0z"/><circle cx="12" cy="10" r="2.5"/>',
  download: '<path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/>',
  github: '<path d="M8.5 20.5c-4 .8-4-2-5.5-2.6m11.5 4v-3.4c0-.9-.3-1.6-.8-2 3.2-.4 6.6-1.5 6.6-7a5.5 5.5 0 0 0-1.5-3.9c.2-.7.6-2-.2-3.6 0 0-1.2-.4-4 1.5a14 14 0 0 0-7.2 0c-2.8-1.9-4-1.5-4-1.5-.8 1.6-.4 2.9-.2 3.6a5.4 5.4 0 0 0-1.5 3.9c0 5.5 3.4 6.6 6.6 7-.4.4-.8 1.1-.8 2.1v3.3"/>'
};
for (const icon of document.querySelectorAll('[data-icon]')) {
  icon.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">'+icons[icon.dataset.icon]+'</svg>';
}

const clock = new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Kolkata',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
function updateTime(){document.querySelector('#localtime').textContent = clock.format(new Date())+' IST';}
updateTime();
setInterval(updateTime,15000);
document.querySelector('#year').textContent = new Date().getFullYear();

const studies = {
  docchat: {
    title:'DocChat',intro:'DocChat lets me ask a question about a PDF, read the answer, and open the page it cites. I started the evaluation with the search step: did the right passage even reach the language model?',
    method:'I combined BM25 keyword search with FAISS vector search. A cross-encoder then scores each candidate passage against the question. The language model receives the four highest-ranked passages.',
    finding:'I checked whether the top four passages included the labelled evidence. On this one paper, vector search found it for 26 of 45 questions. Hybrid search with reranking found it for 41. I’d need a separate evaluation to say how often the final answer was correct.',
    stack:'Python · Streamlit · FAISS · BM25',repo:'rag-document-chatbot'},
  churn:{
    title:'Customer Churn Predictor',intro:'In the Telco dataset, 1,655 of 3,875 month-to-month customers left. I wanted to see how other details, such as tenure and monthly charges, affected a churn estimate.',
    method:'I trained an XGBoost classifier and put it behind a Streamlit dashboard. You can change a single input, keep the rest of the customer profile fixed, and compare the two risk estimates.',
    finding:'A risk score sits alongside feature importance and a ROC curve, so a reviewer can inspect what influences predictions and how well the classifier separates the two groups.',
    stack:'Python · XGBoost · pandas · Streamlit · Plotly',repo:'customer-churn-prediction'},
  'job-agent':{
    title:'AI Job Agent',intro:'I built this around a familiar part of applying for a job: deciding which experience to mention. The agent reads the opening, finds relevant sections of a résumé, and prepares a first draft.',
    method:'I connected the steps through FastAPI. ChromaDB searches the résumé by meaning and returns three passages. Those passages give the language model specific experience to draw on.',
    finding:'The workflow records the score, verdict, and draft in SQLite. An n8n schedule can run the pipeline over a list of openings for review.',
    stack:'Python · FastAPI · ChromaDB · Groq · SQLite · n8n',repo:'ai-job-agent'}
};
const dialog=document.querySelector('#study');
const body=document.querySelector('#study-body');
function syncStudy(){
  const key=location.hash.slice(1);
  const project=studies[key];
  if (!Object.hasOwn(studies,key)){if(dialog.open) dialog.close();return;}
  body.replaceChildren();
  const add=(tag,value,cls)=>{const node=document.createElement(tag);node.textContent=value;if(cls)node.className=cls;body.append(node);return node;};
  add('h2',project.title).id='study-title';
  add('p',project.intro);add('h3','Approach');add('p',project.method);
  add('h3',key==='docchat'?'Evaluation':'In use');add('p',project.finding,'measure');add('h3','Tools');add('p',project.stack);
  const links=add('div','','actions');
  const link=document.createElement('a');
  link.textContent='View repository';link.href='https://github.com/Haru-bit-code/'+project.repo;
  link.className='button primary';link.target='_blank';link.rel='noopener';links.append(link);
  if(!dialog.open)dialog.showModal();
  dialog.scrollTop=0;
}
document.querySelectorAll('[data-project]').forEach(link=>link.addEventListener('click',event=>{
  if(event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
  event.preventDefault();history.pushState({project:link.dataset.project},'',link.hash);syncStudy();
}));
function dismiss(){
  const key=location.hash.slice(1);
  if(history.state?.project===key){history.back();}
  else{history.replaceState(null,'','#work');syncStudy();document.querySelector('[data-project="'+key+'"]')?.focus();}
}
dialog.querySelector('.close').addEventListener('click',dismiss);
dialog.addEventListener('cancel',event=>{event.preventDefault();dismiss();});
dialog.addEventListener('click',event=>{const r=dialog.getBoundingClientRect();if(event.target===dialog&&(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom))dismiss();});
window.addEventListener('popstate',syncStudy);window.addEventListener('hashchange',syncStudy);syncStudy();

const benchmarkCells=document.querySelector('.cells');
const methodButtons=document.querySelectorAll('[data-count]');
const cells=Array.from({length:45},(_,index)=>{
  const cell=document.createElement('i');
  cell.style.setProperty('--i',index);
  benchmarkCells.append(cell);
  return cell;
});
function selectMethod(active,announce){
  const count=Number(active.dataset.count);
  document.querySelector('#hits').textContent=count;
  cells.forEach((cell,i)=>cell.classList.toggle('off',i>=count));
  methodButtons.forEach(button=>button.setAttribute('aria-pressed',String(button===active)));
  if(announce)document.querySelector('#bench-live').textContent=active.textContent+' found supporting passages in '+count+' of 45 questions.';
}
methodButtons.forEach(button=>button.addEventListener('click',()=>selectMethod(button,true)));
selectMethod(document.querySelector('[data-count="41"]'),false);

const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
if(!motion.matches && 'IntersectionObserver' in window){
 const observer=new IntersectionObserver(entries=>entries.forEach(entry=>{
  if(entry.isIntersecting){entry.target.classList.add('revealed');observer.unobserve(entry.target);}
 }),{threshold:.13});
 document.querySelectorAll('.section-head,.project,.about-grid>div:first-child,.timeline>div,.contact-grid>div').forEach(node=>observer.observe(node));
}

// Artwork is drawn from geometry at the canvas's display resolution.
function paint(canvas,draw){
 function render(){
   const w=canvas.clientWidth,h=canvas.clientHeight;
   if(!w||!h)return;
   const ratio=Math.min(window.devicePixelRatio||1,2);
   canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio);
   const ctx=canvas.getContext('2d');
   if(!ctx)return;
   ctx.scale(canvas.width/600,canvas.height/400);draw(ctx);
 }
 new ResizeObserver(render).observe(canvas);
 render();
}
function path(ctx,points,stroke,fill){
 ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));
 if(fill){ctx.closePath();ctx.fillStyle=fill;ctx.fill();}
 if(stroke){ctx.strokeStyle=stroke;ctx.stroke();}
}
// An illustrative pair of oscillating ribbons, inspired by the plasma thesis.
const phaseInput=document.querySelector('#phase');
const phaseOutput=document.querySelector('#phase-value');
const waveCanvas=document.querySelector('#waves');
function drawWaveStudy(ctx){
  const phase=Number(phaseInput.value)*Math.PI/180;
  ctx.fillStyle='#102332';ctx.fillRect(0,0,600,400);
  for(let x=16;x<600;x+=16){
    for(let y=16;y<400;y+=16){ctx.fillStyle='rgba(190,185,202,.23)';ctx.fillRect(x,y,.9,.9);}
  }
  for(const direction of [-1,1]){
    const warm=direction===1;
    const lines=47;
    for(let n=0;n<lines;n++){
      const v=n/(lines-1);
      const pts=[];
      for(let j=0;j<=190;j++){
        const x=j/190;
        const t=x*Math.PI*2.28+direction*phase*.52;
        const spread=Math.sin(Math.PI*x)*1.28+.2;
        const y=195+direction*57*Math.sin(t+v*1.4)+Math.cos(t*1.55+v*2.3)*14+(v-.5)*55*spread;
        pts.push([-45+x*690,y+23*Math.sin(x*Math.PI*2-.5)]);
      }
      ctx.lineWidth=n%8===0?1.4:.85;
      const opacity=.43+.48*Math.sin(Math.PI*v);
      path(ctx,pts,warm?'rgba(255,164,112,'+opacity+')':'rgba(159,207,237,'+opacity+')');
    }
  }
}
paint(waveCanvas,drawWaveStudy);
phaseInput.addEventListener('input',()=>{
 phaseOutput.value=phaseInput.value+'°';
 const ctx=waveCanvas.getContext('2d');if(ctx)drawWaveStudy(ctx);
});

const observations=document.querySelectorAll('[data-observation]');
function showObservation(active){
  observations.forEach(button=>button.setAttribute('aria-pressed',String(button===active)));
  document.querySelector('.observation').textContent=active.dataset.observation;
}
observations.forEach(button=>{
  button.addEventListener('pointerenter',event=>{if(event.pointerType==='mouse')showObservation(button);});
  button.addEventListener('focus',()=>showObservation(button));
  button.addEventListener('click',()=>showObservation(button));
});

const stageButtons = document.querySelectorAll('[data-step]');
function inspectStage(active) {
  if (active.getAttribute('aria-pressed') === 'true') return;
  for (const button of stageButtons) {
    button.setAttribute('aria-pressed', String(button === active));
  }
  const detail = document.querySelector('.step-detail');
  detail.textContent = active.dataset.step;
  if (!motion.matches) {
    detail.animate([{opacity:.5,transform:'translateY(3px)'},{opacity:1,transform:'none'}],{duration:200});
  }
}
for (const button of stageButtons) {
  button.addEventListener('pointerenter', event => {
    if (event.pointerType === 'mouse') inspectStage(button);
  });
  button.addEventListener('focus', () => inspectStage(button));
  button.addEventListener('click', () => inspectStage(button));
}

// A pointer can scrub the same wave parameter as the keyboard-accessible slider.
waveCanvas.addEventListener('pointermove', event => {
  if (motion.matches || event.pointerType !== 'mouse') return;
  const rect = waveCanvas.getBoundingClientRect();
  const next = Math.round(360 * Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width)));
  if (Number(phaseInput.value) === next) return;
  phaseInput.value = next;
  phaseInput.dispatchEvent(new Event('input'));
});
