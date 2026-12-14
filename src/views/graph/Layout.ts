import type { ForceGraph3DInstance } from "3d-force-graph";
import { communities } from "../../graph/Communities";
import type { Star as Node } from "../../graph/Atlas";

type Spring = {source: Node; target: Node};
// The graph wrapper exposes untyped D3 accessors. Narrow only the forces we configure.
interface SpringForce {
	(alpha: number): void;
	distance(accessor: (edge: Spring) => number): void;
	strength(accessor: (edge: Spring) => number): void;
}
interface ChargeForce {
	(alpha: number): void;
	strength(accessor: (node: Node) => number): void;
	distanceMax(value: number): ChargeForce;
	distanceMin(value: number): ChargeForce;
	theta(value: number): ChargeForce;
}
type Body = Node & {vx: number; vy: number; vz: number};

// A single strong spring per edge makes index notes collapse their neighborhoods.
// Give busy hubs longer, softer springs. The finite charge radius keeps small
// disconnected components from pushing each other all the way off the map.
export function configureLayout(graph: ForceGraph3DInstance, nodes: Node[], spacing: number) {
	const scale = .4 + spacing * .1;
	const groups = communities(nodes);
	const same = (a: Node,b: Node) => groups.get(a.id) === groups.get(b.id);
	const centers = new Float32Array(4 * nodes.length);
	const slots = nodes.map(n => groups.get(n.id)! * 4);
	const links = graph.d3Force("link") as SpringForce;
	links.distance(({source, target}: Spring) => {
		const degree = Math.max(source.links.length, target.links.length);
		return scale * (same(source,target) ? 38 + 6 * Math.log2(1 + degree) : 240);
	});
	links.strength(({source, target}: Spring) => {
		const a = source.links.length, b = target.links.length;
		return (same(source,target) ? .62 : .048) / (Math.max(1, Math.min(a,b)) * Math.sqrt(1 + Math.max(a,b) * .035));
	});
	const charge = graph.d3Force("charge") as ChargeForce;
	charge.strength((n: Node) => (n.links.length ? -102 : -22) * scale * scale);
	charge.distanceMax(165 * scale).distanceMin(12 * scale).theta(1.06);
	const bound = Math.max(120, Math.cbrt(nodes.length) * 26) * scale;
	graph.d3Force("contain", alpha => {
		centers.fill(0);
		for (let i = 0; i < nodes.length; i++) {
			const k = slots[i], n = nodes[i];
			centers[k] += n.x || 0;
			centers[k+1] += n.y || 0;
			centers[k+2] += n.z || 0;
			centers[k+3]++;
		}
		for (let i = 0; i < nodes.length; i++) {
			const k = slots[i], n = nodes[i] as Body;
			const x = n.x || 0, y = n.y || 0, z = n.z || 0;
			// A soft, elongated boundary leaves more room along the long axis.
			// Z gets the same freedom as Y, including when viewed from the side.
			const r = Math.sqrt(.19*x*x + y*y + z*z);
			const members = centers[k+3];
			if (members > 1) {
				const tight = alpha * .17;
				n.vx += (centers[k] / members - x) * tight;
				n.vy += (centers[k+1] / members - y) * tight;
				n.vz += (centers[k+2] / members - z) * tight;
			}
			const pull = alpha * ((n.links.length ? .007 : .033) +
				(r > bound ? .36 * (1 - bound/r) : 0));
			n.vx -= pull * x * .17;
			n.vy -= pull * y;
			n.vz -= pull * z;
		}
	});
}
