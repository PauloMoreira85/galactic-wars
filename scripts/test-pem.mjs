// node --import tsx scripts/test-pem.mjs
// O catálogo é selecionado durante o import. Cada processo testa uma tabela.
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {fileURLToPath} from "node:url";

const mode = process.argv[2];
if (!mode) {
  for (const table of ["2010", "principal"]) {
    execFileSync(process.execPath, ["--import", "tsx", fileURLToPath(import.meta.url), table], {
      stdio: "inherit",
      env: {...process.env, RUR_PREFILL: String(table === "2010"),
        RUR_UNIT_TABLE: table === "2010" ? "2010" : "", SHIP_COST_REBALANCE_F: table === "2010" ? "0" : "0.5"},
    });
  }
  process.exit(0);
}

const {simulateCombat} = await import("../server/src/game/combat.ts");
const {UNIT_TABLE, useRur2010} = await import("../server/src/game/unitTable.ts");
assert.equal(useRur2010, mode === "2010");

if (useRur2010) {
  const hela = simulateCombat({Hela: 1}, {"Osíris": 10}, 3);
  assert.deepEqual(hela.ticks.map(t => t.raidCapacity), [0, 0, 0], "Hela sob PEM por três ticks");
  assert.deepEqual(hela.ticks.map(t => t.aPemShips), [1, 1, 1]);
  assert.equal(hela.finalAttacker.Hela, 1, "PEM não destrói a nave");
  // 1 Osíris × 3 × 18% = 0,54. Uma fração real continua arredondada para baixo.
  assert.equal(simulateCombat({Hela: 1}, {"Osíris": 1}, 1).ticks[0].raidCapacity, 1);
  // Rateio na mesma classe e PEM no lado atacante.
  const mixed = {Hela: 57, Smertrios: 29};
  const pem = {"Osíris": 500};
  assert.equal(simulateCombat(mixed, pem, 1).ticks[0].raidCapacity, 0);
  assert.equal(simulateCombat(pem, mixed, 1).ticks[0].dPemShips, 86);
}

let cases = 0;
for (const u of UNIT_TABLE.filter(u => u.roider)) {
  const p = UNIT_TABLE.find(p => p.tipo === "PEM" && p.alvos.includes(u.classe));
  assert.ok(p, u.nome);
  for (let n = 1; n <= 300; n++) {
    // Uma bateria suficiente e outra com uma nave a menos. O oráculo usa
    // percentuais inteiros para não reproduzir a imprecisão do motor.
    const per = p.qarm * (100 - u.rp);
    const enough = Math.ceil(100 * n / per);
    for (const count of [enough, enough - 1]) {
      if (count < 1) continue;
      const tick = simulateCombat({[u.nome]: n}, {[p.nome]: count}, 1).ticks[0];
      const par = Math.min(n, Math.floor(count * per / 100));
      const label = `${n} ${u.nome} × ${count} ${p.nome}`;
      assert.equal(tick.aPemShips, par, label);
      assert.equal(tick.raidCapacity, (n - par) * u.qarm, label);
      cases++;
    }
  }
}
console.log(mode, cases, "casos de limite do PEM OK");
