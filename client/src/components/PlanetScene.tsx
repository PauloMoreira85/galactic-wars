import { useState } from "react";

// ============================================================
// PlanetScene — vista artística (WebP) do planeta, do Atlas Planetário (Arte 03).
// Apresentação COSMÉTICA apenas: usa a skin selecionada, NUNCA a raça.
// Não sugere benefícios, recursos, raças nem habitabilidade (LEIA-ME Arte 03).
// Imagem estática; se faltar, não renderiza nada (sem quebrar o layout).
// ============================================================

const SKINS = [
  "terra", "oceanico", "deserto", "gelo", "vulcanico", "gas",
  "anelado", "toxico", "cidade", "purpura", "lunar",
] as const;

const LABELS: Record<string, string> = {
  terra: "Terra", oceanico: "Oceânico", deserto: "Deserto", gelo: "Gelo",
  vulcanico: "Vulcânico", gas: "Gasoso", anelado: "Anelado", toxico: "Tóxico",
  cidade: "Metrópole", purpura: "Cristal", lunar: "Lunar",
};

export function PlanetScene({ skin }: { skin: string }) {
  const [failed, setFailed] = useState(false);
  if (!SKINS.includes(skin as (typeof SKINS)[number])) return null;
  if (failed) return null;
  return (
    <figure className="gw-planet-scene">
      <img
        key={skin}
        src={`/art/ui/orbital/planet-scenes/${skin}.webp`}
        alt=""
        decoding="async"
        loading="lazy"
        onError={() => setFailed(true)}
      />
      <figcaption>
        <span>ATLAS PLANETÁRIO · VISTA ARTÍSTICA</span>
        {LABELS[skin] ?? skin}
      </figcaption>
    </figure>
  );
}
