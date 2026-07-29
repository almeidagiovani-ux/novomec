import next from "eslint-config-next";

const eslintConfig = [
  ...next,
  {
    ignores: [
      "server.js",
      "src/**",
      "tests/**/*.test.js",
      "oleo/**",
      "public/**",
      ".next/**",
      ".tmp/**",
      "data/**",
      "generated/**",
      "node_modules/**",
    ],
  },
];

export default eslintConfig;
