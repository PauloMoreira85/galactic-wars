import { table2010 } from "../../server/src/game/unitTable2010";

// Relatórios e formações recebem só o nome. Usam a mesma classe do Hangar
// no universo principal e no RUR, inclusive em acessos sem subdomínio.
export const SHIP_CLASS: Record<string, string> = Object.fromEntries(
  table2010.map(u => [u.nome, u.classe])
);
// Código da classe de uma nave (ou "" se desconhecida).
export function shipClassOf(name: string): string {
  return SHIP_CLASS[name] ?? "";
}

// "Artemis (Ca)" — nome + classe entre parênteses. Se não achar a classe
// (ex.: nome desconhecido), devolve só o nome.
export function shipLabel(name: string): string {
  const c = SHIP_CLASS[name];
  return c ? `${name} (${c})` : name;
}
