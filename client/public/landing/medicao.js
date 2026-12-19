// Compartilhado pela entrada pública e pelo cadastro do Clássico. Nunca lê os campos do formulário.
(() => {
  "use strict";
  if (location.hostname.startsWith("rur.")) return;
  const storageKey="gw_origem_v1";
  const lifetime=30*86400000;
  const params=new URLSearchParams(location.search);
  const sent=new Set();
  function read() {
    try {
      const saved=JSON.parse(localStorage.getItem(storageKey)||"null");
      if(saved && saved.until>Date.now()) return saved;
      if(saved) localStorage.removeItem(storageKey);
    } catch {}
    return null;
  }
  function origin(entry) {
    const tag=(key,allowed,other)=>{
      const value=(params.get("utm_"+key)||"").toLowerCase();
      return allowed.includes(value)?value:other;
    };
    const from=params.get("gw_from");
    if(entry==="cadastro" && (from==="comando" || from==="inicio")) entry=from;
    return [entry, tag("source",["facebook","instagram","meta","whatsapp","x"],params.has("utm_source")?"outro":"direto"),
      tag("medium",["paid_social","organic_social","referral"],"direto"),
      tag("campaign",["beta2"],"geral"),tag("content",["desafio","nostalgia","convite"],"geral")].join(":");
  }
  function payload(stage) {
    const visit=read();
    if(!visit?.id) return;
    return {id:visit.id,channel:visit.channel,stage,clicked:!!visit.clicked || stage==="click"};
  }
  function event(stage) {
    try {
      if(sent.has(stage)) return;
      const message=payload(stage);
      if(!message) return;
      if(stage==="click"){
        const saved=read();
        if(saved?.id===message.id) localStorage.setItem(storageKey,JSON.stringify({...saved,clicked:true}));
      }
      sent.add(stage);
      fetch("/api/marketing/event",{method:"POST",credentials:"omit",referrerPolicy:"no-referrer",keepalive:true,
        headers:{"Content-Type":"application/json"},body:JSON.stringify(message)})
        .then(r=>{if(!r.ok)sent.delete(stage);}).catch(()=>sent.delete(stage));
    } catch { /* A medição é opcional. */ }
  }
  function mount(el,entry="cadastro"){
    if(!el) return;
    const saved=read();
    el.classList.add("gw-measure");
    const info=document.createElement("span");
    info.textContent=saved ? (saved.id?"Estatísticas opcionais ativas.":"Estatísticas desativadas.") :
      "Podemos medir a origem da visita, o cadastro e os retornos ao jogo? Sua escolha vale por 30 dias.";
    el.replaceChildren(info);
    function choice(text,allow) {
      const button=document.createElement("button");
      button.type="button";
      button.textContent=text;
      button.onclick=()=>{
        try {
          const data=allow?{id:crypto.randomUUID(),channel:origin(entry),clicked:entry==="cadastro" && ["inicio","comando"].includes(params.get("gw_from"))}:{};
          localStorage.setItem(storageKey,JSON.stringify({...data,until:Date.now()+lifetime}));
          if(!allow && saved?.id) fetch("/api/marketing/forget",{method:"POST",credentials:"omit",referrerPolicy:"no-referrer",
            headers:{"Content-Type":"application/json"},body:JSON.stringify({id:saved.id}),keepalive:true}).catch(()=>{});
          sent.clear();
          mount(el,entry);
        } catch { info.textContent="Estatísticas indisponíveis. Você pode jogar normalmente."; }
      };
      el.append(button);
    }
    if(!saved?.id) choice("Permitir",true);
    if(!saved || saved.id) choice(saved?"Desativar":"Agora não",false);
    if(saved?.id) event("view");
  }
  window.gwMarketing={event,mount,payload:()=>payload("profile")};
  const slot=document.querySelector("[data-measure-entry]");
  if(slot){
    mount(slot,slot.dataset.measureEntry);
    document.addEventListener("click",e=>{
      const button=e.target.closest("[data-enroll],#classic,#round-note,.primary[data-panel=comecar]");
      if(!button || button.href?.includes("tab=entrar")) return;
      event("click");
      // Se a pessoa decidir só no cadastro, preserve apenas os códigos públicos do anúncio.
      if(!read() && params.has("utm_source") && button.href?.includes("tab=cadastro") && !button.dataset.panel){
        const [from,source,medium,campaign,content]=origin(slot.dataset.measureEntry).split(":");
        const url=new URL(button.href);
        url.searchParams.set("gw_from",from);
        for(const [key,value] of Object.entries({source,medium,campaign,content}))url.searchParams.set("utm_"+key,value);
        button.href=url.href;
      }
    },true);
  }
})();
