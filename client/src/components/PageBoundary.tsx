import { Component, Suspense, type ReactNode } from "react";

const restoreKey="gw-recover-section";

export function pendingSection(){
  try {
    const saved=JSON.parse(sessionStorage.getItem(restoreKey) || "null");
    if(saved && saved.path===location.pathname && Date.now()-saved.at<60000)
      return saved.section as string;
  }catch{ /* Navegação privada sem armazenamento. */ }
}

// Uma aba aberta antes do deploy pode pedir um módulo que já saiu do servidor.
// Só recarrega automaticamente se o HTML confirmar outra versão do aplicativo.
async function staleBuild(){
  const selector='script[type="module"][src*="/assets/"]';
  const current=document.querySelector(selector)?.getAttribute("src");
  if(!current || !navigator.onLine)return false;
  const response=await fetch(location.pathname,{cache:"no-store"});
  if(!response.ok || !response.headers.get("content-type")?.includes("text/html"))return false;
  const html=await response.text();
  const next=html.match(/<script\b[^>]*\bsrc=["'](\/assets\/[^"']+\.js)["']/i)?.[1];
  return !!next && next!==current;
}

function PageContent({render}:{render:()=>ReactNode}){return <>{render()}</>;}

type Props={section?:string; title:string; renderPage:()=>ReactNode};
export class PageBoundary extends Component<Props> {
  state={failed:false,module:false,code:""};
  private revision=0;
  componentWillUnmount(){this.revision++;}
  static getDerivedStateFromError(error:unknown){
    const message=error instanceof Error?error.message:String(error);
    const module=/dynamically imported module|importing a module script|loading chunk|preload CSS|module script failed/i.test(message);
    const code=module?"MODULO":message.match(/Minified React error #(\d+)/)?.[1] ||
      (error instanceof Error?error.name:"RENDER");
    return {failed:true,module,code};
  }
  componentDidCatch(error:Error){
    console.error("Falha de navegação",this.props.section,error);
    if(!this.state.module)return;
    const revision=++this.revision;
    void staleBuild().then(changed=>{
      if(!changed || revision!==this.revision || !this.state.failed)return;
      const last=Number(sessionStorage.getItem("gw-last-build-reload"));
      if(Date.now()-last<60000)return;
      sessionStorage.setItem("gw-last-build-reload",String(Date.now()));
      this.reload();
    }).catch(()=>{/* Sem rede ou armazenamento, o menu continua disponível. */});
  }
  private reload=()=>{
    try{
      if(this.props.section)sessionStorage.setItem(restoreKey,JSON.stringify({
        section:this.props.section,path:location.pathname,at:Date.now()
      }));
    }catch{}
    location.reload();
  };
  render(){
    if(!this.state.failed)return <Suspense fallback={<p role="status">Carregando {this.props.title}…</p>}>
      <PageContent render={this.props.renderPage}/>
    </Suspense>;
    return <section role="alert" style={{padding:24}}>
      <strong>Não foi possível abrir {this.props.title}.</strong>
      <p>{this.state.module?"Falha ao carregar um arquivo do jogo. ":""}
        {this.props.section && "Você pode abrir outra página pelo menu."}</p>
      {!this.state.module && <button onClick={()=>this.setState({failed:false})}>Tentar novamente</button>}
      <button onClick={this.reload}>Recarregar</button>
      <p><small>Diagnóstico · {this.props.section || "início"} · {this.state.code}</small></p>
    </section>;
  }
}
