"use strict";
const start=document.querySelector("#start");
const title=document.querySelector("#status");
const description=document.querySelector("#description");
const dialog=document.querySelector("dialog");
const video=dialog.querySelector("video");
const watch=document.querySelector("#watch");
if(dialog.showModal && video.canPlayType("video/mp4")){
  watch.hidden=false;
  watch.onclick=()=>{
    video.hidden=false;
    document.querySelector("#failure").hidden=true;
    dialog.showModal();
    video.src="defesa.mp4";
    video.play().catch(()=>{});
  };
  video.onerror=()=>{
    if(!dialog.open) return;
    video.hidden=true;
    document.querySelector("#failure").hidden=false;
  };
  dialog.onclose=()=>{video.pause();video.removeAttribute("src");video.load();};
}
const defaultText=description.textContent;
let checking=false;
async function refresh(){
  if(checking || document.hidden) return;
  checking=true;
  try {
    const r=await fetch("/api/auth/registration",{cache:"no-store"});
    if(!r.ok) return;
    const {registration:info}=await r.json();
    title.textContent=info ? "Clássico · "+info.title : "Modo Clássico";
    const closed=info && !info.canRegister;
    description.textContent=info && (closed || info.phase==="open")?info.detail+" Cada tick dura 30 minutos.":defaultText;
    start.firstChild.textContent=closed?"Consultar inscrições ":"Criar meu planeta ";
    start.toggleAttribute("data-enroll",!closed);
  } catch { /* O cadastro também consulta a disponibilidade. */ }
  finally {checking=false;}
}
if(location.hostname.startsWith("rur.")) location.replace("https://galacticwar.com.br/comando/");
else {
  refresh();
  setInterval(refresh,60000);
  document.addEventListener("visibilitychange",refresh);
}
