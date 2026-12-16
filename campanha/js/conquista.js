// Mapa e treinos locais da Campanha. O mapa lê o índice da carreira, sem
// instanciar os próximos inimigos nem alterar o estado dos planetas visitados.
(() => {
  const worlds = [
    ["lunar","deserto","gas","oceanico","anelado"],
    ["gelo","terra","deserto","oceanico","toxico"],
    ["vulcanico","gas","lunar","anelado","cidade"],
    ["oceanico","purpura","anelado","gelo","vulcanico"]
  ];
  const total = G.campaignTotal();
  const entries = Array.from({length:total},(_,i)=>({...G.campaignMission(i),i}));
  const locations = G.CAMPAIGN.map((sector,s)=>entries.filter(x=>x.sIdx===s));
  const planet = x => "assets/orbital/mundos/"+worlds[x.sIdx][x.mIdx]+".webp";
  const indexNow = () => Math.min(G.S.camp,total-1);
  const count = s => locations[s].filter(x=>x.i<G.S.camp).length;
  const numeral = n => String(n).padStart(2,"0");
  const stageName = x => x.i<G.S.camp ? "Conquistado" : x.i>G.S.camp ? "Bloqueado" :
    G.campaignBusy() ? "Frota a caminho" : "Objetivo atual";
  const status = x => x.i<G.S.camp ? "taken" : x.i===G.S.camp ? "current" : "future";

  G.tutorialBar = () => {
    const e=G.tutorialEvent();
    if(!e) return "";
    return `<aside class="time-jump">
      <div><small>Próximo evento · Tick ${e.at+e.ticks}</small>
        <strong>${esc(e.label)}${e.simultaneous>1?` + ${e.simultaneous-1}`:""}</strong></div>
      <span>O tempo avança para todo o planeta. <br>Proteção restante após o avanço · ${G.NEWBIE_PROTECTION_TICKS-e.at-e.ticks}t</span>
      <button class="btn" data-act="tutorial-next" data-at="${e.at}">Avançar ${e.ticks} ${e.ticks===1?"tick":"ticks"} »</button>
    </aside>`;
  };

  G.bossBrief = index => {
    const x=entries[index];
    if (!x?.m.boss) return "";
    const boss=G.sectorBosses[x.sector.id];
    const existing=G.S.npc["c"+index];
    const legacy=existing && !existing.detachment;
    const targetClass=G.UNIT[boss.ship].classe;
    const counters=G.raceUnits().filter(u=>u.alvos.includes(targetClass));
    const example=counters.find(u=>G.unitUnlocked(u)) || counters[0];
    const advice=example ? " "+example.nome+" pode atingir "+boss.ship+"." : "";
    return `<aside class="boss-intel">
      <img src="${G.shipFotoUrl(boss.ship)}" alt="${boss.ship}">
      <div><b>${legacy?"Guarnição original":boss.trait}</b>
      <p>${legacy?"Este planeta manteve a formação da sua carreira. Consulte o Agente Militar para conferir as naves.":esc(boss.hint+advice)}</p></div>
    </aside>`;
  };

  const large=[[11,58],[30,29],[50,56],[69,28],[88,54]];
  const small=[[24,15],[76,15],[76,49],[24,49],[50,81]];
  function path(nodes,coords,size) {
    return `<svg class="sector-route ${size}" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      ${nodes.slice(1).map((x,i)=> {
        const [a,b]=coords[i], [c,d]=coords[i+1];
        return `<path class="${status(x)}" d="M ${a} ${b} L ${c} ${d}" vector-effect="non-scaling-stroke"/>`;
      }).join("")}</svg>`;
  }

  function orbit(x,selected) {
    const n=x.mIdx;
    return `<button type="button" class="orbit-stop ${status(x)} ${x.m.boss?"command-post":""}"
      data-destination="${x.i}" aria-pressed="${selected.i===x.i}"
      aria-label="${esc(x.m.name)} · ${stageName(x)}${x.m.boss?" · Chefe":""}"
      style="--x:${large[n][0]}%;--y:${large[n][1]}%;--sx:${small[n][0]}%;--sy:${small[n][1]}%">
      <span class="world"><img src="${planet(x)}" alt=""><i>${x.i<G.S.camp?"":numeral(n+1)}</i></span>
      <span class="world-label">${x.m.boss?'<small>Chefe</small>':""}${esc(x.m.name)}</span>
    </button>`;
  }

  function action(x){
    const s=G.S;
    if (x.i!==s.camp) {
      if (x.i>s.camp) return `<p class="muted">Vença ${esc(entries[x.i-1].m.name)} para liberar este destino.</p>`;
      const report=s.reports.find(r=>r.win && r.summary?.campIndex===x.i);
      return report ? `<button class="btn" data-review="${report.id}">Rever vitória</button>` : "<span class='good'>Conquistado</span>";
    }
    if(G.campaignBusy()) return '<button class="btn" data-act="tab" data-tab="frota">Acompanhar frota</button>';
    if(!s.fleets.some(f=>f.status==="base" && G.umap.total(f.units))) {
      if(G.umap.total(s.home) || s.fleets.length) return '<button class="btn primary" data-act="tab" data-tab="frota">Organizar frota</button>';
      if(!G.techDone("fundicaoCacas")) return '<button class="btn primary" data-act="goto" data-tab="pesquisa" data-tech="fundicaoCacas">Ver Indústrias de Naves</button>';
      return '<button class="btn primary" data-act="tab" data-tab="estaleiro">Construir naves</button>';
    }
    return '<button class="btn primary" data-act="mission-camp">Preparar operação</button>';
  }

  G.views.mapa = () => {
    const x=entries[G.ui.mapTarget] || entries[indexNow()];
    const s=x.sIdx, nodes=locations[s], current=G.S.camp;
    return `<div class="chart-title"><div><div class="eyebrow">Campanha solo</div><h2>Mapa de conquista</h2></div>
      <div class="chart-progress"><b>${current} / ${total}</b> planetas
      <progress value="${current}" max="${total}" aria-label="Planetas conquistados"></progress></div></div>
      <div class="sector-switch" aria-label="Setores" role="group">
        ${G.CAMPAIGN.map((sec,n)=>`<button data-sector="${n}" aria-pressed="${s===n}">
          <small>Setor ${numeral(n+1)} · ${count(n)}/${locations[n].length}</small>
          <strong>${esc(sec.name)}</strong></button>`).join("")}
      </div>
      <section class="star-map" data-zone="${s}" aria-label="${esc(x.sector.name)}">
        ${path(nodes,large,"wide-route")}${path(nodes,small,"narrow-route")}
        ${nodes.map(n=>orbit(n,x)).join("")}
      </section>
      <div class="chart-key"><span class="taken">Conquistado</span><span class="current">Atual</span><span>Bloqueado</span>
      ${x.i!==indexNow()?'<button class="btn small ghost" data-locate>Voltar à rota</button>':""}</div>
      <article class="card dossier">
        <div><div class="eyebrow">${stageName(x)} · ${esc(G.FACTIONS[x.sector.faction].name)} · Nível ${x.m.diff}</div>
          <h3>${esc(x.m.name)}</h3><p>${esc(x.m.text)}</p>
          ${x.m.boss && x.i>=current ? G.bossBrief(x.i) : ""}
          <div class="prize-row">${x.i<current?"Recompensa da missão":"Recompensa"} ${freward(x.m.reward)}</div>
        </div><div class="map-actions">${action(x)}</div>
      </article>
      ${G.allyHtml()}
      ${current>0?G.academyPanel():""}`;
  };

  G.soloReward = (kind, title, key) => {
    const box=document.getElementById("toasts");
    if(!box || !G.S || G.S.offline) return;
    const tile=document.createElement("div");
    tile.className="toast solo-reward";
    tile.setAttribute("role","status");
    const label=kind==="rank"?key:kind==="building"?"Construção concluída":kind==="research"?"Pesquisa concluída":"Treino concluído";
    const art=kind==="rank"||kind==="training" ? 'class="rank-seal"' : `class="tech-glyph" data-tech-icon="${esc(key)}"`;
    tile.innerHTML=`<i ${art} aria-hidden="true"></i><div><small>${esc(label)}</small><strong>${esc(title)}</strong></div>`;
    box.appendChild(tile);
    while(box.querySelectorAll(".solo-reward").length>3) box.querySelector(".solo-reward").remove();
    setTimeout(()=>tile.remove(),3600);
  };

  G.victoryCard = (r,firstView) => {
    const x=entries[r.summary?.campIndex];
    if(!r.win || !x) return "";
    const final=x.i===total-1;
    const heading=final?"Galáxia conquistada":x.m.boss?"Setor conquistado":"Planeta conquistado";
    return `<section class="victory-record ${firstView?"new-victory":""}">
      <img src="${planet(x)}" alt=""><div><small class="eyebrow">${heading} · ${x.i+1}/${total}</small>
      <h3>${esc(x.m.boss?x.sector.name:x.m.name)}</h3>
      <span>${final?"Você venceu os quatro chefes.":(x.m.boss?"Novo setor · "+esc(entries[x.i+1].sector.name):"Próximo destino · "+esc(entries[x.i+1].m.name))}</span></div>
      <button class="btn small" data-locate>Ver mapa</button>
    </section>`;
  };

  // Exercícios isolados. Os cálculos usam a tabela da campanha, sem enviar
  // frotas ou gastar saldo. Só as conclusões ficam nas flags desta carreira.
  const badges=["defesa","coordenacao","reserva"];
  const passed = step => !!G.S.flags?.["aurora_"+badges[step]];
  const nextStep = () => badges.findIndex((_,i)=>!passed(i));
  G.academyComplete = () => nextStep()===-1;

  G.drill = step => {
    const ship=code=>G.repShip(G.S.race,code);
    const fighter=ship("Ca"), frigate=ship("Fr"), corvette=ship("Co");
    const fast=G.fleetTec({[fighter]:6},0);
    if (step===0) {
      const deadline=fast+1;
      return {
        title:"Proteja a Estação Aurora",
        task:`Uma frota hostil chega em ${deadline} ticks. Qual grupo chega antes dela? A nave mais lenta determina o tempo do grupo inteiro.`,
        options:[frigate,fighter,ship("Na")].map(name=>{
          const ticks=G.fleetTec({[name]:6},0);
          return {ship:name,label:"6 "+name,stat:`Viagem de ${ticks} ticks`,ok:ticks<deadline,
            comparison:[["Sua chegada",ticks],["Ataque",deadline]],
            why:ticks<deadline?`Você chegou ${deadline-ticks} tick antes do ataque. Sua frota já está em posição para defender.`:
              `A frota só chegaria no tick +${ticks}. Prefira um grupo com TEC menor que ${deadline}.`};
        })
      };
    }
    if (step===1) {
      const travel=G.fleetTec({[corvette]:5},0);
      const eta=travel+3;
      return {
        title:"Sincronize a chegada",
        task:`Uma frota aliada já partiu. Ela chega ao alvo no tick ${100+eta}. Agora é o tick 100 e sua viagem dura ${travel} ticks. Quando você deve sair para chegar junto?`,
        options:[0,2,3].map(delay=>{
          const end=delay+travel;
          return {ship:corvette,label:delay?"No tick "+(100+delay):"Agora",stat:`5 ${corvette} · TEC ${travel}`,ok:end===eta,
            comparison:[["Sua chegada",end],["Aliados",eta]],
            why:end===eta?`As duas frotas chegam no tick ${100+eta}. Combine o tick de chegada com o grupo antes de partir.`:
              `Sua frota chegaria no tick ${100+end}, antes dos aliados. Subtraia a duração da viagem do tick combinado.`};
        })
      };
    }
    const price=G.fuelCost({[fighter]:1});
    const reserve=price*4, fuel=price*14;
    return {
      title:"Deixe combustível para a defesa",
      task:`Você tem ${G.fmt(fuel)} de Plutonium e deve reservar ${reserve} para defender um aliado. Cada ${fighter} consome ${price} nesta rota. Quantas naves pode enviar no máximo?`,
      options:[10,14,6].map(n=>{
        const rest=fuel-G.fuelCost({[fighter]:n});
        return {ship:fighter,label:n+" "+fighter,stat:`Consumo · ${fuel-rest} P`,ok:rest===reserve,
          comparison:[["Saldo",rest],["Reserva",reserve]],
          why:rest===reserve?`Sobram ${rest} de Plutonium, o suficiente para a defesa.`:
             rest<reserve?`Sobrariam apenas ${rest} de Plutonium. A defesa exige ${reserve}.`:
             `Sobrariam ${rest} de Plutonium. Dá para enviar mais naves sem gastar a reserva.`};
      })
    };
  };

  G.academyPanel = () => {
    const complete=G.academyComplete(), done=badges.filter((_,i)=>passed(i)).length;
    return `<section class="card mp-invite aurora">
      <div><div class="eyebrow">Estação Aurora · Treino para o RUR · ${done}/3</div>
        <h3>${complete?"Insígnia da Aurora conquistada":G.drill(nextStep()).title}</h3>
        <p>${complete?"Você já treinou defesa, chegada em conjunto e reserva de combustível. No RUR, as decisões são com outros jogadores.":"Pratique decisões em equipe com frotas emprestadas. O exercício é opcional e não consome seus recursos."}</p></div>
      <div class="solo-actions">
        <button class="btn ${complete?"ghost":"primary"}" data-training>${complete?"Repetir treino":done?"Continuar treino":"Treinar em equipe"}</button>
        <a class="btn ${complete?"primary":"ghost"}" data-act="misslink" data-link="rur" target="_blank" rel="noopener" href="${esc(G.utm(G.LINKS.rur,complete?"aurora-concluida":"aurora"))}">Jogar RUR ↗</a>
      </div>
    </section>`;
  };

  function feedback(choice,step){
    const scale=Math.max(...choice.comparison.map(([,value])=>value));
    return `<p>${esc(choice.why)}</p><div class="simulation-readout">
      ${choice.comparison.map(([name,value])=>`<div><span>${name}</span>
        <div class="simulation-track"><i style="width:${value/scale*100}%"></i></div>
        <b>${step===2?value+" P":step===1?"T"+(100+value):"+"+value+"t"}</b></div>`).join("")}
    </div>`;
  }

  function openTraining(step) {
    if (G.S.camp<1 || !badges[step]) return;
    const drill=G.drill(step);
    const modal=G.modal(`<div class="drill">
      <div class="drill-top"><span class="eyebrow">Treino para o RUR · ${step+1} / 3</span>
        <button class="btn small ghost" data-act="close">Sair do treino</button></div>
      <h2>${drill.title}</h2><p>${drill.task}</p>
      <div class="drill-options">${drill.options.map((o,i)=>`<button data-plan="${i}">
        <img src="${G.shipFotoUrl(o.ship)}" alt=""><b>${esc(o.label)}</b><small>${esc(o.stat)}</small></button>`).join("")}</div>
      <div class="drill-result" role="status">Simulação local · Sem custo para o planeta</div>
    </div>`,"drill-modal");
    const result=modal.querySelector(".drill-result");
    const buttons=modal.querySelectorAll("[data-plan]");
    buttons.forEach((button,i)=>button.onclick=()=>{
      const choice=drill.options[i];
      if(!G.isOwner()) { result.textContent="Retome o controle desta carreira para salvar o treino."; return; }
      buttons.forEach(b=>b.classList.remove("missed"));
      if (!choice.ok) {
        button.classList.add("missed");
        result.innerHTML=`<strong>Reveja a ordem</strong>${feedback(choice,step)}`;
        return;
      }
      for (const b of buttons) b.disabled=true;
      button.classList.add("passed");
      if(!passed(step)){
        G.setFlagNoCheck("aurora_"+badges[step]);
        if(G.academyComplete()) {
          G.applyReward({badge:"Insígnia da Aurora"});
          G.log("Treinos concluídos. Insígnia da Aurora conquistada.", "good");
          G.soloReward("training","Insígnia da Aurora");
        }
        G.save();
      }
      result.classList.add("success");
      result.innerHTML=`<strong>${step===2?"Treino completo · Insígnia da Aurora":"Ordem confirmada"}</strong>
        ${feedback(choice,step)}
        ${step===2?`<p>No RUR você joga com outros comandantes. A campanha e a partida rápida têm progressos independentes.</p>
          <a class="btn primary" data-act="misslink" data-link="rur" href="${esc(G.utm(G.LINKS.rur,"aurora-concluida"))}" target="_blank" rel="noopener">Jogar RUR ↗</a>
          <button class="btn ghost" data-act="close">Continuar no solo</button>`:
          '<button class="btn primary" data-continue>Próximo desafio →</button>'}`;
      const next=result.querySelector("[data-continue]");
      if(next) next.onclick=()=>openTraining(step+1);
      result.querySelector(".primary").focus();
    });
    buttons[0].focus();
  }

  document.addEventListener("click", e=>{
    const b=e.target.closest("[data-sector],[data-destination],[data-locate],[data-review],[data-training]");
    if(!G.S || !b) return;
    if (b.hasAttribute("data-training")) return openTraining(Math.max(0,nextStep()));
    if (b.hasAttribute("data-review")) return G.openReport(+b.dataset.review);
    if (b.hasAttribute("data-locate")){
      G.closeModal(true);
      return G.goTab("mapa");
    }
    const s=b.dataset.sector;
    const selected=s==null?+b.dataset.destination:
      (locations[s].find(x=>x.i>=G.S.camp) || locations[s].at(-1)).i;
    G.ui.mapTarget=selected===indexNow()?null:selected;
    G.render();
    const el=document.querySelector(s==null?`[data-destination="${selected}"]`:`[data-sector="${s}"]`);
    el?.focus({preventScroll:true});
  });
})();
