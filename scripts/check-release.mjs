import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Script } from "node:vm";

const read = file => readFileSync(file, "utf8");
const json = file => JSON.parse(read(file));
const manifest = json("manifest.json");
const { id, name, version, minAppVersion, author, description } = manifest;
const semver = /^\d+\.\d+\.\d+$/;

assert.match(id, /^[a-z]+(?:-[a-z]+)*$/);
assert.doesNotMatch(id, /obsidian|plugin$/);
assert.doesNotMatch(name, /obsidian|plugin/i);
assert.ok(author.trim() && name.trim());
assert.match(version, semver);
assert.match(minAppVersion, semver);
assert.equal(typeof manifest.isDesktopOnly, "boolean");
assert.ok(description.length <= 250 && description.endsWith("."));
assert.equal(json("versions.json")[version], minAppVersion);
for (const metadata of [json("package.json"), json("package-lock.json"), json("package-lock.json").packages[""]]) {
	assert.equal(metadata.version, version);
}
assert.equal(json("package.json").author, author);
assert.equal(json("package.json").description, description);
if (process.env.GITHUB_REF_TYPE === "tag") assert.equal(process.env.GITHUB_REF_NAME, version);
assert.ok(read("README.md").includes(name));
assert.ok(read("VAULT-ORBIT-3D.md").includes(id + "/"));
assert.ok(read("styles.css").includes(".pg-spread"));
const code = read("main.js");
new Script(code);
assert.ok(code.includes(read("LICENSE").trim()));
assert.ok(code.includes(read("release/Third-party-notices.txt").trim().replaceAll("*/", "* /")));
assert.doesNotMatch(code, /Run motion test|Testing orbit|sourceMappingURL=data:/);
assert.doesNotMatch(read("styles.css"), /pg-motion-test|pg-slider/);
assert.doesNotMatch(code, /\b(?:eval|fetch|Function)\s*\(|\bXMLHttpRequest\b/);
assert.doesNotMatch(read("styles.css"), /!important|:has\(/);
const imports = [...code.matchAll(/require\(["']([^"']+)["']\)/g)].map(m => m[1]);
assert.deepEqual([...new Set(imports)], ["obsidian"]);
console.log(name, version, "release checks passed.");
