import type { Star as Node } from "../../graph/Atlas";
import type { Stage } from "./Stage";
import { title } from "./Ui";
import { CanvasTexture, Mesh, PlaneGeometry, ShaderMaterial, Vector2, Vector3 } from "three";

interface Box { x: number; y: number; w: number }

const font = '500 12px Inter, "Segoe UI", sans-serif';

// Paint each tag only when its text or placement changes. Its anchor is
// projected by the same camera and in the same draw as the graph. Moving
// the camera no longer generates DOM mutations or a second compositor pass.
class Tag {
	private canvas = document.createElement("canvas");
	private brush = this.canvas.getContext("2d")!;
	private texture = new CanvasTexture(this.canvas);
	private key = "";
	readonly pin = new Vector3();
	private shift = new Vector2();
	readonly mesh: Mesh<PlaneGeometry, ShaderMaterial>;

	constructor(plane: PlaneGeometry, viewport: Vector2) {
		this.canvas.width = 464;
		this.canvas.height = 112;
		this.texture.premultiplyAlpha = true;
		this.brush.scale(2, 2);
		this.brush.font = font;
		this.mesh = new Mesh(plane, new ShaderMaterial({
			uniforms: { label: {value: this.texture}, pin: {value: this.pin}, shift: {value: this.shift}, viewport: {value: viewport} },
			transparent: true, premultipliedAlpha: true, depthTest: false, depthWrite: false,
			vertexShader: `
				uniform vec3 pin;
				uniform vec2 shift, viewport;
				varying vec2 coord;
				void main() {
					coord = uv;
					vec4 clip = projectionMatrix * modelViewMatrix * vec4(pin, 1.);
					clip.xy += (position.xy * vec2(232., 56.) + shift) * 2. / viewport * clip.w;
					gl_Position = clip;
				}
			`,
			fragmentShader: `
				uniform sampler2D label;
				varying vec2 coord;
				void main() { gl_FragColor = texture2D(label, coord); }
			`,
		}));
		this.mesh.frustumCulled = false;
		this.mesh.renderOrder = 3;
		this.mesh.raycast = () => {};
		this.mesh.visible = false;
	}

	paint(name: string, dx: number, dy: number, w: number, pad: number, color: string) {
		const key = [name, dx, dy, w, pad, color].join("|");
		if (key === this.key) return;
		this.key = key;
		const ctx = this.brush;
		ctx.clearRect(0, 0, 232, 56);
		const x = dx < 0 ? 2 : 230 - w, y = dy < 0 ? 13 : 43;
		const ox = x - dx, oy = y - dy;
		this.shift.set(116 - ox, oy - 28);
		const end = dx < 0 ? dx + w : dx;
		const scale = pad / Math.hypot(end, dy);
		ctx.beginPath();
		ctx.moveTo(ox + end * scale, oy + dy * scale);
		ctx.lineTo(ox + end, y);
		ctx.strokeStyle = color;
		ctx.globalAlpha = .64;
		ctx.stroke();
		ctx.globalAlpha = 1;
		ctx.beginPath();
		const left = x + .5, right = x + w - .5, top = y - 10.5, bottom = y + 10.5;
		ctx.moveTo(left + 5.5, top);
		ctx.arcTo(right, top, right, bottom, 5.5);
		ctx.arcTo(right, bottom, left, bottom, 5.5);
		ctx.arcTo(left, bottom, left, top, 5.5);
		ctx.arcTo(left, top, right, top, 5.5);
		ctx.closePath();
		ctx.fillStyle = "#111217";
		ctx.fill();
		ctx.strokeStyle = "#3b3d4b";
		ctx.stroke();
		let text = name;
		if (ctx.measureText(name).width > w - 14) {
			const chars = Array.from(name);
			let lo = 0, hi = Math.min(chars.length, 128);
			while (lo < hi) {
				const mid = Math.ceil((lo + hi) / 2);
				if (ctx.measureText(chars.slice(0, mid).join("") + "…").width <= w - 14) lo = mid;
				else hi = mid - 1;
			}
			text = chars.slice(0, lo).join("") + "…";
		}
		ctx.fillStyle = "#d4d5df";
		ctx.fillText(text, x + 7, y + 4);
		this.texture.needsUpdate = true;
	}

	dispose() {
		this.mesh.removeFromParent();
		this.texture.dispose();
		this.mesh.material.dispose();
	}
}

export class Labels {
	private plane = new PlaneGeometry(1, 1);
	private viewport = new Vector2();
	private pool = Array.from({length: 12}, () => new Tag(this.plane, this.viewport));
	private last = -Infinity;
	private plan: {node: Node; dx: number; dy: number; width: number}[] = [];
	private selected?: Node[];
	private enabled = false;
	private widths = new Map<string, number>();
	private sides = new Map<string, number>();
	private measure = document.createElement("canvas").getContext("2d")!;

