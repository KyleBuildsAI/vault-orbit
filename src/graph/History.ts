import type { Star as Node } from "./Atlas";

export type Basis = "created" | "modified";
type Unit = "second" | "minute" | "hour" | "day" | "week" | "month" | "year";

export interface Bin {
	/** Both endpoints inclusive, in epoch milliseconds. */
	start: number;
	end: number;
	count: number;
	total: number;
}

export interface Timeline {
	unit: Unit;
	bins: Bin[];
	first: number;
	last: number;
	unknown: number;
	visible: (node: Node, index: number) => boolean;
}

const limit = 100;
const maxTime = 8640000000000000;
const dated = (ms: number) => ms > 0 && ms <= maxTime;
const dayNumber = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000;

/** Calendar days have variable lengths across daylight saving transitions. */
function intervals(first: number, last: number): {unit: Unit; bins: Bin[]} {
	const start = new Date(first);
	const end = new Date(last);
	const days = dayNumber(end) - dayNumber(start) + 1;
	let unit: Unit = "day";
	const bins: Bin[] = [];
	if (days === 1 && first !== last) {
		// Advance by elapsed time so the repeated hour in autumn stays distinct.
		const withinHour = start.getMinutes() * 60000 + first % 60000;
		let step = 3600000;
		let t = first - withinHour;
		unit = "hour";
		for (const size of [1000, 60000]) {
			const floor = first - first % size;
			if (last - floor < limit * size) {
				step = size;
				t = floor;
				unit = size === 1000 ? "second" : "minute";
				break;
			}
		}
		for (; t <= last; t += step) {
			bins.push({start: t, end: t + step - 1, count: 0, total: 0});
		}
		return {unit, bins};
	}

	const years = end.getFullYear() - start.getFullYear();
	const months = 12 * years + end.getMonth() - start.getMonth() + 1;
	if (days > limit) unit = "week";
	if (days > limit * 7) unit = months > limit * 6 ? "year" : "month";
	const stride = unit === "year" ? Math.ceil((years + 1) / limit) : Math.ceil(months / limit);
	if (unit === "year") start.setMonth(0, 1);
	if (unit === "month") start.setDate(1);
	start.setHours(0, 0, 0, 0);
	while (+start <= last) {
		const t = +start;
		if (unit === "year") start.setFullYear(start.getFullYear() + stride);
		else if (unit === "month") start.setMonth(start.getMonth() + stride);
		else start.setDate(start.getDate() + (unit === "week" ? 7 : 1));
		start.setHours(0, 0, 0, 0);
		bins.push({start: t, end: Number.isNaN(+start) ? maxTime : +start - 1, count: 0, total: 0});
	}
	return {unit, bins};
}

/**
 * File timestamps describe the current snapshot, not link creation or edit history.
 * Undated files return in the full view but never inflate a dated histogram bar.
 */
export function timeline(nodes: Node[], basis: Basis = "created"): Timeline {
	let first = Infinity, last = 0, unknown = 0;
	for (const node of nodes) {
		const t = node[basis];
		if (!dated(t)) unknown++;
		else {
			first = Math.min(first, t);
			last = Math.max(last, t);
		}
	}
	if (!last) return {unit: "day", first: 0, last: 0, unknown, bins: [], visible: () => true};
	const {unit, bins: periods} = intervals(first, last);
	for (const node of nodes) {
		const t = node[basis];
		if (!dated(t)) continue;
		let lo = 0, hi = periods.length - 1;
		while (lo < hi) {
			const mid = (lo + hi) >> 1;
			if (periods[mid].end < t) lo = mid + 1;
			else hi = mid;
		}
		periods[lo].count++;
	}
	// The slider and transport share this index. Preserve real calendar
	// boundaries, but advance only when another group of files becomes visible.
	const bins = periods.filter(bin => bin.count > 0);
	let total = 0;
	for (const bin of bins) bin.total = total += bin.count;
	return {
		unit, bins, first, last, unknown,
		visible: (node, index) => index >= bins.length - 1 ||
			(dated(node[basis]) && node[basis] <= bins[index]?.end),
	};
}

export interface Detail {
	node: Node;
	degree: number;
	component: number;
	componentSize: number;
	/** Number of fragments left in this component if this note is removed. */
	branches: number;
	/** Pairs of other notes that would lose all paths to each other. */
	separatedPairs: number;
	neighbors: Node[];
}

