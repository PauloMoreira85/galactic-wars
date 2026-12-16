// ===== Conta e save na nuvem (conta única do Galactic War) =====
// A campanha começa e roda LOCAL (localStorage). Só pede conta quando o jogador
// quer SALVAR/continuar em qualquer aparelho. A mesma conta serve o round normal
// e o RUR (autoridade de contas = o servidor do round normal).
window.G = window.G || {};

G.cloud = (() => {
  // Em produção a campanha é servida junto do site; aponta pro backend do app.
  // Em teste local, dá pra sobrescrever com window.GW_API antes de carregar.
  const API = (typeof window !== "undefined" && window.GW_API) || "https://galacticwar.com.br/api";
  const TOKEN_KEY = "gw_conta_token";
  const USER_KEY = "gw_conta_user";

  const getToken = () => { try { return localStorage.getItem(TOKEN_KEY); } catch { return null; } };
  const getUser = () => { try { return localStorage.getItem(USER_KEY); } catch { return null; } };
  const setSession = (token, username) => {
    try { localStorage.setItem(TOKEN_KEY, token); if (username) localStorage.setItem(USER_KEY, username); } catch {}
  };
  let checkedToken=null;
  const clear = () => { checkedToken=null; try { localStorage.removeItem(TOKEN_KEY); localStorage.removeItem(USER_KEY); } catch {} };
  const isLogged = () => !!getToken();

  async function req(path, { method = "GET", body, auth = false, token = null } = {}) {
    const headers = { "Content-Type": "application/json" };
    if (auth) { const t = token || getToken(); if (t) headers.Authorization = `Bearer ${t}`; }
    const res = await fetch(API + path, { method, headers, body: body ? JSON.stringify(body) : undefined });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `Erro ${res.status}`);
    return data;
  }

  // Cria conta pura (sem raça → não entra em round, só identidade).
  async function register({ fullName, email, whatsapp, username, password }) {
    const r = await req("/auth/register", { method: "POST", body: { fullName, email, whatsapp, username, password } });
    setSession(r.token, r.username);
    return r;
  }
  async function login({ login, password }) {
    const r = await req("/auth/login", { method: "POST", body: { login, password } });
    // O login dentro da partida ativa o salvamento automático. Confira
    // os três espaços antes de vincular a conta a este dispositivo.
    if (G.S) await checkSlots(r.token);
    setSession(r.token, r.username);
    return r;
  }

  async function checkSlots(token=getToken()) {
    checkedToken=null;
    const r=await req("/campaign/load",{auth:true,token});
    if (!r.data) { checkedToken=token; return; }
    const local=collectLocalSlots();
    for (const [id,raw] of Object.entries(JSON.parse(r.data).slots||{})) {
      if (!raw) continue;
      const here=local[id] && JSON.parse(local[id]), there=JSON.parse(raw);
      if (!here || here.tick<there.tick || here.createdAt!==there.createdAt) {
        throw Error("Há outra versão salva na nuvem. Entre pelo menu inicial e confira as carreiras antes de sincronizar.");
      }
    }
    checkedToken=token;
  }

  // Junta todos os espaços locais num objeto { slot: saveJSON }.
  function collectLocalSlots() {
    const out = {};
    for (let n = 1; n <= 3; n++) {
      try { const raw = localStorage.getItem(G.SAVE_PREFIX + n); if (raw) out[n] = raw; } catch {}
    }
    return out;
  }
  // Grava os espaços locais a partir de um objeto { slot: saveJSON }.
  function writeLocalSlots(slots) {
    if (!slots || typeof slots !== "object") return;
    for (const n of Object.keys(slots)) {
      try { if (slots[n]) localStorage.setItem(G.SAVE_PREFIX + n, slots[n]); } catch {}
    }
  }

  async function cloudSave() {
    const token=getToken();
    if (!token) return;
    if (checkedToken!==token) await checkSlots(token);
    if (getToken()!==token) return;
    const payload = JSON.stringify({ v: 1, slots: collectLocalSlots() });
    await req("/campaign/save", { method: "POST", auth: true, body: { data: payload } });
  }
  async function cloudLoad() {
    if (!isLogged()) return null;
    const r = await req("/campaign/load", { auth: true });
    if (!r || !r.data) return null;
    try { return { parsed: JSON.parse(r.data), updatedAt: r.updatedAt }; } catch { return null; }
  }

  // Debounce do save na nuvem (chamado junto do G.save local).
  let _t = null;
  function scheduleCloudSave() {
    if (!isLogged()) return;
    clearTimeout(_t);
    _t = setTimeout(() => { cloudSave().catch((e) => console.warn("[cloud] save falhou:", e.message)); }, 1500);
  }

  return { API, getToken, getUser, isLogged, clear, register, login, checkSlots, cloudSave, cloudLoad, scheduleCloudSave, collectLocalSlots, writeLocalSlots, req };
})();

