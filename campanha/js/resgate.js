// Campanha solo. A operação de abertura usa o simulador com unidades emprestadas.
// Só gravamos o espaço livre quando o jogador aceita a carreira.
(() => {
  const root = document.getElementById("app");
  const art = "assets/orbital/";
  const faces = {
    humanos: ["terra", "Blindagem e precisão", "Artemis", "Perseu", "Artemis atinge caças. Perseu é uma corveta especializada em fragatas."],
    daharan: ["deserto", "Paralisia e escolta", "Isis", "Osíris", "Isis paralisa caças. Osíris mira corvetas. Uma Seth recolhe o asteroide durante o bloqueio."],
    rakshasa: ["gelo", "Furtividade e velocidade", "Thor", "Njord", "Thor atinge caças e corvetas. Njord foi feito para atingir fragatas."],
    mech: ["cidade", "Assimilação de naves", "Caillech", "Cerridwen", "Caillech assimila caças. Cerridwen atinge fragatas e corvetas."],
    insecta: ["toxico", "Força em números", "Formiga", "Formiga", "Formigas são leves. As cinco naves de uma patrulha pequena não têm força para atravessar este bloqueio."]
  };
  G.soloIcons = {diario:"dashboard",mapa:"galaxy",comando:"planet",planeta:"trees/mineracao",pesquisa:"trees/deslocamento",estaleiro:"trees/naves",frota:"fleet",relatorios:"combat",inteligencia:"intel",missoes:"mission",guerra:"combat",comandante:"rank"};
  G.orbitalAsset = file => new URL(art+file, document.baseURI).href;
  G.landscape = race => G.orbitalAsset("planet-scenes/" + faces[race][0] + ".webp");
  const portrait = race => art+"race-portraits/"+(G.RACE_KEYS.includes(race)?race:"humanos")+".webp";
  const header = extra => `<header class="solo-head"><a href="./" class="solo-brand"><img src="assets/img/brasao.webp" alt="">Galactic War</a>
    <div class="solo-actions">${extra}<button data-act="howto">Como jogar</button></div></header>`;
  const services = () => `<div class="solo-actions solo-storage">
    ${G.cloud?.isLogged() ? `<button data-act="cloud-pull">Baixar da nuvem · ${esc(G.cloud.getUser() || "conta")}</button>` :
      '<button data-act="acct-login">Entrar ou salvar na nuvem</button>'}
    <button data-act="import">Importar carreira</button>
    ${[1,2,3].some(n=>G.slotInfo(n))?'<button data-act="export-menu">Exportar carreira</button>':""}
    <a href="${G.LINKS.whatsapp}" target="_blank" rel="noopener">WhatsApp do GW ↗</a></div>`;

  // Um espaço ilegível também é ocupado. Nunca substitua os dados sem confirmação.
  function vacant(slot) {
    try { return localStorage.getItem(G.SAVE_PREFIX+slot) === null; } catch { return false; }
  }
  const focusHeading = () => {
    window.scrollTo(0,0);
    root.querySelector("h1")?.focus({preventScroll:true});
  };
  G.startScreen = () => {
    const slots = [1,2,3].map(n=>({n,info:G.slotInfo(n)}));
    const saves = slots.filter(x=>x.info).sort((a,b)=>b.info.savedAt-a.info.savedAt);
    const empty = slots.find(x=>vacant(x.n));
    if (!saves.length && empty) return G.rescue(empty.n);
    document.body.dataset.screen="careers";
    root.innerHTML = `<div class="solo-shell">${header("")}
      <div class="solo-heading"><div class="eyebrow">Campanha solo</div><h1 tabindex="-1">Suas carreiras</h1>
      <p>O progresso fica salvo neste navegador. As carreiras ativas continuam produzindo por até 8 horas enquanto você está fora.</p></div>
      <div class="save-list">${saves.map(({n,info:i},index)=>`<article class="save-row">
        <img src="${portrait(i.race)}" alt="">
        <div><span class="eyebrow">${index===0?"Última carreira · ":""}Espaço ${n}</span>
        <h2>${esc(i.name)}</h2>
        <p>${esc(G.RACES[i.race]?.name || i.race)} · Nível ${Number(i.level)} · ${Number(i.camp)}/${G.campaignTotal()} batalhas</p>
        <small>Tick ${G.fmt(i.tick)} · ${i.paused?"Pausado":i.pending?`+${G.fmt(i.pending)} ticks ao voltar`:"Em andamento"}</small></div>
        <div class="save-controls"><button class="btn ${!index?"primary":""}" data-act="load" data-slot="${n}">Continuar</button>
        <button class="slot-delete" data-act="del" data-slot="${n}" aria-label="Apagar carreira ${esc(i.name)}" title="Apagar carreira">${G.menuIco.trash}</button></div>
        </article>`).join("")}
        ${empty?`<button class="new-save" data-act="new" data-slot="${empty.n}">+ Nova carreira</button>`:"<p>Sem espaço livre. Exporte uma carreira antes de liberar espaço.</p>"}
      </div>${services()}</div>`;
    focusHeading();
  };

  const orders = {
    humanos:"Construa 3 Artemis e colete mais 2 na missão Primeiros caças.",
    daharan:"Construa 3 Isis e 1 Seth. A Seth recolhe os asteroides enquanto as Isis paralisam os caças.",
    rakshasa:"Construa 3 Thor e colete mais 2 na missão Primeiros caças.",
    mech:"Construa 3 Caillech e colete mais 2 na missão Primeiros caças.",
    insecta:"Construa 14 Formigas e colete mais 2 na missão Primeiros caças."
  };
  const choices = race => {
    const [, , first, second] = faces[race];
    const option = (ship, n) => ({
      ship, n, units:race==="daharan"?{[ship]:n, Seth:1}:{[ship]:n},
      role:race==="insecta"?(n>5?"Enxame completo":"Patrulha leve"):
        G.UNIT[ship].alvos.map(code=>G.CLS_LABEL[code]).join(" · ")
    });
    const pair = [option(first,race==="insecta"?16:race==="daharan"?3:5),option(second,race==="daharan"?3:5)];
    return ["daharan","mech","humanos"].includes(race)?pair.reverse():pair;
  };

  // Uma patrulha de treinamento, sem alterar o NPC nem consumir recursos da carreira.
  G.tryRescue = (race, index) => {
    const choice=choices(race)[index];
    const battle=G.combat({race,units:choice.units,label:"Escolta"}, {race:"humanos",units:{Artemis:2},label:"Patrulha"},
      {roids:{metalium:3,carbonum:3,plutonium:1},defScore:10000});
    return {choice,battle,ok:G.operationSuccess(race,battle)};
  };

  G.rescue = slot => {
    if (!vacant(slot)) return G.startScreen();
    document.body.dataset.screen="rescue";
    let race="humanos", name="", settled=false;
    const hasSave=[1,2,3].some(n=>G.slotInfo(n));
    const head=header(hasSave?'<button data-act="title">Carreiras</button>':'');
    function choose(){
      root.innerHTML=`<div class="solo-shell">${head}
      <div class="solo-heading"><div class="eyebrow">Campanha solo &nbsp; / &nbsp; Nova carreira</div>
      <h1 tabindex="-1">Escolha sua raça</h1><p>Uma mineradora pediu socorro no Cinturão de Órion. Quem vai liderar o resgate?</p></div>
      <div class="solo-races" role="group" aria-label="Raças">${G.RACE_KEYS.map(key=>`<button type="button" data-faction="${key}" aria-pressed="${race===key}">
        <img src="${portrait(key)}" alt=""><span><b>${G.RACES[key].name}</b><small>${faces[key][1]}</small></span></button>`).join("")}</div>
      <form class="solo-orders">
        <div class="solo-choice" aria-live="polite"></div>
        <label>Nome do comandante<input id="cname" maxlength="24" placeholder="Comandante" value="${esc(name)}" autocomplete="off"></label>
        <button class="btn primary big" type="submit">Iniciar resgate <span aria-hidden="true" class="solo-arrow"></span></button>
      </form>
      <div class="solo-skip">Frota de treino · Sem custo para o planeta <button data-skip>Pular treino</button></div>
      ${G.measurementBox()}
      ${services()}</div>`;
      const setRace = key => {
        race=key;
        root.querySelectorAll("[data-faction]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.faction===key)));
        root.querySelector(".solo-choice").innerHTML=`<img src="${G.shipFotoUrl(faces[key][2])}" alt=""><div><strong>${G.RACES[key].name}</strong><p>${esc(G.RACES[key].tagline)}</p></div>`;
      };
      setRace(race);
      root.querySelectorAll("[data-faction]").forEach(b=>b.onclick=()=>setRace(b.dataset.faction));
      const remember=()=>{name=root.querySelector("#cname").value.trim()};
      root.querySelector("form").onsubmit=e=>{e.preventDefault();remember();mission()};
      root.querySelector("[data-skip]").onclick=()=>{remember();finish(false)};
      focusHeading();
    }
    function finish(rescued){
      if(settled)return;
      settled=true;
      if(!vacant(slot))return G.showTitle();
      G.newGame(name || "Comandante",race,slot);
      G.S.tutorialDone=true;
      if(rescued){
        G.S.roids.metalium++;
        G.S.flags.rescued=true;
        G.log("Resgate em Órion concluído. Você recuperou um asteroide de Metalium.", "good");
      }
      G.ui.tab="comando"; G.ui.missTrack="principal"; G.ui.chapterOpen={};
      G.checkMissions();
      G.claimMission("p101");
      G.save(); G.showGame(true);
      window.scrollTo(0,0);
    }

    function mission(){
      const opts=choices(race);
      root.innerHTML=`<div class="solo-shell">${head}
        <div class="sortie">
          <div class="solo-heading"><div class="eyebrow">Cinturão de Órion &nbsp; / &nbsp; Treino · ${G.RACES[race].name}</div>
          <h1 tabindex="-1">Salve a mineradora</h1>
          <p>Dois caças Artemis bloqueiam a passagem. ${race==="daharan"?"Paralise os dois e proteja a Seth.":"Escolha a escolta que consegue derrotá-los."}</p></div>
          <div class="battle-stage" aria-hidden="true">
            <span class="stage-label">Sua escolta</span><span class="stage-label">Mineradora</span>
            <img class="miner" src="${G.shipTop("Seth")}" alt="">
            <img class="hostile" src="${G.shipTop("Artemis")}" alt="">
            <img class="hostile wing" src="${G.shipTop("Artemis")}" alt="">
            <div class="squad"></div>
          </div>
          <div class="flight-console" aria-live="polite">
            <div class="squadrons">${opts.map((o,i)=>`<button data-launch="${i}">
              <img src="${G.shipFotoUrl(o.ship)}" alt="">
              <span><b>${o.n} ${o.ship}${race==="daharan"?" + 1 Seth":""}</b><small>${race==="insecta"?o.role:"Alvos · "+o.role}</small></span><span>→</span></button>`).join("")}</div>
            <div class="solo-skip">${race==="insecta"?"Os caças inimigos têm blindagem pesada.":"Confira os alvos de cada nave antes de enviar."} <button data-back>Trocar de raça</button></div>
          </div>
        </div></div>`;
      root.querySelector("[data-back]").onclick=choose;
      const stage=root.querySelector(".battle-stage"), panel=root.querySelector(".flight-console");
      root.querySelectorAll("[data-launch]").forEach(btn=>btn.onclick=()=>{
        const {ok,battle,choice}=G.tryRescue(race,+btn.dataset.launch);
        stage.querySelector(".squad").innerHTML=Array.from({length:Math.min(choice.n,5)},(_,i)=>`<img style="--i:${i}" src="${G.shipTop(choice.ship)}" alt="">`).join("");
        stage.classList.add("engaged",ok?"cleared":"held");
        const lost=G.killedOf(battle,"A");
        const outcome=ok?(battle.official==="atacante"?"Passagem livre":"Patrulha paralisada"):"Bloqueio mantido";
        panel.innerHTML=`<div class="debrief ${ok?"victory":""}">
            <div><div class="eyebrow">${outcome} · Perdas na escolta ${lost}</div>
            <h2 tabindex="-1">${ok?"Resgate concluído":"Tente outra formação"}</h2>
            <p>${ok?"Você recuperou 1 asteroide de Metalium. Sua produção inicial sobe de 750 para 1.000 por tick.":faces[race][4]+" Tente de novo sem custo."}</p></div>
            <button class="btn primary big" data-finish>${ok?"Ir para o planeta →":"Tentar de novo"}</button>
          </div>`;
        panel.querySelector("[data-finish]").onclick=ok?()=>finish(true):mission;
        panel.querySelector("h2").focus({preventScroll:true});
      });
      focusHeading();
    }
    choose();
  };

  G.formationTip = () => {
    if (G.S.camp > 0) return "";
    const race=G.S.race, formation=choices(race).find(o=>o.ship===faces[race][2]);
    return `<aside class="formation"><img src="${G.shipFotoUrl(formation.ship)}" alt="">
      <div><b>Primeira patrulha · ${formation.n} ${formation.ship}${race==="daharan"?" + 1 Seth":""}</b>
      <p>${G.ui.tab==="estaleiro" && !G.mState().claimed.m005 ? orders[race] : faces[race][4]}</p></div></aside>`;
  };
  G.multiplayerPanel = () => {
    if(G.S.camp < 1) return "";
    const done=G.S.camp>=G.campaignTotal();
    if(!done && !G.academyComplete()) return G.academyPanel();
    return `<section class="card mp-invite"><div><div class="eyebrow">Multijogador · Próxima etapa</div>
      <h3>${done?"Leve sua estratégia para o round normal":"Experimente a partida rápida"}</h3>
      <p>${done?"No round normal, planeje com a sua aliança entre os ticks e dispute o ranking da galáxia.":"No RUR, você enfrenta outros jogadores em ritmo acelerado. Depois, jogue o round normal com uma aliança."} Sua carreira solo continua salva aqui.</p></div>
      <div class="solo-actions"><a class="btn primary" data-act="misslink" data-link="${done?"round":"rur"}" href="${esc(G.utm(G.LINKS[done?"round":"rur"],"planeta"))}" target="_blank" rel="noopener">${done?"Ver round normal":"Jogar RUR"} ↗</a>
      <a data-act="misslink" data-link="${done?"rur":"round"}" href="${esc(G.utm(G.LINKS[done?"rur":"round"],"planeta"))}" target="_blank" rel="noopener">${done?"Jogar RUR":"Ver round normal"} ↗</a></div></section>`;
  };
})();
