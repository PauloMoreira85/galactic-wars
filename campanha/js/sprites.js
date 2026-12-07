// ===== Registro de sprites das naves (arte do Grok) =====
// O código funciona COM ou SEM as artes: sem elas, o combate usa o desenho
// vetorial (viewer PROFILES) e o Estaleiro mostra um placeholder.
//
// Para NÃO poluir o console com 404s, o que existe é declarado num manifesto:
//   art/ships/manifest.json
// Formato (todas as chaves opcionais):
//   {
//     "combat":  { "caca": true, "humanos/caca": true, ... },
//     "catalog": { "caca": true, "rakshasa/destroyer": true, ... }
//   }
// A chave é o caminho relativo SEM extensão, como o arquivo .png correspondente:
//   combat  "caca"            -> art/ships/caca.png
//   combat  "humanos/caca"    -> art/ships/humanos/caca.png
//   catalog "caca"            -> art/ships/catalog/caca.png
//   catalog "rakshasa/destroyer" -> art/ships/catalog/rakshasa/destroyer.png
// Só os caminhos presentes no manifesto são carregados. Sem manifesto, nada é
// pedido (fallback total). Assim o Grok solta as artes aos poucos e só precisa
// manter o manifest.json em dia.
//
// Arte de combate: vista de cima, nariz apontando pra +x (direita).
// Resolução (mais específico primeiro): <raca>/<classe> -> <classe>.
// Inimigos (piratas/vazio) usam a chave da facção como "raça".
window.G = window.G || {};

G.SPRITE_BASE = "art/ships";
G._manifest = null;          // { combat:{}, catalog:{} } ou {}
G._manifestLoaded = false;

// Carrega o manifesto uma vez (silencioso: 404/ausência = sem sprites).
G.loadSpriteManifest = () => {
  if (G._manifestLoaded) return;
  G._manifestLoaded = true;
  fetch(`${G.SPRITE_BASE}/manifest.json`, { cache: "no-cache" })
    .then((r) => (r.ok ? r.json() : null))
    .then((j) => { G._manifest = j || {}; if (G.S && G.render) try { G.render(); } catch (e) {} })
    .catch(() => { G._manifest = {}; });
};

G._imgCache = {};
G._loadImg = (url) => {
  if (G._imgCache[url]) return G._imgCache[url];
  const img = new Image();
  img.src = url;
  G._imgCache[url] = img;
  return img;
};
// Primeiro caminho DECLARADO no manifesto (seção combat/catalog), do mais específico pro genérico.
G._spritePath = (race, cls, section) => {
  const man = G._manifest && G._manifest[section];
  if (!man) return null;
  const keys = [];
  if (race) keys.push(`${race}/${cls}`);
  keys.push(cls);
  for (const k of keys) if (man[k]) {
    return section === "catalog" ? `${G.SPRITE_BASE}/catalog/${k}.png` : `${G.SPRITE_BASE}/${k}.png`;
  }
  return null;
};

// Image pronta pro combate, ou null (→ vetor). Carrega sob demanda, sem 404.
G.shipSprite = (race, cls) => {
  const url = G._spritePath(race, cls, "combat");
  if (!url) return null;
  const img = G._loadImg(url);
  return img.complete && img.naturalWidth > 0 ? img : null;
};
// URL da arte de catálogo declarada, ou null (→ placeholder).
G.shipCatalogArt = (race, cls) => G._spritePath(race, cls, "catalog");

G.loadSpriteManifest();
