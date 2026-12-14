import { useUHD } from "./useUHD";
import { Suspense, useLayoutEffect, useMemo, useState, Component, type ReactNode } from "react";
import { GameCanvas as Canvas } from "./GameCanvas";
import { useThree } from "@react-three/fiber";
import { OrbitControls, Stars, useGLTF } from "@react-three/drei";
import { World } from "./OrbitalWorld";
import { PlanetUltra } from "./PlanetUltra";

function Framing({ skin, wide, reset }: {skin:string; wide:boolean; reset:number}) {
  const camera = useThree(s => s.camera);
  const invalidate = useThree(s => s.invalidate);
  useLayoutEffect(() => {
    if (skin === "anelado") camera.position.set(0,wide ? 1.7 : 2.3,wide ? 3.7 : 5.6);
    else camera.position.set(0, .6, 3.2);
    camera.lookAt(0,0,0);
    invalidate();
  }, [camera, invalidate, skin, wide, reset]);
  return null;
}

function Resolution({ enabled, onChange }: { enabled:boolean; onChange:(v:boolean)=>void }) {
  const { gl, size, viewport, invalidate } = useThree();
  useLayoutEffect(() => {
    if (!size.width || !size.height) return;
    const ctx = gl.getContext();
    if (enabled && gl.capabilities.maxTextureSize >= 4096) {
      gl.setDrawingBufferSize(3840,2160,1);
      if (ctx.drawingBufferWidth === 3840 && ctx.drawingBufferHeight === 2160) {
        onChange(true);
        invalidate();
        return;
      }
    }
    gl.setDrawingBufferSize(size.width,size.height,viewport.dpr);
    onChange(false);
    invalidate();
  }, [gl,size.width,size.height,viewport.dpr,enabled,invalidate,onChange]);
  return null;
}

// ============================================================
// PlanetGLB — renderiza um planeta 3D (.glb) da modernização gráfica.
// Os modelos vêm em /art/planets3d/<key>.glb (mesmas 11 keys das skins).
// Cosmético e NEUTRO: a aparência nunca revela a raça do jogador.
//
// Degradação graciosa (prioriza mobile/performance):
//  - sem WebGL OU erro ao carregar/renderizar o GLB → cai pro thumbnail .jpg antigo.
//  - O JPG antigo (/art/planets/<key>.jpg) NÃO foi removido, serve de fallback.
// ============================================================

const GLB_DIR = "/art/planets3d";
const JPG_DIR = "/art/planets";

// Detecção de WebGL feita UMA vez por sessão (não a cada render).
let _webgl: boolean | null = null;
function hasWebGL(): boolean {
  if (_webgl !== null) return _webgl;
  try {
    const c = document.createElement("canvas");
    _webgl = !!(window.WebGLRenderingContext && (c.getContext("webgl") || c.getContext("experimental-webgl")));
  } catch {
    _webgl = false;
  }
  return _webgl;
}

// Error Boundary React de verdade: captura erros de renderização dos
// componentes descendentes (o que um try/catch no corpo do pai NÃO faz).
class ModelBoundary extends Component<{ onFail: () => void; children: ReactNode }, { crashed: boolean }> {
  state = { crashed: false };
  static getDerivedStateFromError() {
    return { crashed: true };
  }
  componentDidCatch() {
    this.props.onFail();
  }
  render() {
    return this.state.crashed ? null : this.props.children;
  }
}

export interface PlanetGLBProps {
  skin: string;
  /** tamanho do canvas em px (quadrado). Default 120. */
  size?: number;
  interactive?: boolean;
  wide?: boolean;
  ultra?: boolean;
  /** girar o planeta (default true). */
  spin?: boolean;
  className?: string;
  alt?: string;
}

/**
 * Preview 3D de um planeta. Use no lugar de <img src="/art/planets/<key>.jpg">.
 * Se 3D não estiver disponível (sem WebGL, erro de GLB ou perda de contexto),
 * mostra o JPG automaticamente.
 */
export function PlanetGLB({ skin, size = 120, interactive = false, wide = false, ultra = false, spin = true, className, alt }: PlanetGLBProps) {
  const uhd = useUHD(skin);
  const [ready,setReady] = useState<boolean | null>(false);
  const [native,setNative] = useState(false);
  const [reset,setReset] = useState(0);
  const [failed, setFailed] = useState(false);
  const canRender3D = useMemo(() => hasWebGL(), []) && !failed;

  if (!canRender3D) {
    return (
      <img
        src={`${JPG_DIR}/${skin}.jpg`}
        alt={alt ?? skin}
        className={className}
        width={size}
        height={size}
        style={{ objectFit: "contain", maxWidth:"100%", height:"auto" }}
      />
    );
  }

  return (
    <div className={className} style={{ position: "relative", width: interactive ? "100%" : size, maxWidth: size, aspectRatio: wide ? "16/9" : "1" }}>
      <Canvas
        // câmera afastada + leve elevação: enquadra os anéis (raio ~2x o planeta,
        // ex. skin "anelado") sem recorte e os inclina para ficarem visíveis.
        camera={{ position: [0, 0.6, 3.2], fov: 42 }}
        frameloop={spin ? "always" : "demand"}
        dpr={interactive ? 2 : [1, 1.75]} // limita devicePixelRatio: economiza GPU no mobile
        gl={{ antialias: true, powerPreference: "high-performance" }}
        onCreated={root => {
          uhd.renderer.current = root;
          const { gl } = root;
          // perda de contexto (ex. GPU reset no mobile) → fallback pro JPG
          gl.domElement.addEventListener(
            "webglcontextlost",
            (e) => {
              e.preventDefault();
              setFailed(true);
            },
            { once: true }
          );
        }}
      >
        {wide && <Resolution enabled={ultra} onChange={setNative} />}
        <Framing skin={skin} wide={wide} reset={reset} />
        {interactive && <Stars radius={50} count={1800} factor={2} speed={0} />}
        {interactive && <OrbitControls key={skin + ":" + reset} minDistance={1.55} maxDistance={9} enablePan={false} />}
        <hemisphereLight args={["#c9eaff", "#58709b", 1]} />
        <directionalLight position={[-4, 3, 2]} intensity={3.4} />
        <Suspense fallback={null}>
          <ModelBoundary key={skin} onFail={() => setFailed(true)}>
            {interactive ? <PlanetUltra key={skin} skin={skin} spin={spin} onReady={setReady} /> : <World skin={skin} spin={spin} />}
          </ModelBoundary>
        </Suspense>
      </Canvas>
      {interactive && ready !== false && uhd.button}
      {wide && <button type="button" className="planet-recenter" onClick={() => setReset(r => r+1)}>Centralizar</button>}
      {interactive && <span className="planet-resolution" role="status">
        {ready === false ? "Carregando superfície…" : ready === null ? "Modelo padrão" : wide && native ? "4K · 3840 × 2160" : "Textura 4K"}
      </span>}
    </div>
  );
}

// Pré-carrega um GLB (chame ao abrir a tela de skins pra evitar flash).
export function preloadPlanet(skin: string) {
  useGLTF.preload(`${GLB_DIR}/${skin}.glb`);
}
