import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  poweredByHeader: false,
  reactStrictMode: true,
  // Paquetes nativos o pesados que solo corren en el servidor.
  serverExternalPackages: ["sharp", "@node-rs/argon2", "exifr"],
  // sharp necesita sus librerías nativas (libvips) junto al binario; sin ellas cae a WebAssembly, que es lento
  // y se queda sin memoria al generar los recortes de la fototeca (DECISIONES D52).
  outputFileTracingIncludes: {
    "/**": ["./node_modules/@img/sharp-libvips-*/**/*", "./node_modules/@img/sharp-*/lib/**/*"],
  },
};

export default nextConfig;
