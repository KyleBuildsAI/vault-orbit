import type { Field } from "./Atlas";
import type { Star as Node } from "./Atlas";
import { analyze, Basis, timeline } from "./History";
import type { Options } from "../Preferences";

// Work on a fixed layout. Rewinding hides objects without changing the forces,
// so a given note stays in the same place when the viewer moves through time.
export class Slice {
	nodes: Node[] = [];
	shown: Node[] = [];
	ordered: Node[] = [];
	private ranks = new Map<Node, number>();
	private totals: number[] = [];
	private hubs: Node[] = [];
	labelCandidates() {
		const candidates: Node[] = [];
		for (const node of this.hubs) {
			if (!this.visible(node)) continue;
			let degree = 0;
			for (const n of node.neighbors) {
				if (this.visible(n) && ++degree === 2) {
					candidates.push(node);
					break;
				}
			}
			if (candidates.length === 24) break;
		}
		return candidates;
	}
	private analysis?: ReturnType<typeof analyze>;
	get info() { return this.analysis ??= analyze(this.shown); }
	get links() { return this.totals[this.shown.length] || 0; }
	visible(node: Node) { return (this.ranks.get(node) ?? Infinity) < this.shown.length; }
	time = timeline([]);
	index = 0;
	basis: Basis = "created";
	get end() { return Math.max(0, this.time.bins.length - 1); }
	private exact = 0;
	get full() { return !this.exact && this.shown.length === this.nodes.length; }
	get cutoff() { return this.exact || Math.min(this.time.last, this.time.bins[this.index]?.end || 0); }
	get next() {
		// A calendar pick can stop halfway through an active week or month.
		const pending = this.shown.length < this.time.bins[this.index]?.total;
		return pending ? this.index : Math.min(this.end, this.index + 1);
	}

	load(graph: Pick<Field, "nodes">, filters: Options, basis = this.basis) {
		const keepDate = !this.full && basis === this.basis ? this.cutoff : 0;
		const include = (node: Node) => filters.doShowAttachments || !node.isAttachment;
		this.nodes = graph.nodes.filter(n => include(n) && (filters.doShowOrphans || n.neighbors.some(include)));
		this.basis = basis;
		this.time = timeline(this.nodes, basis);
		// One stable order for playback, hit testing and the two GPU batches.
		// Break timestamp ties by path without inventing dates for tied notes.
		const stamp = (n: Node) => n[basis] > 0 && n[basis] <= this.time.last ? n[basis] : Infinity;
		this.ordered = this.nodes.slice().sort((a,b) => stamp(a) - stamp(b) || (a.id < b.id ? -1 : 1));
		this.hubs = this.nodes.filter(n => n.neighbors.length >= 2).sort((a,b) => b.neighbors.length - a.neighbors.length);
		this.ranks.clear();
		this.totals = [0];
		this.ordered.forEach((node, i) => {
			let edges = this.totals[i];
			for (const other of node.neighbors) if (this.ranks.has(other)) edges++;
			this.ranks.set(node, i);
			this.totals.push(edges);
		});
		this.shown = [];
		this.analysis = undefined;
		this.seek(keepDate && keepDate < this.time.first ? 0 : this.end, keepDate);
	}

	seek(index: number, through = 0, take?: number) {
		this.index = Math.max(0, Math.min(this.end, index));
		this.exact = through >= this.time.first && through < this.time.last ? through : 0;
		if (this.exact) {
			// Between active periods, anchor the playhead to the preceding bar.
			const after = this.time.bins.findIndex(b => b.start > through);
			this.index = after < 0 ? this.end : Math.max(0, after - 1);
		}
		let count = take ?? (this.index === this.end ? this.nodes.length : this.time.bins[this.index].total);
		if (this.exact && take === undefined) {
			count = this.time.bins[this.index].total;
			while (count && this.ordered[count-1][this.basis] > this.exact) count--;
		}
		if (count === this.shown.length) return;
		this.analysis = undefined;
		if (count < this.shown.length) this.shown.length = count;
		while (this.shown.length < count) this.shown.push(this.ordered[this.shown.length]);
	}
}