export interface Insights {
	notes: number;
	links: number;
	components: number;
	largest: number;
	isolated: number;
	hubs: Node[];
	bridges: Node[];
	details: Map<string, Detail>;
}

/**
 * Analyze the induced subgraph of the supplied nodes. Graph already deduplicates
 * reciprocal links and excludes self loops. Avoid recursion even for deep vaults.
 */
export function analyze(nodes: Node[]): Insights {
	const index = new Map(nodes.map((n, i) => [n.id, i] as const));
	const details = new Map<string, Detail>();
	let edges = 0, isolated = 0, components = 0, largest = 0;
	const data = nodes.map(node => {
		const neighbors = node.neighbors.filter(n => index.has(n.id));
		edges += neighbors.length;
		if (!neighbors.length) isolated++;
		const detail = {node, degree: neighbors.length, component: 0, componentSize: 0,
			branches: 0, separatedPairs: 0, neighbors};
		details.set(node.id, detail);
		return detail;
	});

	// Iterative low-link traversal. Each child subtree with no route to an
	// ancestor becomes a separate fragment when its parent is removed.
	const seen = new Uint32Array(nodes.length);
	const low = new Uint32Array(nodes.length);
	const next = new Uint32Array(nodes.length);
	const subtree = new Uint32Array(nodes.length);
	const detached = new Uint32Array(nodes.length);
	for (let root = 0; root < nodes.length; root++) {
		if (seen[root]) continue;
		components++;
		const members = [root];
		const stack = [root];
		seen[root] = low[root] = subtree[root] = 1;
		while (stack.length) {
			const i = stack[stack.length - 1];
			if (next[i] < data[i].degree) {
				const j = index.get(data[i].neighbors[next[i]++].id)!;
				if (!seen[j]) {
					seen[j] = low[j] = members.push(j);
					subtree[j] = 1;
					stack.push(j);
				} else if (j !== stack[stack.length - 2]) {
					low[i] = Math.min(low[i], seen[j]);
				}
				continue;
			}
			stack.pop();
			if (!stack.length) break;
			const p = stack[stack.length - 1];
			low[p] = Math.min(low[p], low[i]);
			subtree[p] += subtree[i];
			if (low[i] >= seen[p]) {
				data[p].branches++;
				data[p].separatedPairs += detached[p] * subtree[i];
				detached[p] += subtree[i];
			}
		}
		largest = Math.max(largest, members.length);
		for (const i of members) {
			const d = data[i];
			d.component = components;
			d.componentSize = members.length;
			// Any remaining nodes form a single fragment on the parent side.
			const rest = members.length - detached[i] - 1;
			if (rest) d.branches++;
			d.separatedPairs += rest * detached[i];
		}
	}
	const hubs = nodes.filter((_, i) => data[i].degree >= 2);
	const bridges = nodes.filter((_, i) => data[i].branches > 1);
	const byDegree = (a: Node, b: Node) => details.get(b.id)!.degree - details.get(a.id)!.degree;
	const byImpact = (a: Node, b: Node) => details.get(b.id)!.separatedPairs - details.get(a.id)!.separatedPairs;
	const byId = (a: Node, b: Node) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
	hubs.sort((a, b) => byDegree(a, b) || byImpact(a, b) || byId(a, b));
	bridges.sort((a, b) => byImpact(a, b) || byDegree(a, b) || byId(a, b));
	return {notes: nodes.length, links: edges / 2, components, largest, isolated, hubs, bridges, details};
}

/** A shortest undirected path, endpoints included. Missing or disconnected gives []. */
export function shortestPath(insights: Insights, from: string, to: string): Node[] {
	const {details} = insights;
	const start = details.get(from);
	if (!start || start.component !== details.get(to)?.component) return [];
	const queue = [start.node];
	const previous = new Map<string, Node | undefined>([[from, undefined]]);
	for (let i = 0; i < queue.length; i++) {
		const node = queue[i];
		if (node.id === to) {
			const path: Node[] = [];
			for (let n: Node | undefined = node; n; n = previous.get(n.id)) path.push(n);
			return path.reverse();
		}
		for (const neighbor of details.get(node.id)!.neighbors) {
			if (previous.has(neighbor.id)) continue;
			previous.set(neighbor.id, node);
			queue.push(neighbor);
		}
	}
	return [];
}
