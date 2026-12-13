const {buildSync} = require("esbuild");
const assert = require("node:assert/strict");
const code = buildSync({
	stdin: {contents: 'export * from "./src/graph/Atlas";export * from "./src/Preferences";', resolveDir: process.cwd()},
	bundle: true, write: false, format: "cjs"
}).outputFiles[0].text;
const out = {};
new Function("module",code)(out);
const {Atlas, reconcile, preferences, dateOf} = out.exports;
const files = ["A","B","C","D","E"].map(id => ({path:id, tags:[], created:123, modified:567}));
const refs = { A:{A:1,B:2}, B:{A:5,C:2}, C:{A:3,D:1,missing:1}, missing:{E:4} };
const vault = new Atlas(files, refs);
const global = vault.field(), local = vault.field("A");
assert.equal(global.nodes.length,5);
assert.equal(global.links.length,4);
assert.equal(local.nodes.length,3);
assert.equal(local.links.length,3);
assert.equal(vault.field("missing").nodes.length,0);
global.nodes[0].x=12;
global.links[0].source=global.nodes[0];
assert.equal(local.nodes[0].x,undefined);
assert.equal(typeof local.links[0].source,"string");
assert.equal(reconcile(global,vault.field()), "same");
files[1].modified = 789;
assert.equal(reconcile(global,vault.field()),"dates");
assert.equal(global.lookup.get("B").modified,789);
const split = new Atlas(files, {A:{D:1}}).field();
assert.equal(reconcile(global,split),"layout");
assert.equal(split.lookup.get("A").x,12);
assert.equal(dateOf("2025-02-29"),0);
assert.equal(dateOf("2024-02-29"),+new Date(2024,1,29));
assert.equal(dateOf("2025-02-20T10:30:00Z"),Date.UTC(2025,1,20,10,30));
assert.equal(preferences({display:{spacing:60}}).spacing,50);
assert.equal(preferences({spacing:-1}).spacing,1);
assert.equal(preferences({display:{labels:false}}).labels,false);
assert.equal(preferences({doShowAttachments:"true"}).doShowAttachments,false);
assert(!("nodeSize" in preferences({display:{nodeSize:20}})));
console.log("Index, local scopes, isolation, edit reuse, dates and settings passed.");
