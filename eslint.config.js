import js from "@eslint/js";
import globals from "globals";
import react from "eslint-plugin-react";
import reactHooks from "eslint-plugin-react-hooks";

// Single flat config at the root covering both packages. web/ and server/
// install their own dependencies, but lint tooling lives here so the rules
// stay in one place.
export default [
  {
    ignores: [
      "**/node_modules/**",
      "clientportal.gw/**",
      "web/dist/**",
      "**/*.log",
    ],
  },

  js.configs.recommended,

  // Backend — Node ESM.
  {
    files: ["server/**/*.js", "server/**/*.mjs", "scripts/**/*.mjs"],
    languageOptions: {
      ecmaVersion: 2023,
      sourceType: "module",
      globals: { ...globals.node },
    },
    rules: {
      // Express error middleware must declare 4 params to be recognised as
      // such, so `next` is unavoidably unused in server/src/app.js.
      "no-unused-vars": ["error", { argsIgnorePattern: "^(next|_)" }],
    },
  },

  // Frontend — browser React.
  {
    files: ["web/**/*.js", "web/**/*.jsx"],
    languageOptions: {
      ecmaVersion: 2023,
      sourceType: "module",
      globals: { ...globals.browser },
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
    plugins: { react, "react-hooks": reactHooks },
    settings: { react: { version: "detect" } },
    rules: {
      ...react.configs.flat.recommended.rules,
      ...reactHooks.configs.recommended.rules,
      // This project uses the automatic JSX runtime via @vitejs/plugin-react,
      // so React need not be in scope.
      "react/react-in-jsx-scope": "off",
      "react/prop-types": "off",
      // Would require writing &apos; in ordinary prose (e.g. "IBKR's" in
      // Dashboard.jsx), which hurts readability and catches nothing real.
      "react/no-unescaped-entities": "off",
    },
  },

  // Test files get both Node and test globals.
  {
    files: ["**/*.test.js", "**/*.test.mjs", "server/test/**"],
    languageOptions: {
      globals: { ...globals.node },
    },
  },
];
