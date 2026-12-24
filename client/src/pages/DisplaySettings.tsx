import { setLightMaps, useLightMaps } from "../components/MapGuard";
import { api, getToken, IS_RUR, type PlanetView } from "../api";
import { setTheme, useTheme } from "../components/ThemeToggle";
import { createContext, useContext, useEffect, useRef, useState, type CSSProperties } from "react";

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
const reminders = { messages:"Mensagens privadas", ready:"Tecnologias disponíveis" };
const reminderKeys=Object.keys(reminders) as (keyof typeof reminders)[];
const qualities = { low:"Econômica", auto:"Automática", high:"Alta" };
type Alerts = Record<keyof typeof alertLabels,boolean>;
// Cada amostra tem uma variante clara e outra escura para preservar o contraste.
const swatches = {
  accent: {label:"Cor de destaque",values:[
    ["Padrão","#12655e","#ded6bf"],["Azul","#215a9e","#93c9ff"],["Verde","#236532","#95dd93"],
    ["Coral","#a52c40","#ff9e9e"],["Âmbar","#89530a","#ffcc75"],["Violeta","#644198","#c6adff"],
    ["Turquesa","#006778","#73dbe6"],["Rosa","#953577","#f6a9d7"]]},
  tone: {label:"Tom do fundo",values:[
    ["Padrão","#f4f2ec","#101112"],["Neutro","#f2f3f4","#202124"],["Azulado","#ebf2fa","#101b2d"],["Sálvia","#edf4ef","#101f1c"]]},
  navigation: {label:"Barra de navegação",values:[
    ["Padrão","#fffefa","#141516"],["Neutra","#f7f7f8","#242528"],["Azulada","#dce9f7","#132842"],
    ["Sálvia","#daeae3","#17322b"],["Lavanda","#ece5f6","#2b203c"],["Areia","#f2e6ce","#31291e"]]}
};
type Palette=Record<keyof typeof swatches,number>;
const palette:Palette={accent:0,tone:0,navigation:0};
const channels=Object.keys(swatches) as (keyof Palette)[];
function readPalette(raw:Partial<Palette> | undefined){
  const result={...palette};
  for(const key of channels){
    const index=raw?.[key];
    if(typeof index==="number" && Number.isInteger(index) && swatches[key].values[index])result[key]=index;
  }
  return result;
}
export function usePalette(colors:Palette){
  const column=useTheme()==="light"?1:2;
  const style:Record<string,string>={};
  for(const key of channels) if(colors[key]) {
    const color=swatches[key].values[colors[key]][column];
    style[key==="tone"?"--deck-bg":key==="accent"?"--deck-accent":"--choice-navigation"]=color;
  }
  return style as CSSProperties;
}
const layouts = {
  modern: {name:"Moderno", description:"Menu expansível e galerias de imagens."},
  classic: {name:"Clássico", description:"Visual do Museu, moldura metálica e menu numerado."},
  compact: {name:"Compacto", description:"O Clássico anterior, com menu aberto, tabelas e poucas imagens."},
};
type Settings = {
  mode:keyof typeof layouts;
  galaxyList:boolean;
  colors:Palette;
  size:keyof typeof sizes; quality:keyof typeof qualities; alerts:Alerts;
  spacing:keyof typeof spacing; reminders:Record<keyof typeof reminders,boolean>;
};
const defaults:Settings = {
  mode:"modern", galaxyList:false, colors:palette, size:"normal", quality:"auto", spacing:"normal",
  reminders:{messages:true,ready:true},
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
      mode:raw.mode==="classic" || raw.mode==="compact" ? raw.mode : "modern",
      galaxyList:raw.galaxyList===true,
      size:Object.keys(sizes).includes(raw.size) ? raw.size : defaults.size,
      quality:Object.keys(qualities).includes(raw.quality) ? raw.quality : defaults.quality,
      spacing:Object.keys(spacing).includes(raw.spacing) ? raw.spacing : defaults.spacing,
      alerts,reminders,colors:readPalette(raw.colors),
    };
  } catch { return defaults; }
}

export function useDisplaySettings(view?:PlanetView|null){
  const [device,setDevice]=useState(read);
  const [temporary,setTemporary]=useState(false);
  const remote=view?.appearance;
  const owner=view?.planet.id;
  const [sync,setSync]=useState<"saving"|"error"|"saved">();
  const [colors,setColors]=useState(device.colors);
  const account=useRef({owner:"",revision:-1,order:0,initial:false});
  const queue=useRef(Promise.resolve());
  function persist(next:Settings,legacy?:Palette) {
    // A paleta da conta não deve virar a preferência de outro jogador neste navegador.
    try {
      const saved=remote ? {...next,colors:legacy,colorsOwner:legacy ? owner : undefined} : next;
      localStorage.setItem(storageKey,JSON.stringify(saved));
      setTemporary(false);
    }
    catch { setTemporary(true); }
  }
  function save(next:Palette,initial=false) {
    const state=account.current;
    const order=++state.order;
    const token=getToken();
    state.initial=initial;
    setColors(next);
    setSync("saving");
    // Serializa toques rápidos. Uma resposta antiga não desfaz a última escolha.
    queue.current=queue.current.then(async ()=>{
      if (state!==account.current || order!==state.order) return;
      if (getToken()!==token) { setSync("error"); return; }
      try {
        const result=await api.saveColors(next,initial);
        if (state!==account.current || order!==state.order) return;
        state.revision=result.revision;
        setColors(readPalette(result.colors ?? undefined));
        setSync("saved");
      } catch {
        if (state===account.current && order===state.order) setSync("error");
      }
    });
  }
  useEffect(()=>{
    if(!owner || !remote) return;
    if(account.current.owner!==owner) {
      account.current={owner,revision:-1,order:0,initial:false};
      let legacy:Palette|undefined;
      try {
        const raw=JSON.parse(localStorage.getItem(storageKey) || "{}");
        const old=readPalette(raw.colors);
        if(remote.revision===0 && (!raw.colorsOwner || raw.colorsOwner===owner) && channels.some(key=>old[key]!==0))
          legacy=old;
      } catch { /* Sem preferências locais. */ }
      persist(device,legacy);
      if(legacy) {
        account.current.revision=0;
        save(legacy,true);
        return;
      }
    } else if(sync==="saving" || sync==="error") return;
    if(remote.revision<=account.current.revision) return;
    account.current.revision=remote.revision;
    setColors(readPalette(remote.colors ?? undefined));
    setSync("saved");
  },[owner,remote,sync]);
  function update(change:Partial<Settings>){
    if(change.colors && remote) save(change.colors);
    const next={...device,...change};
    setDevice(next);
    persist(next);
  }
  return {settings:remote ? {...device,colors} : device,temporary,update,sync,
    retry:()=>save(colors,account.current.initial)};
}
export const DisplayContext=createContext<ReturnType<typeof useDisplaySettings>>({
  settings:defaults,temporary:false,update:()=>{},sync:undefined,retry:()=>{},
});

