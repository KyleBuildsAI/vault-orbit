const assert = require("node:assert/strict");
const esbuild = require("esbuild");
const script = esbuild.buildSync({
	stdin: {
		contents: 'export * from "./src/graph/Slice";',
		resolveDir: process.cwd(),
	},
	bundle: true, write: false, format: "cjs",
});
const compiled = {};
new Function("module", script.outputFiles[0].text)(compiled);
const {Slice} = compiled.exports;
const day = d => +new Date(2026, 5, d);
function sample(dates, links) {
	const nodes = dates.map((d, i) => ({
		id: "Folder/" + i, name: "Page " + i + ".md",
		created: d ? day(d) : 0, modified: day(40 - i), tags: [], neighbors: [],
	}));
	for (const [a, b] of links) {
		nodes[a].neighbors.push(nodes[b]);
		nodes[b].neighbors.push(nodes[a]);
	}
	return nodes;
}

const slice = new Slice();
const sparse = {nodes: sample([1, 60, 95], [])};
const filters = {doShowOrphans: true};
slice.load(sparse, filters);
assert.equal(slice.end, 2);
slice.seek(slice.end, day(40));
assert.equal(slice.cutoff, day(40));
assert.equal(slice.index, 0);
slice.load(sparse, filters);
assert.equal(slice.cutoff, day(40));
slice.seek(slice.next);
assert.equal(slice.shown.length, 2);
slice.seek(slice.next);
assert(slice.full);
slice.load({nodes: sample([1, 102, 105, 302], [])}, filters);
slice.seek(slice.end, day(103));
assert.equal(slice.shown.length, 2);
slice.seek(slice.next);
assert.equal(slice.shown.length, 3);
const tied = sample([5,2,2,2,8,0], [[0,1],[1,2],[2,3],[3,0],[0,4],[5,1]]);
slice.load({nodes:tied}, filters);
assert.deepEqual(slice.ordered.map(n=>tied.indexOf(n)), [1,2,3,0,4,5]);
for (let n=1;n<=tied.length;n++) {
	slice.seek(n<=3?0:n===4?1:2,undefined,n);
	assert.equal(slice.shown.length,n);
	assert.equal(slice.links,slice.info.links);
	assert.equal(slice.full,n===tied.length);
	assert(slice.shown.every(node=>slice.visible(node)));
}
console.log("Sparse dates, tied timestamps, link visibility and partial periods passed.");
