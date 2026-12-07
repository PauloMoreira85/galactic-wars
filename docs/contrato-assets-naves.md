# Contrato de assets — naves 2D (Grok → código)

O código da Campanha **já está pronto** para exibir as artes das naves. Basta
soltar os PNGs nas pastas certas e declará-los no `manifest.json`. Sem arte
declarada, o jogo usa o desenho vetorial atual (não quebra nada).

Pasta raiz: `campanha/art/ships/`

---

## 1. Dois conjuntos de arte por nave

### A) Combate (sprite) — usado na animação de batalha
- **Vista de cima**, nave **apontando para a DIREITA** (nariz em +x). O código
  espelha sozinho o lado inimigo.
- Fundo **transparente** (PNG com alpha).
- Proporção livre, mas desenhe a nave **preenchendo a largura** da imagem (sem
  muita margem), porque o código escala pela largura.
- Tamanho sugerido: **~128 px de largura** (altura conforme a nave). Leve.
- O código já aplica um brilho colorido por lado (azul aliado / rosa inimigo) e
  a chama do motor atrás — **não** precisa desenhar rastro/chama.

### B) Catálogo — usado na lista do Estaleiro (a "foto" da nave)
- Arte **maior e mais detalhada** (3/4 ou perfil, como o card do jogo original).
- Fundo transparente de preferência.
- Tamanho sugerido: **~240×180 px** (cabe numa miniatura, mas serve pra ampliar).

## 2. Classes (6) e as chaves de arquivo

| Classe     | chave   | tamanho relativo no combate |
|------------|---------|------------------------------|
| Caça       | `caca`      | menor |
| Corveta    | `corveta`   | |
| Fragata    | `fragata`   | |
| Destroyer  | `destroyer` | |
| Cruzador   | `cruzador`  | |
| Nave-mãe   | `navemae`   | maior |

As **proporções de tamanho** entre classes já são feitas pelo código — faça cada
arte no seu próprio quadro; não precisa deixar a caça "pequena" e a nave-mãe
"grande" no arquivo.

## 3. Dois esquemas aceitos (escolha o seu)

**Esquema simples — 1 arte por classe (12 PNGs no total):**
```
art/ships/caca.png            art/ships/catalog/caca.png
art/ships/corveta.png         art/ships/catalog/corveta.png
... (6 de combate + 6 de catálogo)
```
A arte de combate é recolorida por lado, então uma por classe já fica boa.

**Esquema completo — 1 arte por raça + classe:**
```
art/ships/humanos/caca.png    art/ships/catalog/humanos/caca.png
art/ships/rakshasa/caca.png   ...
```
Raças: `humanos`, `daharan`, `rakshasa`, `mech`, `insecta`.
Inimigos (facções): `piratas`, `vazio`.

Pode **misturar**: deixar o genérico por classe e sobrepor só algumas raças. O
código usa o mais específico que existir (`<raca>/<classe>` antes de `<classe>`).

## 4. O manifesto (obrigatório)

`art/ships/manifest.json` lista o que existe — o código só carrega o que está
aqui (evita 404 no console). A **chave é o caminho sem extensão**.

Exemplo (esquema simples, tudo preenchido):
```json
{
  "combat": {
    "caca": true, "corveta": true, "fragata": true,
    "destroyer": true, "cruzador": true, "navemae": true
  },
  "catalog": {
    "caca": true, "corveta": true, "fragata": true,
    "destroyer": true, "cruzador": true, "navemae": true
  }
}
```

Exemplo misto (genérico + rakshasa com arte própria):
```json
{
  "combat": { "caca": true, "corveta": true, "rakshasa/caca": true },
  "catalog": { "caca": true }
}
```

Começa vazio (`{ "combat": {}, "catalog": {} }`). Vá preenchendo conforme entrega.

## 5. Checklist de entrega
1. PNGs nas pastas acima (transparente, combate apontando pra direita).
2. Cada arquivo novo declarado no `manifest.json`.
3. Pronto — o código mostra sozinho (combate + Estaleiro), sem mexer em JS.
