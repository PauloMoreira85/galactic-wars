import * as THREE from "three";

// Cada slot vira uma ÓRBITA real: raio crescente bem espaçado + velocidade e
// fase próprias. Órbitas ligeiramente inclinadas em Y pra dar profundidade 3D.
const BASE_R = 9;
const R_STEP = 3.4;
interface Orbit { radius: number; speed: number; phase: number; tilt: number; size: number; }
export function orbitFor(slot: number): Orbit {
  return {
    radius: BASE_R + (slot - 1) * R_STEP,
    speed: 0.035 * (BASE_R / (BASE_R + (slot - 1) * R_STEP)) ** 1.5,              // mais longe = mais devagar
    phase: (slot * 2.3) % (Math.PI * 2),
    tilt: ((slot % 3) - 1) * 0.07,           // leve inclinação por anel
    size: 0.52 + (slot % 3) * 0.1,           // planetas pequenos, variados
  };
}
export function orbitPoint(o: Orbit, ang: number): THREE.Vector3 {
  const x = Math.cos(ang) * o.radius;
  const z = Math.sin(ang) * o.radius;
  return new THREE.Vector3(x, Math.sin(ang) * o.tilt * o.radius, z);
}