	constructor(private f: Stage) {
		this.measure.font = font;
		for (const tag of this.pool) f.instance.scene().add(tag.mesh);
	}

	destroy() {
		for (const tag of this.pool) tag.dispose();
		this.plane.dispose();
	}

	draw() {
		const now = performance.now();
		// Reconsider collisions occasionally, but project every anchor at the
		// very same camera pose as the WebGL pass. No rounded pixel steps.
		const show = !this.f.silent && this.f.settings.labels;
		if (now - this.last >= 165 || this.selected !== this.f.selected || this.enabled !== show) {
			this.last = now;
			this.selected = this.f.selected;
			this.enabled = show;
			this.place();
		}
		const {width, height, panelWidth, inset, over} = this.f;
		this.viewport.set(width, height);
		for (let i = 0; i < this.plan.length; i++) {
			const {node, dx, dy, width: tagWidth} = this.plan[i];
			const tag = this.pool[i];
			const p = this.f.project(node);
			const x = p.x + dx, y = p.y + dy;
			const hidden = node === over || !this.f.slice.visible(node) || Math.abs(p.z) > 1 ||
				x < 2 || x + tagWidth > width - panelWidth || y < 70 || y > height - inset;
			tag.mesh.visible = !hidden;
			if (!hidden) tag.pin.set(node.x || 0, node.y || 0, node.z || 0);
		}
	}

	private place() {
		const {width, height, selected, slice, panelWidth, inset} = this.f;
		const room = width - panelWidth;
		const max = selected.length ? this.pool.length : Math.min(8, Math.max(2, Math.floor(room * height / 145000)));
		const placed: Box[] = [];
		const sample: {x: number; y: number}[] = [];
		const show = this.enabled;
		const candidates = !show ? [] : selected.length ? selected.slice(0, this.pool.length) : slice.labelCandidates();
		this.plan.length = 0;
		if (show) {
			const stride = Math.max(1, Math.ceil(slice.shown.length / 360));
			for (let i = 0; i < slice.shown.length; i += stride) {
				const pos = this.f.project(slice.shown[i]);
				if (pos.z >= -1 && pos.z <= 1) sample.push(pos);
			}
		}
		const sides = new Map<string, number>();
		if (show) for (const n of candidates) {
			if (placed.length >= max) break;
			const p = this.f.project(n);
			if (Math.abs(p.z) > 1 || p.y < 64 || p.y > height - inset || p.x < 0 || p.x > room) continue;
			const name = title(n);
			const w = this.widths.get(name) ?? Math.min(182, Math.ceil(this.measure.measureText(name).width) + 14);
			this.widths.set(name, w);
			let score = Infinity, box: Box | undefined;
			let best = 0;
			for (let side = 0; side < 8; side++) {
				const dx = side < 4 ? 1 : -1;
				const dy = side % 2 ? 1 : -1;
				const gap = room < 530 ? 18 : 43;
				const x = p.x + dx * gap - (dx < 0 ? w : 0);
				const y = p.y + dy * (side % 4 < 2 ? gap * .88 : gap * .24);
				if (x < 9 || x + w > room - (panelWidth ? 30 : 112) || y < 82 || y > height - inset - 20) continue;
				if (placed.some(b => Math.abs(b.y - y) < 40 && b.x < x+w+12 && x < b.x+b.w+12)) continue;
				let cost = this.sides.get(n.id) === side ? -12 : 0;
				if (side % 4 >= 2) cost += .45;
				if ((p.x - room / 2) * dx < 0) cost += .6;
				if ((p.y - height / 2) * dy < 0) cost += .4;
				for (const star of sample) {
					if (star.x < x - 8 || star.x > x + w + 8 || Math.abs(star.y - y) > 18) continue;
					cost += 1;
				}
				if (cost < score) {
					score = cost;
					box = {x, y, w};
					best = side;
				}
			}
			if (!box) continue;
			sides.set(n.id, best);
			// Reconstruct exact offsets so subpixel camera movement never
			// invalidates a cached texture through floating point roundoff.
			const gap = room < 530 ? 18 : 43;
			const dx = best < 4 ? gap : -gap - w;
			const dy = (best % 2 ? gap : -gap) * (best % 4 < 2 ? .88 : .24);
			this.pool[placed.length].paint(name, dx, dy, w, selected.length ? 14 : 6, this.f.color(n));
			this.plan.push({node: n, dx, dy, width: w});
			placed.push(box);
		}
		this.sides = sides;
		for (let i = placed.length; i < this.pool.length; i++) this.pool[i].mesh.visible = false;
	}
}
