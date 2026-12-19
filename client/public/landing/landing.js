"use strict";
const byId = id => document.getElementById(id);
const dialog = document.querySelector("dialog");
const video = dialog.querySelector("video");
const categories = {racas:"Raças", frota:"Frotas", planetas:"Planetas"};
const menu = byId("menu");
const race = byId("race");
const item = byId("item");
let category, position, timer;

const classic = byId("classic");
const note = byId("round-note");
const quick = location.hostname.startsWith("rur.");
const defaultDescription = classic.querySelector("span").textContent;
let refreshing = false;
async function refreshRegistration() {
  if (quick || refreshing || document.hidden) return;
  refreshing = true;
  let info;
  try {
    const response = await fetch("/api/auth/registration", {cache:"no-store"});
    if (response.ok) info = (await response.json()).registration;
  } catch { /* Se o servidor estiver reiniciando, manter o acesso normal aos modos. */ }
  finally { refreshing = false; }
  note.hidden = !info;
  byId("browser-note").hidden = !!info;
  if (!info) byId("browser-note").textContent = "Clássico · Ticks de 30 minutos";
  if (!info) {
    classic.querySelector("b").textContent = "Clássico";
    classic.querySelector("span").textContent = defaultDescription;
    classic.querySelector("small").hidden = true;
    classic.href = "/jogar?tab=cadastro";
    return;
  }
  const canRegister = info.canRegister ?? info.phase==="open";
  const login = !canRegister && (info.phase==="live" || info.phase==="closed");
  classic.href = note.href = login ? "/jogar?tab=entrar" : "/jogar?tab=cadastro";
  note.querySelector("span").textContent = canRegister ? "Inscrições abertas" : info.title;
  classic.querySelector("b").textContent = "Clássico · Round Beta 2";
  classic.querySelector("span").textContent = info.title + ". " + info.detail;
  const action = classic.querySelector("small");
  action.hidden = false;
  action.textContent = login ? "Entrar no jogo →" : canRegister ? "Inscrever-se →" : "Ver inscrições →";
}
if (quick) classic.href = "https://galacticwar.com.br/jogar?tab=cadastro";
else {
  refreshRegistration();
  document.addEventListener("visibilitychange",refreshRegistration);
  setInterval(refreshRegistration,60000);
}

function toggleMenu(open) {
  menu.setAttribute("aria-expanded", String(open));
  byId("links").classList.toggle("open", open);
}
menu.onclick = () => toggleMenu(menu.getAttribute("aria-expanded") !== "true");
document.addEventListener("click", e => {
  if (menu.contains(e.target)) return;
  if (menu.getAttribute("aria-expanded")==="true" && e.target.closest("nav")) menu.focus();
  toggleMenu(false);
  const button = e.target.closest("[data-panel]");
  if (button) {
    e.preventDefault();
    show(button.dataset.panel);
  }
});
document.addEventListener("keydown", e => {
  if (e.key==="Escape" && menu.getAttribute("aria-expanded")==="true") {
    toggleMenu(false);
    menu.focus();
  }
});
function updateTime() {
  const parts = new Intl.DateTimeFormat("pt-BR", {
    timeZone:"America/Sao_Paulo", hourCycle:"h23", hour:"2-digit", minute:"2-digit"
  }).formatToParts(new Date());
  const read = type => Number(parts.find(x=>x.type===type).value);
  const now = read("hour")*60 + read("minute");
  const starts = [12,18,22];
  const live = starts.some(h => now>=h*60 && now<h*60+100);
  const next = starts.find(h=>now<h*60);
  byId("when").textContent = live ? "Partida em andamento" :
    "Próxima partida " + (next ? "às "+next+"h" : "amanhã às 12h");
}
function show(key) {
  clearInterval(timer);
  stopFilm();
  const gallery = Object.hasOwn(categories,key);
  const section = byId(gallery ? "gallery" : key);
  for (const panel of dialog.querySelectorAll("section")) panel.hidden = panel!==section;
  byId("title").textContent = gallery ? categories[key] : section.dataset.title;
  if (gallery) {
    category = key;
    race.hidden = key==="planetas";
    item.hidden = key==="racas";
    race.selectedIndex = 0;
    loadGroup();
  }
  if (key==="comecar") {
    updateTime();
    refreshRegistration();
    timer = setInterval(updateTime,15000);
  }
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
  dialog.querySelector(".close").focus({preventScroll:true});
}
dialog.onclick = e => {
  const bounds = dialog.getBoundingClientRect();
  if (e.target===dialog && (e.clientX<bounds.left || e.clientX>bounds.right ||
      e.clientY<bounds.top || e.clientY>bounds.bottom)) dialog.close();
};
dialog.onclose = () => { clearInterval(timer); stopFilm(); };

