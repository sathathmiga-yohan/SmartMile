import react from "eslint-plugin-react";
export default [
  {
    files: ["src/**/*.{js,jsx}"],
    languageOptions: { parserOptions: { ecmaFeatures: { jsx: true } } },
    plugins: { react },
    rules: { "no-unused-vars": "error", "react/jsx-uses-vars": "error" },
  },
];
