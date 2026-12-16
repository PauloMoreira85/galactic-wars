// Diário da Campanha Solo. A orientação acompanha o próximo objetivo real.
(() => {
  const tasks={t02:"pesquisa",t03:"pesquisa",t04:"estaleiro",t05:"mapa",t06:"missoes",t07:"frota",t08:"planeta",t09:"pesquisa",t10:"relatorios",t11:"missoes",t12:"mapa"};
  G.dailyTab=mi=>{
    const tab=tasks[mi.id] || mi.guide?.tab || "comando";
    return tab==="missoes" && G.allMissionsDone() ? "guerra" : tab;
  };
  const guideArt="assets/orbital/race-portraits/daharan.webp";
  const guideName="Comandante Lyra";
  G.commanderAdvice=(mi,ready)=>{
    const s=G.S;
    if(s.flags?.guideOff) return "";
    const job=G.tutorialEvent();
    const hint=s.raid?"Ataque detectado. Confira as naves que estão na base antes de enviar outra frota.":
      s.allyEvents.length?"Aurora pediu ajuda. Compare o tempo da sua frota com o prazo de chegada do ataque.":
      ready?"Sua recompensa está pronta. Colete para seguir.":
      job?"Você pode adiantar o relógio até o próximo evento. Esse tempo também conta para a proteção.":
      mi.id==="m001"?"Vamos começar pelo Metalium. Cada novo asteroide aumenta a produção em 250 por tick.":
      mi.id==="m002"?"Faltam "+Math.max(0,5-s.roids.metalium)+" asteroides de Metalium. Reserve recursos para a Fundição.":
      mi.id==="m005"?"A patrulha usa caças. Confira a formação recomendada no hangar antes de construir.":
      mi.type==="batalha"?"Confira os alvos de cada nave e reserve combustível para sua próxima missão.":
      mi.guide?.tech?"Dá para pesquisar enquanto uma construção avança. Confira os requisitos da próxima etapa.":
      s.incident?"Chegou um sinal no Diário. Você pode decidir quando responder.":
      "";
    return `<img class="lyra" src="${guideArt}" alt="${guideName}"><span class="advice">${guideName}${hint?" · "+esc(hint):""}</span>`;
  };
  function today() {
    const list=G.dailyMissionsToday();
    return {list, collected:list.filter(G.periodMissionClaimed).length,
      ready:list.filter(m=>!G.periodMissionClaimed(m)&&G.periodMissionDone(m)).length};
  }
  G.journalShortcut=()=>{
    const t=today(), signal=G.S.incident;
    return `<div class="day-summary">
      <button data-act="tab" data-tab="diario"><strong>${signal?"Novo sinal · ":""}Diário</strong>
        <span>${t.collected}/${t.list.length} diárias${t.ready?` · ${t.ready} para coletar`:""}</span></button>
      <button data-week>Ranking semanal ↗</button>
    </div>`;
  };
  function incident(){
    const s=G.S, ev=s.incident;
    if (!ev) return "";
    const options={
      campo:["Campo de asteroides","Os sensores localizaram uma jazida de "+G.RES_NAME[ev.resource]+". Você pode incorporá-la ao planeta ou vender o minério.",
        [["mine","+1 roid de "+G.RES_NAME[ev.resource]],["sell","+3.000 Metalium e Carbonum"]]],
      resgate:["Pedido de socorro","Uma tripulação ficou sem combustível. Envie 1.000 de Plutonium ou retransmita o pedido a Aurora.",
        [["rescue","Resgatar · 40 XP",s.res.plutonium<1000],["relay","Retransmitir · 10 XP"]]],
      invasao:["Invasão na fronteira","Uma colônia vizinha está em perigo. Se desviar a frota inimiga, ela atacará seu planeta em 4 ticks. Você pode perder naves e roids.",
        [["intercept","Desviar para meu planeta",!!s.raids.length || !!s.allyEvents.length || G.novatoShield()]]],
    };
    const [title,copy,choices]=options[ev.kind];
    return `<section class="card incident"><div class="eyebrow">Transmissão · Tick ${ev.tick}</div>
      <h3>${title}</h3><p>${copy}</p>
      <div class="row">${[...choices,["skip","Arquivar"]].map(([k,label,disabled])=>`<button class="btn small ${k==="skip"?"ghost":""}" data-incident="${k}" data-id="${ev.id}" ${s.paused||disabled?"disabled":""}>${label}</button>`).join("")}</div>
      ${s.paused?"<small>Retome a carreira para responder.</small>":""}</section>`;
  }

  G.views.diario=()=>{
    const {list,collected}=today();
    const streak=G.nextStreak(), bonus=G.visitBonus(streak);
    const got=G.periodState("daily").claimed.t01;
    return `<div class="journal-title"><div><div class="eyebrow">Campanha solo</div><h2>Diário de comando</h2></div>
      <button class="btn" data-week>Ranking semanal</button></div>
      ${incident()}
      <section class="card journal-tasks">
        <div class="day-head"><div><h3>Missões diárias · ${collected}/${list.length}</h3>
          <span>Renovação em ${G.periodRenewIn("daily")} · Horário local</span></div>
          <div class="streak"><b>${got?"Sequência":"Ao coletar"} · ${streak} ${streak===1?"dia":"dias"}</b>
          <div>${Array.from({length:7},(_,i)=>`<i class="${i<streak-(got?0:1)?"lit":""}"></i>`).join("")}</div></div>
        </div>
        ${list.map(m=>{
          const claimed=G.periodMissionClaimed(m);
          const ready=G.periodMissionDone(m);
          const tab=G.dailyTab(m);
          return `<article class="day-task ${claimed?"claimed":""}">
            <div><strong>${esc(m.title)}</strong><p>${esc(m.text)}</p></div>
            <span>${freward(m.reward)}${m.id==="t01"&&bonus?" + "+G.fmt(bonus)+" P":""}</span>
            ${claimed?'<b class="good">Coletada</b>': ready?`<button class="btn small primary" data-act="claimperiod" data-id="${m.id}">Coletar</button>`:
            `<button class="btn small" data-act="goto" data-task="${m.id}" data-tab="${tab}">${esc(G.tabsNow().find(t=>t[0]===tab)?.[2]||"Ver")}</button>`}
          </article>`;
        }).join("")}
        <p class="muted small">Colete Presença em dias seguidos para ganhar mais 500 de Plutonium por dia extra, até 3.000. Se perder um dia, a sequência recomeça.</p>
      </section>
      <section class="card guide-setting"><img src="${guideArt}" alt=""><div><h3>${guideName}</h3>
        <p>${G.S.flags.guideOff?"As dicas estão desativadas.":"Vou acompanhar seus objetivos e avisar quando sua frota ou seus aliados precisarem de atenção."}</p></div>
        <button class="btn small" data-guide>${G.S.flags.guideOff?"Ativar dicas":"Ocultar dicas"}</button></section>
      ${G.S.camp?G.academyPanel():""}`;
  };

  const day=value=>value.split("-").reverse().join("/");
  const results=earned=>[
    [earned.worlds,"planeta"],[earned.bosses,"chefe"],[earned.badges,"emblema"],
    [earned.operations,"operação","operações"],[earned.daily,"diária"],
  ].map(([n,one,many])=>n+" "+(n===1?one:many||one+"s")).join(" · ");
  const auth=()=>G.cloud.isLogged();
  const request=(path,body)=>G.cloud.req("/campaign/weekly"+path,{method:body?"POST":"GET",auth:auth(),body});
  async function weekly(){
    if(!G.S)return;
    const s=G.S;
    const modal=G.modal(`<div class="journal-title"><h2>Ranking semanal</h2><button class="btn small" data-act="close">Fechar</button></div>
      <div class="weekly" aria-live="polite">Consultando a classificação…</div>`,"wide");
    const box=modal.querySelector(".weekly");
    const fail=err=>{
      box.innerHTML=`<p role="alert">${esc(err.message||"Ranking indisponível.")}</p><button class="btn small" data-week>Atualizar</button>`;
    };
    try{
      const data=await request(auth()?"/me":"");
      if(!Array.isArray(data.rows)) throw Error("Ranking indisponível no momento.");
      if(!modal.isConnected || s!==G.S) return;
      const me=data.mine;
      const same=me && me.slot===s.slot && me.createdAt===s.createdAt;
      box.innerHTML=`<div class="eyebrow">${day(data.week)} a ${day(data.end)} · Brasília</div>
        ${me?`<section class="my-entry">
          <strong>${esc(me.alias)} · Espaço ${me.slot}</strong><b>${G.fmt(me.score)} pontos</b>
          <p>${results(me.earned)}</p>
          <div class="row">${same?'<button class="btn small" data-sync>Sincronizar agora</button>':'<small>Outra carreira está inscrita nesta conta.</small>'}
            <button class="btn small ghost" data-leave>Sair do ranking</button></div></section>`:""}
        <p class="week-rules">Cada planeta conquistado vale 100 pontos, com 150 extras por chefe. Você ganha 50 por emblema, 25 por contrato ou defesa vitoriosa e 10 por diária coletada. Empates favorecem quem atingiu o placar primeiro.</p>
        ${!me?`<p class="muted">A inscrição é opcional. Uma carreira por conta a cada semana. Só o progresso novo enviado à nuvem após a inscrição pontua. A classificação zera na segunda-feira e a participação continua até você sair.</p>
          ${auth()?`<form class="week-join">
            <label>Apelido público<input required minlength="2" maxlength="24" name="alias" autocomplete="off" placeholder="Seu apelido"></label>
            <button class="btn primary" type="submit">Inscrever espaço ${s.slot}</button></form>
            <small>Ao inscrever, você sincroniza suas carreiras com a nuvem e autoriza a exibição do apelido e dos pontos.</small>`:
            '<button class="btn primary" data-cloud-login>Entrar na conta para participar</button>'}`:""}
        <h3>20 melhores da semana</h3>
        ${data.rows.length?`<ol class="week-list">${data.rows.map(row=>`<li class="${row.me?"mine":""}"><span>${esc(row.alias)}${row.me?" · você":""}</span><b>${G.fmt(row.score)} pts</b></li>`).join("")}</ol>`:
          '<p class="muted">Ninguém pontuou nesta semana ainda.</p>'}`;
      const login=box.querySelector("[data-cloud-login]");
      if(login)login.onclick=()=>G.openAccountModal(weekly);
      const leave=box.querySelector("[data-leave]");
      if(leave)leave.onclick=async()=>{
        if(!confirm("Ocultar seu apelido e interromper a participação? Sua carreira será mantida."))return;
        leave.disabled=true;
        try{await request("/leave",{});if(modal.isConnected)weekly();}catch(err){fail(err);}
      };
      const submit=async alias=>{
        if(!G.isOwner()) return fail(Error("Retome a carreira nesta aba para sincronizar."));
        box.textContent="Sincronizando…";
        try {
          await G.cloud.checkSlots();
          if (!modal.isConnected || G.S!==s) return;
          if (!G.isOwner()) throw Error("Retome a carreira nesta aba para sincronizar.");
          G.save();
          await G.cloud.cloudSave();
          if(alias)await request("",{slot:s.slot,createdAt:s.createdAt,alias});
          if(modal.isConnected)weekly();
        } catch(err) {fail(err);}
      };
      const form=box.querySelector(".week-join");
      if(form)form.onsubmit=e=>{
        e.preventDefault();
        const input=form.elements.alias;
        const alias=input.value.trim();
        if (!/^[\p{L}\p{M}\p{N} ._-]{2,24}$/u.test(alias)) {
          input.setCustomValidity("Use de 2 a 24 letras, números, espaços, pontos, hífens ou sublinhados.");
          input.oninput=()=>input.setCustomValidity("");
          input.reportValidity();
          return;
        }
        submit(alias);
      };
      const sync=box.querySelector("[data-sync]");
      if(sync)sync.onclick=()=>submit(null);
    }catch(err){fail(err);}
  }

  document.addEventListener("click",e=>{
    const b=e.target.closest("[data-incident],[data-week],[data-guide]");
    if(!b || !G.S) return;
    if(b.hasAttribute("data-week")) return weekly();
    if(b.hasAttribute("data-guide")){
      G.S.flags.guideOff=!G.S.flags.guideOff;
      G.save(); G.render(); return;
    }
    if(b.dataset.incident==="intercept" && !confirm("A frota atacará seu planeta em 4 ticks. Confirmar o desvio?"))return;
    const ok=G.respondIncident(+b.dataset.id,b.dataset.incident);
    if(!ok)G.toast("Não foi possível executar a ordem agora. Confira a carreira, o radar e os recursos.","warn");
    if(ok && b.dataset.incident==="intercept") G.goTab("comando");
    else G.render();
  });
})();