export function useLayoutMode(){
  return useContext(DisplayContext).settings.mode;
}

export function opensGalaxyList(settings:Settings){
  return IS_RUR || settings.mode!=="modern" || settings.galaxyList;
}

export function useGalaxyList(){
  return opensGalaxyList(useContext(DisplayContext).settings);
}

export function DisplayPanel({settings,update,sync,retry}:ReturnType<typeof useDisplaySettings>){
  const theme=useTheme();
  const lightMaps=useLightMaps();
  return <>
  <section className="pref-display">
    <div className="pref-choice">
      <div><strong>Modo de exibição</strong>
        <p role="status">{layouts[settings.mode].name} ativo · {layouts[settings.mode].description}</p>
        {settings.mode!=="compact" && <p>Para usar o Clássico anterior, escolha Compacto.</p>}
      </div>
      <div className="layout-options" role="group" aria-label="Modo de exibição">
        {(Object.keys(layouts) as Settings["mode"][]).map(mode=>
          <button key={mode} type="button" aria-pressed={settings.mode===mode} title={layouts[mode].description}
            onClick={()=>update({mode})}>{layouts[mode].name}</button>)}
      </div>
    </div>
  </section>
  <section className="pref-display">
    <header><strong>Temas e cores</strong>
      <button onClick={()=>update({colors:palette})}>Restaurar cores</button>
    </header>
    {sync && <p role="status">{sync==="saving" ? "Salvando cores…" : sync==="error"
      ? <>Não foi possível sincronizar as cores. <button onClick={retry}>Tentar novamente</button></>
      : "Destaque, fundo e navegação ficam salvos na sua conta. O tema claro ou escuro é escolhido em cada aparelho."}</p>}
    <div className="pref-choice"><strong>Tema</strong>
      <div className="theme-options" role="group" aria-label="Tema">
        <button aria-pressed={theme==="light"} onClick={()=>setTheme("light")}>Claro</button>
        <button aria-pressed={theme==="dark"} onClick={()=>setTheme("dark")}>Escuro</button>
      </div>
    </div>
    {channels.map(key=><div className="pref-choice" key={key}>
      <strong>{swatches[key].label}</strong>
      <div className="palette-options" role="group" aria-label={swatches[key].label}>
        {swatches[key].values.map(([label,light,dark],i)=>
          <button key={label} className="color-swatch" title={label} aria-label={label}
            style={{"--sample":theme==="light"?light:dark} as CSSProperties}
            aria-pressed={settings.colors[key]===i}
            onClick={()=>update({colors:{...settings.colors,[key]:i}})}/>)}
      </div>
    </div>)}
  </section>
  <section className="pref-display">
    <header><div><strong>Interface e gráficos</strong>
      <p>As mudanças ficam salvas neste navegador.</p></div>
      <button onClick={()=>update({size:defaults.size,quality:defaults.quality,spacing:defaults.spacing,galaxyList:defaults.galaxyList})}>Restaurar padrão</button>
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
      <div><strong>Ao abrir Galáxia</strong>
        <p>{IS_RUR || settings.mode!=="modern"
          ? (IS_RUR?"No RUR":"No modo "+layouts[settings.mode].name)+" a lista abre primeiro. Os mapas ficam disponíveis nas abas 3D."
          : "Se o navegador travar, escolha a lista. Você poderá abrir o mapa quando quiser."}</p></div>
      {!IS_RUR && settings.mode==="modern" && <div className="theme-options" role="group" aria-label="Ao abrir Galáxia">
        <button type="button" aria-pressed={settings.galaxyList} onClick={()=>update({galaxyList:true})}>Lista do sistema</button>
        <button type="button" aria-pressed={!settings.galaxyList} onClick={()=>update({galaxyList:false})}>Mapa da galáxia</button>
      </div>}
    </div>
    <div className="pref-choice">
      <div><strong>Mapas e rotas</strong>
        <p>O modo leve abre a Galáxia, o Sistema e as rotas sem WebGL. Após uma falha gráfica, ele fica ativo neste navegador até você reativar o WebGL.</p></div>
      <div className="theme-options" role="group" aria-label="Mapas e rotas">
        <button type="button" aria-pressed={!lightMaps} onClick={()=>setLightMaps(false)}>WebGL</button>
        <button type="button" aria-pressed={lightMaps} onClick={()=>setLightMaps(true)}>Modo leve</button>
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
  </section></>;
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
