import { useEffect, useState } from "react";
import { api } from "../api";
import "./cargos.css";
import "./communication.css";

const titles = {cg:"Comandante Geral", mg:"Ministro de Guerra", me:"Ministro de Economia", md:"Ministro de Diplomacia"};
type Office = keyof typeof titles;

export function useSystemOffices() {
  const [people,setPeople] = useState(new Map<string,Office>());
  useEffect(()=>{
    let active = true;
    async function load() {
      const next = new Map<string,Office>();
      try {
        const gov = await api.gov();
        for (const role of Object.keys(titles) as Office[]) {
          const member = gov.members.find(m=>m.id===gov[`${role}Id`]);
          if (member) next.set(member.commander,role);
        }
      } catch { /* Conversas continuam disponíveis sem os cargos. */ }
      if (active) setPeople(next);
    }
    load();
    const timer=setInterval(load,60000);
    return ()=>{active=false; clearInterval(timer);};
  },[]);
  return people;
}

export function OfficeTag({office}:{office?:Office}) {
  if (!office) return null;
  return <span className="comm-office" data-office={office} title={titles[office]+" do seu sistema"}
    aria-label={titles[office]}>{office.toUpperCase()}</span>;
}
