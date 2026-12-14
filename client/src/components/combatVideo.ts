// Escolhe qual vídeo de combate exibir no relatório, a partir do resultado.
// Biblioteca em /art/videos/: win-<atacante>-vs-<defensor>.mp4,
// lose-<defensor>-by-<atacante>.mp4. Raças: humanos/daharan/rakshasa/c-mech/insecta.

// Normaliza o nome/raça que vem do servidor (ex: "c-Mech", "Humanos") para a
// key usada no nome do arquivo.
function raceKey(raw?: string): string | null {
  if (!raw) return null;
  const s = raw.toLowerCase();
  if (s.includes("mech")) return "c-mech";
  if (s.includes("human")) return "humanos";
  if (s.includes("dahar")) return "daharan";
  if (s.includes("raksha")) return "rakshasa";
  if (s.includes("insect")) return "insecta";
  return null;
}

// Chamado apenas para vitórias confirmadas pelo resumo do tick.
export function pickCombatVideo(iAmAtk:boolean, atkRace?:string, defRace?:string):string|null {
  const atk=raceKey(atkRace);
  const def=raceKey(defRace);
  if(!atk || !def) return null;
  return `/art/videos/win-${iAmAtk ? atk : def}-vs-${iAmAtk ? def : atk}.mp4`;
}
