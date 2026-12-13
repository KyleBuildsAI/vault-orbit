const fs = require("node:fs");
const path = require("node:path");
const notes = require("./generate.cjs");
const root = path.resolve(__dirname, "../..");
const read = (name) => fs.readFileSync(path.join(root, name), "utf8");
const output = path.join(root, "release", "Vault-Orbit-3D-Demo.html");
const bundle = read("main.js").replace(/<\/script/gi, "<\\/script");
const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="dark">
<title>Field Notes · Vault Orbit 3D · Sample Vault</title>
<style>
${read("tests/demo/host.css")}
${read("styles.css")}
</style>
</head>
<body class="theme-dark">
<main><div class="view-content"></div></main>
<dialog class="demo-note" aria-label="Sample note"></dialog>
<script>
/* ${read("LICENSE")} */
${read("tests/demo/host.js")}
(async () => {
  const host = createDemo(${JSON.stringify(notes).replaceAll("<", "\\u003c")});
  const module = { exports: {} };
  ((module, exports, require) => {
    ${bundle}
  })(module, module.exports, name => {
    if (name === "obsidian") return host.obsidian;
    throw new Error("Unsupported host module " + name);
  });
  window.demo = await host.start(module.exports.default);
})().catch(error => {
  document.body.createDiv({ cls:"demo-notice", text:"Unable to start Vault Orbit 3D. " + error.message });
  throw error;
});
</script>
</body>
</html>`;
fs.mkdirSync(path.dirname(output), { recursive: true });
fs.writeFileSync(output, html);
console.log("Built", output, "with", notes.length, "sample notes");
