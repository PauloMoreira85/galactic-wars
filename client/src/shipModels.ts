import { SHIP_CLASS } from "./shipClass";

// Os 60 modelos acompanham os nomes do inventário nos dois universos.
// Só o modelo escolhido ou usado em uma formação é carregado.
export const shipModels = new Map(Object.keys(SHIP_CLASS).map(name => [
  name, name.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase()
]));
