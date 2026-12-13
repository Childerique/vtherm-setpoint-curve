import { defineConfig } from "vite";
import type { Plugin } from "vite";

// Les mentions de licence des bibliothèques incluses dans le module (voir
// THIRD_PARTY_NOTICES.md à la racine du dépôt), placées en tête du fichier.
const LICENSE_HEADER = [
  "/**",
  " * VTherm Setpoint Curve - VTherm dashboard screens. Licensed under the GNU GPL v3.",
  " * https://github.com/Childerique/vtherm-setpoint-curve",
  " *",
  " * Includes Lit (https://github.com/lit/lit): Copyright 2017 Google LLC, BSD-3-Clause.",
  " * Includes @vtherm/dashboard-sdk (https://github.com/bontiv/vtherm_dashboard): Apache-2.0.",
  " *   Versatile Thermostat Dashboard - Copyright 2026 Remi BONNET.",
  " *   This product includes software developed by Remi BONNET",
  " *   (https://github.com/bontiv/vtherm_dashboard), including the SDK @vtherm/dashboard-sdk.",
  " */",
  "",
].join("\n");

function licenseHeader(): Plugin {
  return {
    name: "license-header",
    generateBundle(_options, bundle) {
      for (const file of Object.values(bundle)) {
        if (file.type === "chunk") {
          file.code = LICENSE_HEADER + file.code;
        }
      }
    },
  };
}

// `npm run build` écrit un seul module JavaScript dans le dossier www/ de
// l'intégration : Home Assistant le sert à l'adresse que le plugin déclare au
// tableau de bord (voir __init__.py).
export default defineConfig({
  plugins: [licenseHeader()],
  build: {
    outDir: "../custom_components/vtherm_setpoint_curve/www",
    emptyOutDir: true,
    // Le module est chargé par les navigateurs récents qui affichent Home Assistant.
    target: "es2022",
    lib: {
      entry: { "vtherm-setpoint-curve": "src/main.ts" },
      formats: ["es"],
      fileName: (_format, name) => `${name}.js`,
    },
    rollupOptions: {
      // Aucune « import map » dans la page : le SDK et Lit sont donc inclus
      // dans le module (le SDK ne garde aucun état ; il lit le registre que le
      // tableau de bord place sur globalThis).
      output: { inlineDynamicImports: true },
    },
  },
});
