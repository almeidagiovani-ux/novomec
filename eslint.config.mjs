import nextVitals from "eslint-config-next/core-web-vitals";
import nextTypescript from "eslint-config-next/typescript";
import { defineConfig, globalIgnores } from "eslint/config";

export default defineConfig([
  ...nextVitals,
  ...nextTypescript,
  globalIgnores([
    ".next/**",
    ".next-qa/**",
    ".next-release/**",
    "next-env.d.ts",
    "Projetos/**",
    ".superpowers/**",
    ".playwright-mcp/**",
    "LP",
    "LP2",
    "LP3",
    "Microsoft.Services.Store.winmd",
  ]),
]);
