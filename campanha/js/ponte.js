// Medição opcional por navegador. Não use a identidade ou o token da nuvem.
(() => {
  const production=location.hostname==="campanha.galacticwar.com.br";
  const enabled=production || !!window.GW_API;
  const cookie="gw_solo_visit";
  const visit=()=>{try{return document.cookie.match(/(?:^|;\s*)gw_solo_visit=([a-f0-9-]{36})(?:;|$)/)?.[1];}catch{return null;}};
  let resumed=false, last=0, peak=-1;
  G.measurementBox=()=>enabled?`<details class="measure">
    <summary>Estatísticas de uso · ${visit()?"Ativadas":"Opcionais"}</summary>
    <p>Com sua autorização, um código aleatório deste navegador conecta a campanha ao RUR e ao round normal por 30 dias. Registramos atividade, avanço, cliques e entradas por até 90 dias. Os números aparecem agrupados na administração. Você pode desativar em Comandante.</p>
    <label><input type="checkbox" data-measure ${visit()?"checked":""}> Compartilhar estatísticas de uso</label>
  </details>`:"";

  G.recordActivity=click=>{
    if(!enabled || !G.S || document.hidden) return;
    const code=visit();
    if(!code) return;
    const now=Date.now();
    if(!click && now-last<15*60_000 && peak===G.S.camp) return;
    last=now;
    peak=G.S.camp;
    fetch(G.cloud.API+"/campaign/activity",{
      method:"POST",headers:{"Content-Type":"application/json"},credentials:"omit",
      body:JSON.stringify({visit:code,resumed,peak,click}),keepalive:true,
    }).then(r=>{if(!r.ok)last=0;}).catch(()=>{last=0;});
  };
  G.beginMeasurement=fresh=>{
    resumed=!fresh;last=0;peak=-1;
    G.recordActivity();
  };
  document.addEventListener("change",e=>{
    if(!e.target.matches("[data-measure]")) return;
    try {
      const on=e.target.checked;
      document.cookie=cookie+"="+(on?crypto.randomUUID():"")+"; Path=/; SameSite=Lax; Max-Age="+(on?2592000:0)
        +(production?"; Secure; Domain=galacticwar.com.br":"");
      e.target.checked=!!visit();
      e.target.closest("details").querySelector("summary").textContent="Estatísticas de uso · "+(visit()?"Ativadas":"Opcionais");
      if(on && G.S) G.beginMeasurement(false);
    }catch{e.target.checked=false;}
  });
  document.addEventListener("click",e=>{
    if(!G.S || !e.isTrusted) return;
    const a=e.target.closest("a[href]");
    const destination=a && new URL(a.href).hostname;
    G.recordActivity(destination==="rur.galacticwar.com.br"?"rur":destination==="galacticwar.com.br"?"normal":undefined);
  },true);
})();
