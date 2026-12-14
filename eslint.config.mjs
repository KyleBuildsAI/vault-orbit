import {defineConfig, globalIgnores} from "eslint/config";
import obsidianmd from "eslint-plugin-obsidianmd";

export default defineConfig([
  globalIgnores([".qa/**", "release/**", "node_modules/**", "main.js"]),
  ...obsidianmd.configs.recommended,
  {files: ["src/**/*.ts"], languageOptions: {parserOptions: {projectService: true, tsconfigRootDir: import.meta.dirname}}}
]);
