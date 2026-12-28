const gallery=document.querySelector(".viewer");
const data={
 now:["Today’s tasks beside a focus timer and project progress lines","Choose a task from today’s list and start a focus session without leaving the dashboard."],
 projects:["Project cards showing the next milestone and task progress","Compare active projects and see how much work remains in each one."],
 board:["Studio website tasks grouped by status on the board","Move work from To do to Doing and Done. Each card belongs to the same project you see on the dashboard."]
};
const controls=gallery.querySelector(".views");
controls.hidden=false;
const shot=gallery.querySelector(".shot"), image=shot.querySelector("img");
for(const b of controls.children){
 b.addEventListener("click",()=>{
  if(b.getAttribute("aria-pressed")==="true")return;
  const key=b.dataset.view;
  for(const item of controls.children)item.setAttribute("aria-pressed",String(item===b));
  image.alt=data[key][0];
  image.src=key+".jpg";
  gallery.querySelector("figcaption span").textContent=data[key][1];
  gallery.querySelector("figcaption a").href=shot.href=image.src;
  shot.setAttribute("aria-label","Open full-size "+b.textContent+" screenshot in a new tab");
 });
}
