// Vault metadata is immutable between scans. Each viewport gets its own physics
// objects so layout forces and dragging can never mutate another graph.
export type RecordData = {
	path: string;
	name: string;
	isAttachment: boolean;
	created: number;
	modified: number;
	fromProperty: boolean;
	tags: string[];
};

export type Star = RecordData & {
	id: string;
	neighbors: Star[];
	links: Arc[];
	x?: number; y?: number; z?: number;
	vx?: number; vy?: number; vz?: number;
};

export type Arc = {
	source: string | Star;
	target: string | Star;
	ends: [Star, Star];
};

export function dateOf(value: unknown): number {
	if (typeof value !== "string") return 0;
	const iso = value.trim();
	if (!/^\d{4}-\d\d-\d\d([ T]\d\d:\d\d(:\d\d(\.\d+)?)?(Z|[+-]\d\d:?\d\d)?)?$/.test(iso)) return 0;
	const calendar = iso.substring(0, 10);
	const check = Date.parse(calendar + "T00:00:00Z");
	if (!Number.isFinite(check) || new Date(check).toISOString().slice(0, 10) !== calendar) return 0;
	const stamp = Date.parse(iso.length > 10 ? iso : calendar + "T00:00:00");
	return Number.isFinite(stamp) && stamp > 0 ? stamp : 0;
}

export type Field = { nodes: Star[]; links: Arc[]; lookup: Map<string,Star> };

export class Atlas {
	private entries = new Map<string,RecordData>();
	private adjacent = new Map<string,Set<string>>();

	constructor(files: Iterable<RecordData>, references: Record<string, Record<string,number>>) {
		for (const info of files) {
			this.entries.set(info.path, info);
			this.adjacent.set(info.path, new Set());
		}
		for (const [path, targets] of Object.entries(references)) {
			const near = this.adjacent.get(path);
			if (!near) continue;
			for (const neighbor in targets) {
				if (path === neighbor || !Object.hasOwn(targets, neighbor)) continue;
				const reverse = this.adjacent.get(neighbor);
				if (!reverse) continue;
				reverse.add(path);
				near.add(neighbor);
			}
		}
	}

	field(center?: string): Field {
		const lookup = new Map<string,Star>();
		const links: Arc[] = [];
		const paths = center === undefined ? this.entries.keys() : [center, ...(this.adjacent.get(center) ?? [])];
		for (const path of paths) {
			const info = this.entries.get(path);
			if (!info) continue;
			const star: Star = { ...info, id: path, neighbors: [], links: [] };
			// Connect to already placed vertices only. Each pair appears once
			// even if there were repeated backlinks or reciprocal embeds.
			for (const other of this.adjacent.get(path)!) {
				const placed = lookup.get(other);
				if (!placed) continue;
				const arc: Arc = { source: other, target: path, ends: [placed,star] };
				links.push(arc);
				placed.links.push(arc);
				star.links.push(arc);
				placed.neighbors.push(star);
				star.neighbors.push(placed);
			}
			lookup.set(path, star);
		}
		return { lookup, links, nodes: Array.from(lookup.values()) };
	}
}

// A metadata edit only needs a new timeline and search index. A changed edge
// needs a new simulation, with surviving stars seeded from the previous view.
export function reconcile(current: Field, next: Field) {
	let different = current.nodes.length !== next.nodes.length || current.links.length !== next.links.length;
	let metadata = false;
	for (const incoming of next.nodes) {
		const here = current.lookup.get(incoming.id);
		if (!here) { different = true; continue; }
		incoming.x = here.x;
		incoming.y = here.y;
		incoming.z = here.z;
		if (different) continue;
		different = here.neighbors.length !== incoming.neighbors.length ||
			here.neighbors.some((n,i) => incoming.neighbors[i].id !== n.id);
		if (here.modified !== incoming.modified || here.created !== incoming.created ||
			here.name !== incoming.name || here.fromProperty !== incoming.fromProperty ||
			here.tags.length !== incoming.tags.length || here.tags.some((tag,i) => tag !== incoming.tags[i])) {
			metadata = true;
		}
	}
	if (different) return "layout";
	if (!metadata) return "same";
	for (const { id, modified, created, tags, fromProperty, name } of next.nodes) {
		Object.assign(current.lookup.get(id)!, { modified, created, tags, fromProperty, name });
	}
	return "dates";
}
