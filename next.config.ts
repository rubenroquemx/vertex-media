import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  poweredByHeader: false,
  reactStrictMode: true,
  // Paquetes nativos o pesados que solo corren en el servidor.
  serverExternalPackages: ["sharp", "@node-rs/argon2"],
};

export default nextConfig;
