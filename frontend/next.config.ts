import type { NextConfig } from "next";

// Adresse du backend Spring Boot (les appels /api/... lui sont relayés).
// En développement : http://localhost:8080. Dans Docker Compose : http://backend:8080.
const backendUrl = process.env.BACKEND_URL ?? "http://localhost:8080";

const nextConfig: NextConfig = {
  // Produit un dossier .next/standalone : image Docker légère, prête pour un pipeline CI/CD.
  output: "standalone",

  // Le navigateur appelle toujours /api/... sur le même domaine que le frontend.
  // Next.js relaie ensuite vers le backend : pas de CORS, et le cookie JWT (httpOnly) reste "same-origin".
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${backendUrl}/api/:path*` }];
  },

  // Tailwind CSS v4 est branché via le plugin Turbopack (configuration générée par create-next-app).
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
