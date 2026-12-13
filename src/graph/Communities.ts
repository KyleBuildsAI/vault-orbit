import type { Star as Node } from "./Atlas";

// Local modularity moves group notes that link to one another more often
// than their degrees predict. These groups never add links to the vault.
export function communities(nodes: Node[]) {
	const index = new Map(nodes.map((n,i) => [n,i]));
	const labels = nodes.map((_,i) => i);
	const degree = nodes.map(n => n.neighbors.length);
	const totals = degree.slice();
	const mass = totals.reduce((a,b) => a+b, 0);
	if (mass) for (let pass = 0; pass < 10; pass++) {
		let moved = false;
		for (let i = 0; i < nodes.length; i++) {
			if (!degree[i]) continue;
			const adjacent = new Map<number, number>();
			for (const other of nodes[i].neighbors) {
				const j = index.get(other);
				if (j === undefined) continue;
				const label = labels[j];
				adjacent.set(label, (adjacent.get(label) || 0) + 1);
			}
			const old = labels[i];
			totals[old] -= degree[i];
			let best = old;
			const gain = (k: number) => (adjacent.get(k) || 0) - totals[k] * degree[i] / mass;
			let score = gain(best);
			for (const k of adjacent.keys()) {
				const candidate = gain(k);
				if (candidate > score + 1e-8) { best = k; score = candidate; }
			}
			totals[best] += degree[i];
			labels[i] = best;
			if (old !== best) moved = true;
		}
		if (!moved) break;
	}
	return new Map(nodes.map((n,i) => [n.id,labels[i]]));
}
