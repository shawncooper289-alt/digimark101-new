import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // The independently packaged Temporal worker intentionally uses CommonJS.
  { files: ["temporal-worker/**/*.cjs"], rules: { "@typescript-eslint/no-require-imports": "off" } },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "**/.next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    "**/next-env.d.ts",
    "avaskye-online/node_modules/**",
    "temporal-worker/node_modules/**",
    "tests/**/*.cjs",
    "supabase/functions/**",
  ]),
]);

export default eslintConfig;
