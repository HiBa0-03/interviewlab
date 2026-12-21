import type { NextConfig } from "next";

// Adresse du backend Spring Boot (utilisée seulement en mode "real").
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

  experimental: {
    // Le relais /api coupe par défaut les requêtes au bout de 30 s et renvoie alors une erreur 500
    // ("socket hang up"). Une transcription vocale (premier chargement de Whisper, longue réponse sur CPU)
    // peut dépasser ce délai : on aligne la limite sur le délai d'attente du backend envers le Service IA (300 s).
    proxyTimeout: 330_000,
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
