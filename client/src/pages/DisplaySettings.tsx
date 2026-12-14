import { createContext, useState } from "react";

export const alertLabels = {
  trafego:"Ataques ao meu planeta",
  frotas:"Chegadas e retornos de frotas",
  recursos:"Estoques a partir de 90%",
  missoes:"Missões concluídas",
  tecnologia:"Pesquisas e construções",
  intel:"Treinamento de agentes",
};
export const alertKeys = Object.keys(alertLabels) as (keyof typeof alertLabels)[];
const sizes = { compact:"Compacta", normal:"Padrão", large:"Ampliada" };
const qualities = { low:"Econômica", auto:"Automática", high:"Alta" };
type Alerts = Record<keyof typeof alertLabels,boolean>;
type Settings = {size:keyof typeof sizes; quality:keyof typeof qualities; alerts:Alerts};
const defaults:Settings = {
  size:"normal", quality:"auto",
  alerts:{trafego:true,frotas:true,recursos:true,missoes:true,tecnologia:true,intel:true},
};
const storageKey="gw-display-v1";
function read():Settings {
  try {
    const raw = JSON.parse(localStorage.getItem(storageKey) || "{}");
    const alerts = {...defaults.alerts};
    for (const key of alertKeys) if (raw.alerts?.[key]===false) alerts[key]=false;
    return {
      size:Object.keys(sizes).includes(raw.size) ? raw.size : defaults.size,
      quality:Object.keys(qualities).includes(raw.quality) ? raw.quality : defaults.quality,
      alerts,
    };
  } catch { return defaults; }
}

export function useDisplaySettings(){
  const [settings,setSettings]=useState(read);
  const [temporary,setTemporary]=useState(false);
  function update(change:Partial<Settings>){
    const next={...settings,...change};
    setSettings(next);
    try { localStorage.setItem(storageKey,JSON.stringify(next)); setTemporary(false); }
    catch { setTemporary(true); }
  }
  return {settings,temporary,update};
}
export const DisplayContext=createContext<ReturnType<typeof useDisplaySettings>>({
  settings:defaults,temporary:false,update:()=>{},
});

export function DisplayPanel({settings,update}:ReturnType<typeof useDisplaySettings>){
  return <section className="pref-display">
    <header><div><strong>Interface e gráficos</strong>
      <p>As mudanças ficam salvas neste navegador.</p></div>
      <button onClick={()=>update({size:defaults.size,quality:defaults.quality})}>Restaurar padrão</button>
    </header>
    <div className="pref-choice">
      <div><strong>Tamanho da interface</strong>
        <p>Em telas acima de 760 px, ajuste menus, textos e botões.</p></div>
      <div role="group" aria-label="Tamanho da interface">
        {(Object.keys(sizes) as Settings["size"][]).map(size=>
          <button key={size} aria-pressed={settings.size===size} onClick={()=>update({size})}>{sizes[size]}</button>)}
      </div>
    </div>
    <div className="pref-choice">
      <div><strong>Resolução 3D</strong>
        <p>{settings.quality==="low" ? "Reduz o esforço da placa de vídeo em mapas, planetas e naves." :
          settings.quality==="high" ? "Usa o dobro da resolução em cada eixo. Pode reduzir a fluidez." :
          "O jogo ajusta a resolução de acordo com a tela e a cena."}</p></div>
      <div role="group" aria-label="Resolução 3D">
        {(Object.keys(qualities) as Settings["quality"][]).map(quality=>
          <button key={quality} aria-pressed={settings.quality===quality} onClick={()=>update({quality})}>{qualities[quality]}</button>)}
      </div>
    </div>
  </section>;
}

export function BellPanel({settings:{alerts},update}:ReturnType<typeof useDisplaySettings>){
  return <section>
    <header><div><strong>Sino do jogo</strong>
      <p>Escolha os avisos pessoais que aparecem no sino deste navegador. O radar e as Notícias continuam ativos.</p></div>
      <button onClick={()=>update({alerts:defaults.alerts})}>Ativar todos</button>
    </header>
    <div className="pref-alerts">
      {alertKeys.map(key=><label key={key}>{alertLabels[key]}
        <input type="checkbox" role="switch" checked={alerts[key]}
          onChange={e=>update({alerts:{...alerts,[key]:e.target.checked}})}/>
      </label>)}
    </div>
  </section>;
}
