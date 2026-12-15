import type { Planet, Prisma } from "@prisma/client";
import { allianceMateIds } from "./alliance.js";
import { ATTACK_RANGE_MIN_PCT, isProtected, NEWBIE_PROTECTION_TICKS } from "./constants.js";
import { galaxyId, type Coords } from "./geo.js";
import { treatyInForce } from "./governance.js";

type Participant = Pick<Planet, "id" | "galaxy" | "system" | "slot" | "createdTick" | "shieldUntilTick" | "onVacation" | "pendingDeleteTick">;
const coord = (p: Coords) => [p.galaxy,p.system,p.slot].join(":");

// Carrega as condições uma vez por ranking. No envio, relê dentro da transação.
export async function attackRange(db: Prisma.TransactionClient, me: Participant, score: number, tick: number) {
  const home = galaxyId(me.galaxy, me.system);
  const [mates, treaties, defenses, lock] = await Promise.all([
    allianceMateIds(me.id, db),
    db.galaxyTreaty.findMany({
      where: { status: "active", OR: [{ galaxyA: home }, { galaxyB: home }] },
      select: { galaxyA: true, galaxyB: true, status: true, startTick: true, endTick: true },
    }),
    db.fleet.findMany({
      where: { ownerPlanetId: me.id, mission: "transport", status: { in: ["scheduled", "outbound", "engaged", "garrison"] } },
      select: { targetGalaxy: true, targetSystem: true, targetSlot: true },
    }),
    db.planetEffect.findFirst({ where: { planetId: me.id, kind: "fleetlock", expiresTick: { gt: tick } }, select: { expiresTick: true } }),
  ]);
  const allies = new Set(mates);
  const partners = new Set(treaties.filter(t => treatyInForce(t, tick)).map(t => t.galaxyA === home ? t.galaxyB : t.galaxyA));
  const defending = new Set(defenses.map(f => [f.targetGalaxy,f.targetSystem,f.targetSlot].join(":")));
  const minimum = Math.ceil(score * ATTACK_RANGE_MIN_PCT / 100);

  function block(target: Participant, targetScore: number): string | null {
    if (target.id === me.id) return "Seu planeta";
    if (me.pendingDeleteTick) return "Exclusão em andamento";
    if (me.onVacation) return "Você está de férias";
    if (lock) return "Isolamento militar por mais " + (lock.expiresTick - tick) + "t";
    if (target.pendingDeleteTick) return "Aguardando exclusão";
    if (target.onVacation) return "Em férias";
    if (defending.has(coord(target))) return "Você já defende este planeta";
    if (target.galaxy === me.galaxy && target.system === me.system) return "Mesmo sistema";
    if (allies.has(target.id)) return "Mesma aliança";
    if (partners.has(galaxyId(target.galaxy,target.system))) return "Pacto de não agressão";
    if (tick < NEWBIE_PROTECTION_TICKS) return "Proteção inicial até o tick " + NEWBIE_PROTECTION_TICKS;
    if (isProtected(me, tick)) return "Sua proteção está ativa";
    if (isProtected(target, tick)) return "Alvo protegido";
    if (targetScore < minimum) return "Abaixo de " + ATTACK_RANGE_MIN_PCT + "%";
    return null;
  }
  return { allies, block, minimum, percent: ATTACK_RANGE_MIN_PCT };
}
