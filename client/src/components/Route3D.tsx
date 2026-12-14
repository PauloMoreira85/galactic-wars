import { lazy, Suspense, useRef, useState } from "react";
import { CoordLink } from "./CoordLink";
import "./voyage.css";

const Voyage = lazy(() => import("./Voyage"));

export interface RouteProps {
  from: string;
  to: string;
  attack: boolean;
  label: string;
  models?: string[];
  units?: Record<string, number>;
  count?: number;
  returning?: boolean;
  missionInfo?: string;
}

export function Route3D(props: RouteProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const route = props.returning ? { ...props, from: props.to, to: props.from } : props;
  if (![route.from, route.to].every(c => /^\d+:\d+:\d+$/.test(c)) || route.count === 0 || route.from === route.to) return null;
  return <>
    <button type="button" className="route-open" onClick={() => { setOpen(true); dialog.current?.showModal(); }}>Rota 3D</button>
    <dialog className="route-dialog" ref={dialog} onClose={() => setOpen(false)} aria-label="Rota da frota">
      <form method="dialog"><button autoFocus>Fechar</button></form>
      <strong style={{ color: route.returning ? "#83ceff" : route.attack ? "#ff8f78" : "#69f0c7" }}>
        {route.returning ? "Retorno" : route.attack ? "Ataque" : "Defesa"}
      </strong> · {route.label}
      <div className="voyage-info">
        <span><CoordLink c={route.from} focus3D /> → <CoordLink c={route.to} focus3D /></span>
        {route.count != null && <span>{route.count.toLocaleString("pt-BR")} {route.count===1?"nave":"naves"}</span>}
        {route.missionInfo && <b>{route.missionInfo}</b>}
      </div>
      {open && <Suspense fallback={<p>Carregando rota…</p>}><Voyage {...route} /></Suspense>}
      <small>Simulação em tempo acelerado · formação e distâncias ilustrativas</small>
    </dialog>
  </>;
}