for (const r of races) race.add(new Option(r.name));
function loadGroup() {
  item.replaceChildren();
  if (category==="planetas") {
    for (const [,name] of planets) item.add(new Option(name));
  } else if (category==="frota") {
    for (const ship of races[race.selectedIndex].ships) item.add(new Option(ship.name));
  }
  display(category==="racas" ? race.selectedIndex : 0);
}
function display(index) {
  stopFilm();
  const isRace = category==="racas";
  const select = isRace ? race : item;
  position = (index+select.length)%select.length;
  select.selectedIndex = position;
  const group = races[race.selectedIndex];
  const ship = group.ships[position];
  const planet = planets[position];
  const world = category==="planetas";
  byId("art").src = "assets/" + (isRace ? "race-"+group.id+".png" :
    world ? "planet-"+planet[0]+".webp" : "ship-"+ship.id+".webp");
  byId("name").textContent = isRace ? group.name : world ? planet[1] : ship.name;
  byId("description").textContent = isRace ? group.description :
    (world ? "Aparência do planeta" : ship.type + (ship.roider ? " · Roider" : "")) + " · " + (position+1) + " de " + select.length;
  byId("story").hidden = !isRace;
}
race.onchange = loadGroup;
item.onchange = () => display(item.selectedIndex);
byId("prev").onclick = () => display(position-1);
byId("nextItem").onclick = () => display(position+1);
function stopFilm() {
  if (video.hidden) return;
  video.pause();
  video.removeAttribute("src");
  video.load();
  video.hidden = true;
  dialog.querySelector(".viewer").hidden = false;
  byId("story").textContent = "▶ Ver história";
}
byId("story").onclick = () => {
  if (!video.hidden) return stopFilm();
  dialog.querySelector(".viewer").hidden = true;
  byId("story").textContent = "Fechar vídeo";
  video.src = "/art/videos/raca-"+races[race.selectedIndex].id+".mp4";
  video.hidden = false;
  video.play().catch(()=>{}); // Os controles nativos permitem iniciar manualmente.
  video.scrollIntoView({block:"nearest"});
};

function openBookmark() {
  const key = location.hash.slice(1);
  if (["jogar","comecar","comunidade",...Object.keys(categories)].includes(key)) show(key);
  else if (["classico","rur","cadastro"].includes(key)) show("comecar");
}
openBookmark();
window.addEventListener("hashchange", openBookmark);

fetch("/api/ads?placement=landing").then(r=>r.json()).then(({ads})=>{
  const bar = byId("partners");
  for (const ad of ads ?? []) {
    const link = document.createElement("a");
    link.href = ad.linkUrl;
    if (!["http:","https:"].includes(link.protocol)) continue;
    link.target = "_blank";
    link.rel = "noopener noreferrer sponsored";
    link.title = ad.caption || ad.title;
    const img = new Image();
    img.loading = "lazy";
    img.src = ad.imageUrl;
    img.alt = ad.title || "Parceiro";
    link.append(img);
    link.onclick = () => fetch("/api/ads/"+ad.id+"/click",{method:"POST"}).catch(()=>{});
    bar.append(link);
    bar.hidden = false;
  }
}).catch(()=>{});
