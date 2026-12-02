import type { ImagenPublica } from "@/lib/imagenes";

/** Imagen con AVIF/WebP en varios tamaños. La principal no se carga en diferido (12.4). */
export function Imagen({
  img,
  tamanos,
  principal = false,
  className,
}: {
  img: ImagenPublica;
  /** Atributo sizes, p. ej. "(max-width: 900px) 100vw, 800px" */
  tamanos: string;
  principal?: boolean;
  className?: string;
}) {
  return (
    <picture>
      {img.avif ? <source type="image/avif" srcSet={img.avif} sizes={tamanos} /> : null}
      {img.webp ? <source type="image/webp" srcSet={img.webp} sizes={tamanos} /> : null}
      <img
        src={img.src}
        alt={img.alt}
        width={img.ancho}
        height={img.alto}
        className={className}
        loading={principal ? "eager" : "lazy"}
        fetchPriority={principal ? "high" : undefined}
        decoding="async"
      />
    </picture>
  );
}