// Hook: todo save local também agenda um save na nuvem (se logado).
(() => {
  const base = G.save;
  G.save = function () { const r = base.apply(this, arguments); try { G.cloud.scheduleCloudSave(); } catch {} return r; };
})();

// ---------- Modal de conta (Entrar / Criar) ----------
// mode: "login" | "register". onDone(): callback após autenticar com sucesso.
G.openAccountModal = (onDone) => {
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  let mode = "register";
  const render = () => {
    const isReg = mode === "register";
    const m = G.modal(`<div class="acct-modal">
      <h2>${isReg ? "Criar conta" : "Entrar"}</h2>
      <p class="muted small">Uma conta só pro Galactic War: serve pra <b>salvar e continuar</b> a campanha em qualquer aparelho — e a mesma vale no round clássico e no RUR.</p>
      <div class="row" style="gap:6px;margin:8px 0">
        <button class="btn small ${isReg ? "primary" : "ghost"}" data-am="reg">Criar conta</button>
        <button class="btn small ${isReg ? "ghost" : "primary"}" data-am="log">Já tenho conta</button>
      </div>
      <div class="acct-form">
        ${isReg ? `
          <label>Nome completo<input id="am-name" type="text" autocomplete="name" placeholder="Seu nome"></label>
          <label>E-mail<input id="am-email" type="email" autocomplete="email" placeholder="voce@email.com"></label>
          <label>WhatsApp<input id="am-wa" type="tel" autocomplete="tel" placeholder="(11) 99999-9999"></label>
          <label>Usuário<input id="am-user" type="text" autocomplete="username" placeholder="nome de comandante"></label>
          <label>Senha<input id="am-pass" type="password" autocomplete="new-password" placeholder="mín. 6 caracteres"></label>
        ` : `
          <label>E-mail ou usuário<input id="am-login" type="text" autocomplete="username" placeholder="voce@email.com"></label>
          <label>Senha<input id="am-pass" type="password" autocomplete="current-password" placeholder="sua senha"></label>
        `}
      </div>
      <p class="acct-err bad" id="am-err" hidden></p>
      <div class="row right"><button class="btn ghost" data-act="close">Cancelar</button>
        <button class="btn primary" id="am-go">${isReg ? "Criar e salvar" : "Entrar"}</button></div>
    </div>`, "acct");

    const err = (msg) => { const e = m.querySelector("#am-err"); if (e) { e.textContent = msg; e.hidden = false; } };
    m.querySelectorAll("[data-am]").forEach((b) => b.addEventListener("click", () => { mode = b.dataset.am === "reg" ? "register" : "login"; render(); }));
    m.querySelector("#am-go").addEventListener("click", async () => {
      const go = m.querySelector("#am-go"); go.disabled = true;
      try {
        if (mode === "register") {
          const fullName = m.querySelector("#am-name").value.trim();
          const email = m.querySelector("#am-email").value.trim();
          const whatsapp = m.querySelector("#am-wa").value.trim();
          const username = m.querySelector("#am-user").value.trim();
          const password = m.querySelector("#am-pass").value;
          if (!fullName || !email || !whatsapp || !username || !password) { err("Preencha todos os campos."); go.disabled = false; return; }
          await G.cloud.register({ fullName, email, whatsapp, username, password });
        } else {
          const login = m.querySelector("#am-login").value.trim();
          const password = m.querySelector("#am-pass").value;
          if (!login || !password) { err("Informe usuário e senha."); go.disabled = false; return; }
          await G.cloud.login({ login, password });
        }
        G.closeModal();
        if (typeof onDone === "function") onDone();
      } catch (e) {
        err(e.message || "Falha. Tente de novo.");
        go.disabled = false;
      }
    });
  };
  render();
};
