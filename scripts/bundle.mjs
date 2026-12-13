import {build} from "esbuild";
import {readFile, writeFile, readdir, mkdir} from "node:fs/promises";

const result = await build({
	entryPoints: ["src/OrbitPlugin.ts"],
	bundle: true, format: "cjs", target: "es2022",
	platform: "browser", external: ["obsidian"],
	write: false, metafile: true, minify: true,
	outfile: "main.js"
});
const read = name => readFile(name, "utf8");
const libraries = new Set();
for (const path of Object.keys(result.metafile.outputs["main.js"].inputs)) {
	const match = path.match(/^(.*node_modules\/(?:@[^/]+\/)?[^/]+)\//);
	if (match) libraries.add(match[1]);
}
async function attribution(folder) {
	const {name, version} = JSON.parse(await read(folder + "/package.json"));
	const filename = (await readdir(folder)).find(f => /^licen[cs]e(?:\.|$)/i.test(f));
	if (!filename) throw Error("Check the license for " + folder);
	return name + " " + version + "\n" + (await read(folder + "/" + filename)).trim();
}
const notices = (await Promise.all([...libraries].sort().map(attribution))).join("\n\n");
await mkdir("release", {recursive:true});
await writeFile("release/Third-party-notices.txt", notices + "\n");
const license = await read("LICENSE");
const footer = (license + "\n" + notices).replaceAll("*/", "* /");
await writeFile("main.js", result.outputFiles[0].text + "\n/*!\n" + footer + "\n*/\n");
console.log("Built Vault Orbit with notices for", libraries.size, "dependencies");
