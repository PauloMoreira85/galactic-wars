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
const spacing = { tight:"Reduzido", normal:"Padrão", roomy:"Amplo" };
const reminders = { messages:"Mensagens privadas", news:"Notícias do planeta", ready:"Tecnologias disponíveis" };
const reminderKeys=Object.keys(reminders) as (keyof typeof reminders)[];
const qualities = { low:"Econômica", auto:"Automática", high:"Alta" };
type Alerts = Record<keyof typeof alertLabels,boolean>;
type Settings = {
  size:keyof typeof sizes; quality:keyof typeof qualities; alerts:Alerts;
  spacing:keyof typeof spacing; reminders:Record<keyof typeof reminders,boolean>;
};
const defaults:Settings = {
  size:"normal", quality:"auto", spacing:"normal",
  reminders:{messages:true,news:true,ready:true},
  alerts:{trafego:true,frotas:true,recursos:true,missoes:true,tecnologia:true,intel:true},
};
const storageKey="gw-display-v1";
function read():Settings {
  try {
    const raw = JSON.parse(localStorage.getItem(storageKey) || "{}");
    const alerts = {...defaults.alerts};
    const reminders = {...defaults.reminders};
    for (const key of reminderKeys) if (raw.reminders?.[key]===false) reminders[key]=false;
    for (const key of alertKeys) if (raw.alerts?.[key]===false) alerts[key]=false;
    return {
      size:Object.keys(sizes).includes(raw.size) ? raw.size : defaults.size,
      quality:Object.keys(qualities).includes(raw.quality) ? raw.quality : defaults.quality,
      spacing:Object.keys(spacing).includes(raw.spacing) ? raw.spacing : defaults.spacing,
      alerts,reminders,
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
      <button onClick={()=>update({size:defaults.size,quality:defaults.quality,spacing:defaults.spacing})}>Restaurar padrão</button>
    </header>
    <div className="pref-choice">
      <div><strong>Tamanho da interface</strong>
        <p>No computador, ajuste o tamanho dos textos, ícones e botões.</p></div>
      <div role="group" aria-label="Tamanho da interface">
        {(Object.keys(sizes) as Settings["size"][]).map(size=>
          <button key={size} aria-pressed={settings.size===size} onClick={()=>update({size})}>{sizes[size]}</button>)}
      </div>
    </div>
    <div className="pref-choice">
      <div><strong>Espaçamento</strong>
        <p>No computador, ajuste o espaço entre itens do menu, recursos e linhas das tabelas sem mudar a fonte.</p></div>
      <div role="group" aria-label="Espaçamento">
        {(Object.keys(spacing) as Settings["spacing"][]).map(value=>
          <button key={value} aria-pressed={settings.spacing===value} onClick={()=>update({spacing:value})}>{spacing[value]}</button>)}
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

export function BellPanel({settings,update}:ReturnType<typeof useDisplaySettings>){
  const {alerts}=settings;
  const count=alertKeys.filter(key=>alerts[key]).length;
  return <>
  <section>
    <header><div><strong>Sino do jogo · {count} de {alertKeys.length}</strong>
      <p>Estes avisos também aparecem na Central de Comando. O radar e as notificações push são independentes.</p></div>
      <div className="pref-buttons" role="group" aria-label="Atalhos do sino">
        <button aria-pressed={count===1 && alerts.trafego} onClick={()=>update({
          alerts:{trafego:true,frotas:false,recursos:false,missoes:false,tecnologia:false,intel:false}
        })}>Só ataques</button>
        <button aria-pressed={count===alertKeys.length} onClick={()=>update({alerts:defaults.alerts})}>Ativar todos</button>
      </div>
    </header>
    <div className="pref-alerts">
      {alertKeys.map(key=><label key={key}>{alertLabels[key]}
        <input type="checkbox" role="switch" checked={alerts[key]}
          onChange={e=>update({alerts:{...alerts,[key]:e.target.checked}})}/>
      </label>)}
    </div>
  </section>
  <section>
    <header><div><strong>Lembretes da Central de Comando</strong>
      <p>Escolha o que aparece acima do planeta neste navegador, além dos avisos do sino e das sabotagens ativas.</p></div>
    </header>
    <div className="pref-alerts">
      {reminderKeys.map(key=><label key={key}>{reminders[key]}
        <input type="checkbox" role="switch" checked={settings.reminders[key]}
          onChange={e=>update({reminders:{...settings.reminders,[key]:e.target.checked}})}/>
      </label>)}
    </div>
  </section>
  </>;
}
