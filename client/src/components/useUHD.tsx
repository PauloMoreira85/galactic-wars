import { useRef, useState } from "react";
import type { RootState } from "@react-three/fiber";
import { PerspectiveCamera, Vector2 } from "three";

// Renderiza a geometria de novo em UHD. Não redimensiona uma captura do navegador.
export function useUHD(name: string) {
  const renderer = useRef<RootState | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(false);
  async function capture() {
    setSaving(true);
    setError(false);
    try {
      const sky = new Image();
      sky.src = "/art/galaxies/deep-field.webp";
      await sky.decode();
      const root = renderer.current?.get();
      if (!root || !(root.camera instanceof PerspectiveCamera)) throw Error();
      const { gl, scene } = root;
      const width = 3840, height = 2160;
      const camera = root.camera.clone();
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      const output = document.createElement("canvas");
      output.width = width;
      output.height = height;
      const ctx = output.getContext("2d")!;
      const scale = Math.max(width / sky.width, height / sky.height);
      ctx.drawImage(sky, (width-sky.width*scale)/2, (height-sky.height*scale)/2, sky.width*scale, sky.height*scale);
      const size = gl.getSize(new Vector2());
      const ratio = gl.getPixelRatio();
      try {
        gl.setDrawingBufferSize(width,height,1);
        if (gl.getContext().drawingBufferWidth !== width || gl.getContext().drawingBufferHeight !== height) throw Error();
        gl.render(scene,camera);
        ctx.drawImage(gl.domElement,0,0);
      } finally {
        gl.setDrawingBufferSize(size.x,size.y,ratio);
        root.invalidate();
      }
      const png = await new Promise<Blob | null>(resolve => output.toBlob(resolve, "image/png"));
      if (!png) throw Error();
      const link = document.createElement("a");
      link.href = URL.createObjectURL(png);
      link.download = "GalacticWar-" + name + "-4K.png";
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 30000);
    } catch {
      setError(true);
    } finally { setSaving(false); }
  }
  return { renderer, button: <button type="button" className="uhd-save" disabled={saving} onClick={capture}>
    {saving ? "Renderizando…" : error ? "Falha em 4K · tentar novamente" : "Salvar 4K"}
  </button> };
}
