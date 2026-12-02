import { useEffect, useRef } from "react";
import Cropper from "cropperjs";
import "cropperjs/dist/cropper.css";

/** Recadrage tactile : l'utilisateur garde uniquement la broderie. */
export function Recadrage({ src, onReady }: { src: string; onReady: (getCanvas: () => HTMLCanvasElement) => void }) {
  const img = useRef<HTMLImageElement>(null);
  useEffect(() => {
    if (!img.current) return;
    const c = new Cropper(img.current, {
      viewMode: 1, autoCropArea: 0.85, dragMode: "move", background: false, responsive: true,
      ready: () => onReady(() => c.getCroppedCanvas({ maxWidth: 1600, maxHeight: 1600, imageSmoothingQuality: "high" })),
    });
    (window as unknown as { __cropper?: Cropper }).__cropper = c;
    return () => { c.destroy(); };
  }, [src]);
  return (
    <div className="overflow-hidden rounded-2xl bg-black/40" style={{ maxHeight: "62vh" }}>
      <img ref={img} src={src} alt="Photo à recadrer" className="block max-w-full" />
    </div>
  );
}
