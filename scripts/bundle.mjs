import {build} from "esbuild";
import {readFile, writeFile, readdir, mkdir} from "node:fs/promises";

// Vault Orbit accepts local graph data and uses D3 exclusively. Omit the
// optional remote data loader and ngraph's runtime code generator. Stop the
// build if the pinned dependency changes the boundaries of either feature.
function localGraph(source) {
	const remove = (from, until) => {
		const begin = source.indexOf(from);
		const end = source.indexOf(until, begin + from.length);
		if (begin < 0 || end < 0) throw new Error("Review three-forcegraph before upgrading");
		source = source.slice(0, begin) + source.slice(end);
	};
	remove("import graph from 'ngraph.graph'", "import Kapsule");
	remove("var ngraph = {", "var DAG_LEVEL_NODE_RATIO");
	remove("    jsonUrl: {", "    graphData: {");
	remove("    ngraphPhysics: {", "    warmupTicks: {");
	remove("      } else {\n        // ngraph", "      }\n\n      for (var i = 0; i < state.warmupTicks");
	return source.replaceAll("state.forceEngine !== 'ngraph'", "true");
}

const result = await build({
	plugins: [{
		name: "local-d3-graph",
		setup(builder) {
			// Remove the corresponding forwarded accessors in the outer wrapper.
			builder.onLoad({filter: /3d-force-graph\.module\.js$/}, async ({path}) => ({
				contents: (await readFile(path, "utf8")).replace("'jsonUrl', ", "").replace("'ngraphPhysics', ", "")
			}));
			builder.onLoad({filter: /[/\\]three-forcegraph\.module\.js$/}, async ({path}) => ({
				contents: localGraph((await readFile(path, "utf8")).replaceAll("\r\n", "\n"))
			}));
		}
	}],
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
