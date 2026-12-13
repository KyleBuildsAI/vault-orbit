import { communities } from "./Communities";
import type { Star as Node } from "./Atlas";

const tones = ["#aa83ff", "#42caff", "#ff679c", "#42eec3", "#ffab56", "#678aff", "#ec7bff", "#b0e975", "#ff7f6b", "#43ecf9", "#ffda72"];

// Keep the same colors as the timeline advances. Give the largest hub
// neighborhoods distinct hues before reusing a color on smaller groups.
export function neighborhoodColors(nodes: Node[]) {
	const groups = communities(nodes);
	const size = new Map<number, number>();
	for (const id of groups.values()) size.set(id, (size.get(id) ?? 0) + 1);
	const ranked = [...size.keys()].sort((a,b) => size.get(b)! - size.get(a)! || a-b);
	const palette = new Map(ranked.map((id,i) => [id, tones[i % tones.length]]));
	return new Map(nodes.map(n => [n.id, n.links.length ? palette.get(groups.get(n.id)!)! : "#8c9cc8"]));
}
