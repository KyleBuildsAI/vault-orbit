import { Euler, Quaternion, Vector3 } from "three";
import type { Star as Node } from "../../graph/Atlas";

export const point = (n: Node) => new Vector3(n.x || 0, n.y || 0, n.z || 0);

// In camera space each point imposes bounds on where the camera can sit.
// Intersect the horizontal and vertical constraints for a perspective fit.
export function fit(points: Vector3[], tx: number, ty: number) {
	let left = Infinity, bottom = Infinity, right = -Infinity, top = -Infinity;
	let front = -Infinity, back = Infinity;
	for (const {x,y,z} of points) {
		left = Math.min(left, x - z * tx);
		right = Math.max(right, x + z * tx);
		bottom = Math.min(bottom, y - z * ty);
		top = Math.max(top, y + z * ty);
		front = Math.max(front, z);
		back = Math.min(back, z);
	}
	const center = new Vector3((left + right) / 2, (bottom + top) / 2, (front + back) / 2);
	const z = Math.max((right - left) / (2 * tx), (top - bottom) / (2 * ty), front + 38);
	return { center, distance: z - center.z };
}

// Pick an opening angle with high screen coverage and few projected overlaps.
// Sampling caps startup work independently of vault size.
export function openingAngle(nodes: Node[], tx: number, ty: number) {
	const sample: Vector3[] = [];
	for (let i = 0; i < nodes.length; i += Math.ceil(nodes.length / 640)) sample.push(point(nodes[i]));
	const occupied = new Uint8Array(48 * 32);
	const best = new Quaternion();
	let score = 0;
	for (let i = 0; i < 180; i++) {
		const angle = new Quaternion().setFromEuler(new Euler(i * 1.417, i * 2.4, i * .736));
		const pts = sample.map(p => p.clone().applyQuaternion(angle));
		const {center, distance} = fit(pts, tx, ty);
		occupied.fill(0);
		let value = 0, sumX = 0, sumY = 0;
		for (const p of pts) {
			p.sub(center);
			const x = p.x / ((distance - p.z) * tx);
			const y = p.y / ((distance - p.z) * ty);
			const cell = Math.floor((x + 1) * 23.99) + Math.floor((y + 1) * 15.99) * 48;
			if (!occupied[cell]) value++;
			occupied[cell] = 1;
			value += tx > ty ? 1.45 * x*x + .35 * y*y : 1.45 * y*y + .35 * x*x;
			sumX += x;
			sumY += y;
		}
		value -= 1.65 * Math.hypot(sumX, sumY);
		if (value > score) {
			score = value;
			best.copy(angle);
		}
	}
	return best;
}
