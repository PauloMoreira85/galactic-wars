import { useEffect, useState } from "react";
import { api, type Ad, type AdPlacement } from "../api";

const CONTACT = "mailto:contato@galacticwar.com.br?subject=Patroc%C3%ADnio%20Galactic%20Wars";

// Banner de anunciantes. variant:
//   "stack"    = blocos grandes verticais (landing antiga)
//   "strip"    = faixa larga no jogo
//   "partners" = BARRA DE PARCEIROS compacta no rodapé (logos pequenas em linha) —
//                aparece em todas as telas (landing, login, jogo). É a recomendada.
// placement filtra os anúncios pelo local. Sem anúncios: só o variant "stack" mostra o
// convite "seu anúncio aqui"; nos demais some.
export function AdBanner({ variant = "strip", label = true, placement }: { variant?: "stack" | "strip" | "partners"; label?: boolean; placement?: AdPlacement }) {
  const [ads, setAds] = useState<Ad[]>([]);
  useEffect(() => {
    let active = true;
    api.ads(placement).then(data => {
      if (!active) return;
      setAds(Array.isArray(data?.ads) ? data.ads.filter(ad =>
        typeof ad?.imageUrl === "string" && typeof ad.linkUrl === "string" &&
        typeof ad.title === "string" && (!ad.caption || typeof ad.caption === "string")
      ) : []);
    }).catch(() => {});
    return () => { active = false; };
  }, [placement]);

  if (ads.length === 0) {
    if (variant !== "stack") return null;
    return (
      <div className="landing-sponsors">
        <div className="sponsor-label">Desenvolvido por:</div>
        <a className="sponsor-slot" href={CONTACT}>📣 Seu anúncio aqui — fale com a gente: contato@galacticwar.com.br</a>
      </div>
    );
  }

  const open = (ad: Ad) => { api.adClick(ad.id); window.open(ad.linkUrl, "_blank", "noopener,noreferrer"); };

  // Barra de parceiros: rodapé discreto, logos pequenas em linha, uma legenda só.
  if (variant === "partners") {
    return (
      <div className="partners-bar">
        <span className="partners-label">Parceiros do jogo · Publicidade</span>
        <div className="partners-row">
          {ads.map((ad) => (
            <button key={ad.id} type="button" className="partner-logo" title={ad.caption || ad.title} onClick={() => open(ad)}>
              <img src={ad.imageUrl} alt={ad.title} loading="lazy" />
            </button>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className={`ads ads-${variant}`}>
      {label && <div className="sponsor-label">Desenvolvido por:</div>}
      <div className="ads-row">
        {ads.map((ad) => (
          <button key={ad.id} type="button" className="ad-card" title={ad.title} onClick={() => open(ad)}>
            <img src={ad.imageUrl} alt={ad.title} loading="lazy" />
            {ad.caption && <span className="ad-cap">{ad.caption}</span>}
          </button>
        ))}
      </div>
    </div>
  );
}
