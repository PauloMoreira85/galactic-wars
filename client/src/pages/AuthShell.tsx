import { useId, useState, type ReactNode } from "react";
import { CAMPANHA_URL, DISCORD_URL, IS_RUR, MAIN_URL, RUR_URL } from "../api";
import { AdBanner } from "../components/AdBanner";

export function AuthShell({title, children, wide = false}: {title: string; children: ReactNode; wide?: boolean}) {
  return <main className="gw-auth-orbital">
    <header>
      <a className="access-brand" href="/landing/index.html" aria-label="Galactic War — página inicial">
        <svg aria-hidden="true" viewBox="0 0 52 52">
          <path d="M21 7 7 15v20l9 5M31 7l14 8v20l-9 5M19 43l7 4 7-4" fill="none" stroke="currentColor" strokeWidth="1.6"/>
          <path fill="currentColor" d="M26 1 12 36l14-10 14 10-14-35Zm0 13 4 11-4-3-4 3Zm0 16 6 7-6 5-6-5Z" fillRule="evenodd"/>
        </svg>
        Galactic War
      </a>
      <a href="/landing/index.html">← Início</a>
    </header>
    <section className={wide ? "access-form wide" : "access-form"}>
      <div className="access-mode">{IS_RUR ? "RUR · Avançado · 5 s por tick" : "Clássico · Round normal"}</div>
      <h1 aria-live="polite">{title}</h1>
      {children}
    </section>
    <footer>
      <span>Galactic War · Beta</span>
      <a href={CAMPANHA_URL} target="_blank" rel="noopener noreferrer">Aprender na Campanha Solo ↗</a>
      <a href={IS_RUR ? MAIN_URL+"/jogar?tab=cadastro" : RUR_URL} target="_blank" rel="noopener noreferrer">
        {IS_RUR ? "Clássico · 30 min por tick" : "RUR · Avançado"} ↗
      </a>
      {DISCORD_URL && <a href={DISCORD_URL} target="_blank" rel="noopener noreferrer">Discord ↗</a>}
      {!IS_RUR && <details>
        <summary>Instalar no celular</summary>
        <p><b>Android</b> · No menu do Chrome, toque em “Instalar app” ou “Adicionar à tela inicial”.</p>
        <p><b>iPhone</b> · No Safari, toque em “Compartilhar” e depois em “Adicionar à Tela de Início”.</p>
      </details>}
    </footer>
    <AdBanner variant="partners" placement="cadastro"/>
  </main>;
}

export function PasswordField({label="Senha", value, onChange, create=false}: {
  label?: string; value: string; onChange: (value: string)=>void; create?: boolean;
}) {
  const id = useId();
  const [visible,setVisible] = useState(false);
  return <div>
    <label htmlFor={id}>{label}</label>
    <div className="access-password">
      <input id={id} type={visible?"text":"password"} required minLength={create?6:undefined}
        maxLength={create?100:undefined} autoComplete={create?"new-password":"current-password"}
        placeholder={create?"Pelo menos 6 caracteres":undefined}
        value={value} onChange={e=>onChange(e.target.value)}/>
      <button type="button" aria-label={(visible?"Ocultar ":"Mostrar ")+label.toLowerCase()} onClick={()=>setVisible(!visible)}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
          <path d="M2 12Q12 -3 22 12Q12 27 2 12Z"/><circle cx="12" cy="12" r="3"/>
          {visible && <path d="M3 3l18 18"/>}
        </svg>
      </button>
    </div>
  </div>;
}

export function AccessButton({children, disabled}: {children: ReactNode; disabled: boolean}) {
  return <button className="access-submit" type="submit" disabled={disabled}>{children}
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" aria-hidden="true"><path d="M3 12h17m-7-7 7 7-7 7"/></svg>
  </button>;
}
