// Mapa nome da nave -> código da classe (Ca/Co/Fr/De/Cr/Na), derivado da tabela
// oficial do servidor (unitTable.ts). As 60 naves das 5 raças são fixas.
// Usado pra mostrar a classe junto do nome em todo canto: "Artemis (Ca)".
export const SHIP_CLASS: Record<string, string> = {
  Artemis: "Ca", Perseu: "Co", Ares: "Co", "Deméter": "Fr", Vulcano: "Fr", Hera: "Fr", Tanatos: "De", Netuno: "De", Hermes: "Cr", Apolo: "Cr", Hercules: "Na", Zeus: "Na",
  "Osíris": "Ca", Isis: "Ca", "Hórus": "Co", Geb: "Co", Seth: "Fr", Bastet: "Fr", Nut: "De", Sekmet: "Cr", "Anúbis": "Cr", Thoth: "Cr", "Néftis": "Na", "Amon-Rá": "Na",
  Thor: "Ca", Njord: "Ca", Heimdall: "Ca", Attila: "Co", Hela: "Co", Fenrir: "Co", Loki: "Fr", Freya: "Fr", Vidar: "De", Baldur: "De", Tyr: "Cr", Odin: "Na",
  Caillech: "Ca", Cerridwen: "Ca", Gwynn: "Co", Badb: "Co", Smertrios: "Fr", Lugh: "Fr", Morrigan: "Fr", Fea: "De", Macha: "De", Scathach: "Cr", Danu: "Na", Cernunnos: "Na",
  Formiga: "Ca", Abelha: "Ca", Vespa: "Ca", Mosca: "Co", Besouro: "Co", Mosquito: "Co", Aranha: "Fr", "Louva-a-Deus": "Cr", "Escorpião": "Cr", Cupim: "De", Gafanhoto: "Cr", Rainha: "Na",
};

// O RUR é servido no subdomínio próprio. As classes também aparecem em
// relatórios e formações que recebem só os nomes, sem o catálogo completo.
if (typeof window !== "undefined" && window.location.hostname.startsWith("rur.")) {
  Object.assign(SHIP_CLASS, {
    Hercules:"Ca", "Néftis":"De", Fenrir:"Fr", Loki:"De", Freya:"Cr",
    Smertrios:"Co", Danu:"De", Macha:"Cr", Besouro:"Fr", Mosquito:"Fr",
  });
}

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
