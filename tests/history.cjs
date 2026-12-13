// Run with node tests/history.cjs. Transpile the pure TypeScript module in memory.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { transformSync } = require("esbuild");
const source = fs.readFileSync(require.resolve("../src/graph/History.ts"), "utf8");
const {code} = transformSync(source, {loader: "ts", format: "cjs"});
const compiled = {};
new Function("module", code)(compiled);
const {timeline, analyze, shortestPath} = compiled.exports;

process.env.TZ = "America/Los_Angeles";
const date = (day, hour = 0, minute = 0) => +new Date(2026, 2, day, hour, minute);
const files = times => times.map(created => ({created, modified: date(10)}));
const unknown = files([0, -1, NaN, undefined, Infinity]);
const noDates = timeline(unknown);
assert.equal(noDates.unknown, unknown.length);
assert.equal(noDates.bins.length, 0);
assert.equal(noDates.visible(unknown[0], -1), true);

// Keep the 23-hour day, skip the empty day, and retain calendar boundaries.
const dated = files([date(7, 13), date(8), date(8, 23, 59), date(10)]);
const mixed = [...dated, ...unknown];
const history = timeline(mixed);
assert.equal(history.unit, "day");
assert.deepEqual(history.bins.map(b => b.count), [1, 2, 1]);
assert.deepEqual(history.bins.map(b => b.total), [1, 3, 4]);
assert.equal(history.bins[2].start, date(10));
assert.equal(history.bins[1].end + 1, date(9));
assert.equal(history.bins[1].end + 1 - history.bins[1].start, 23 * 3600000);
assert.equal(history.unknown, unknown.length);
assert.deepEqual(mixed.filter(n => history.visible(n, 1)), dated.slice(0, 3));
assert.equal(mixed.filter(n => history.visible(n, 2)).length, mixed.length);
assert.equal(timeline(mixed, "modified").bins[0].count, mixed.length);
assert.equal(timeline(files([date(1), date(1)])).bins.length, 1);
assert.equal(timeline(files([date(1), date(1) + 1234])).unit, "second");
assert.equal(timeline(files([date(1), date(1, 1)])).unit, "minute");
assert.equal(timeline(files([date(1), date(1, 7)])).unit, "hour");
for (const span of [1, 99, 100, 699, 700, 1000, 3000, 9000, 15000, 90000]) {
	const all = files(Array.from({length: 60}, (_, i) => date(1 + Math.round(span * i / 59))));
	const h = timeline(all);
	assert.ok(h.bins.length <= 100);
	assert.equal(h.bins.at(-1).total, all.length);
	h.bins.forEach((bin, i) => {
		if (i) assert(bin.start > h.bins[i - 1].end);
		assert(bin.count > 0);
		assert.equal(all.filter(n => bin.start <= n.created && n.created <= bin.end).length, bin.count);
		assert.equal(all.filter(n => h.visible(n, i)).length, bin.total);
	});
}

function graph(size, edges) {
	const nodes = Array.from({length: size}, (_, i) => ({id: String(i), neighbors: []}));
	for (const [a, b] of edges) {
		nodes[a].neighbors.push(nodes[b]);
		nodes[b].neighbors.push(nodes[a]);
	}
	return nodes;
}

const sample = graph(8, [[0,1],[1,2],[2,0],[2,3],[3,4],[4,5],[5,6],[6,4]]);
const stats = analyze(sample);
assert.equal(stats.components, 2);
assert.equal(stats.largest, 7);
assert.equal(stats.isolated, 1);
assert.equal(stats.links, 8);
assert.equal(stats.hubs[0], sample[2]);
assert.deepEqual(stats.bridges, [sample[3], sample[2], sample[4]]);
assert.equal(stats.details.get("3").separatedPairs, 9);
assert.equal(stats.details.get("7").branches, 0);
assert.deepEqual(shortestPath(stats, "1", "6"), [1,2,3,4,6].map(i => sample[i]));
assert.deepEqual(shortestPath(stats, "7", "7"), [sample[7]]);
assert.deepEqual(shortestPath(stats, "3", "7"), []);
assert.deepEqual(shortestPath(stats, "3", "missing"), []);
const filtered = analyze(sample.filter(n => n !== sample[3]));
assert.equal(filtered.links, 6);
assert.equal(filtered.components, 3);
assert.equal(filtered.bridges.length, 0);
assert.equal(shortestPath(filtered, "0", "5").length, 0);

// Exhaust all 1,024 labeled five-node graphs against a deletion-based reference.
const possible = [];
for (let i = 0; i < 5; i++) for (let j = 0; j < i; j++) possible.push([i, j]);
function reachable(node, exclude) {
	const connected = new Set([node]);
	for (const n of connected) for (const k of n.neighbors) if (k !== exclude) connected.add(k);
	return connected;
}
for (let bits = 0; bits < 1024; bits++) {
	const nodes = graph(5, possible.filter((_, i) => bits & (1 << i)));
	const {details} = analyze(nodes);
	for (const n of nodes) {
		const d = details.get(n.id);
		const rest = reachable(n);
		assert.equal(d.componentSize, rest.size);
		rest.delete(n);
		let branches = 0, pairs = 0;
		while (rest.size) {
			const fragment = reachable(rest.values().next().value, n);
			branches++;
			for (const item of fragment) rest.delete(item);
			pairs += fragment.size * rest.size;
		}
		assert.equal(d.branches, branches);
		assert.equal(d.separatedPairs, pairs);
	}
}

// Long chains exceed the call stack of recursive depth-first implementations.
const chain = graph(25000, Array.from({length: 24999}, (_, i) => [i, i + 1]));
assert.equal(analyze(chain).bridges.length, 24998);
console.log("Timeline, path tracing, connected components and articulation checks passed.");
