// Limites: cooldown por player, máximo por player por hora e máximo global por minuto.

export interface LimitResult {
  ok: boolean;
  reason?: "cooldown" | "player_hour" | "global_minute";
  waitMs?: number;
}

export class RateLimiter {
  playerCooldownMs: number;
  playerMaxPerHour: number;
  globalMaxPerMinute: number;
  now: () => number;
  players = new Map<string, number[]>();
  global: number[] = [];

  constructor({ playerCooldownMs = 20000, playerMaxPerHour = 10, globalMaxPerMinute = 6, now = () => Date.now() } = {}) {
    this.playerCooldownMs = playerCooldownMs;
    this.playerMaxPerHour = playerMaxPerHour;
    this.globalMaxPerMinute = globalMaxPerMinute;
    this.now = now;
  }

  private prune(arr: number[], windowMs: number, t: number) {
    while (arr.length && t - arr[0] > windowMs) arr.shift();
  }

  check(playerKey: string): LimitResult {
    const t = this.now();
    const key = String(playerKey).toLowerCase();
    const arr = this.players.get(key) || [];
    this.prune(arr, 3600_000, t);
    this.prune(this.global, 60_000, t);
    const last = arr[arr.length - 1];
    if (last != null && t - last < this.playerCooldownMs) {
      return { ok: false, reason: "cooldown", waitMs: this.playerCooldownMs - (t - last) };
    }
    if (arr.length >= this.playerMaxPerHour) return { ok: false, reason: "player_hour" };
    if (this.global.length >= this.globalMaxPerMinute) return { ok: false, reason: "global_minute" };
    return { ok: true };
  }

  take(playerKey: string): LimitResult {
    const r = this.check(playerKey);
    if (!r.ok) return r;
    const t = this.now();
    const key = String(playerKey).toLowerCase();
    const arr = this.players.get(key) || [];
    arr.push(t);
    this.players.set(key, arr);
    this.global.push(t);
    return r;
  }
}
