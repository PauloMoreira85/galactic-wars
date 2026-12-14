import { useEffect, useRef } from "react";
import "./welcome.css";

type WelcomeProps = {
  commander: string;
  planet: string;
  coords: string;
  groupUrl: string;
  onDismiss: () => void;
  onMissions: () => void;
};

export function Welcome({ commander, planet, coords, groupUrl, onDismiss, onMissions }: WelcomeProps) {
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
      <button type="button" aria-label="Fechar boas-vindas" onClick={onDismiss}>×</button>
    </header>
    <section>
      <h3>Sua primeira missão</h3>
      <p>Construa a Fundição de Metalium para começar a produzir recursos. Em Missões, você encontra o caminho para cada tarefa e recebe recompensas ao concluí-la.</p>
      <button type="button" onClick={onMissions}>Ver missões <span aria-hidden="true">→</span></button>
    </section>
    <section>
      <h3>Grupo do GW no WhatsApp</h3>
      <p>Apresente seu planeta, tire dúvidas com outros comandantes e encontre aliados.</p>
      <a href={groupUrl} target="_blank" rel="noopener noreferrer">Entrar no grupo <span aria-hidden="true">↗</span></a>
    </section>
    <button type="button" onClick={onDismiss}>Explorar meu planeta</button>
  </dialog>;
}
