import { useEffect, useRef, type ReactNode } from "react";
import "./welcome.css";

type WelcomeProps = {
  commander: string;
  planet: string;
  coords: string;
  groupUrl: string;
  onDismiss: () => void;
  protectionTicks: number;
  children: ReactNode;
};

export function Welcome({ commander, planet, coords, groupUrl, onDismiss, protectionTicks, children }: WelcomeProps) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    if (typeof dialog.showModal !== "function") {
      dialog.open = true;
      return;
    }
    dialog.showModal();
    return () => dialog.close();
  }, []);

  return <dialog className="gw-welcome" ref={ref} aria-labelledby="welcome-title" onCancel={onDismiss}>
    <header>
      <small>{planet} · {coords}</small>
      <h2 id="welcome-title">Boas-vindas, {commander}!</h2>
      {protectionTicks>0 && <span>Proteção de novato por mais {protectionTicks} {protectionTicks===1?"tick":"ticks"}</span>}
      <button type="button" aria-label="Fechar boas-vindas" onClick={onDismiss}>×</button>
    </header>
    {children}
    <section>
      <h3>Grupo do GW no WhatsApp</h3>
      <p>Apresente seu planeta, tire dúvidas sobre as missões e encontre aliados.</p>
      <a href={groupUrl} target="_blank" rel="noopener noreferrer">Entrar no grupo <span aria-hidden="true">↗</span></a>
    </section>
    <button type="button" onClick={onDismiss}>Explorar meu planeta</button>
  </dialog>;
}
