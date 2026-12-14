import type { ForceGraph3DInstance } from "3d-force-graph";
import {
	BufferGeometry, Color, CustomBlending, DynamicDrawUsage, Float32BufferAttribute, InstancedBufferAttribute,
	InstancedBufferGeometry, Mesh, MeshBasicMaterial, OneFactor,
	OneMinusSrcAlphaFactor, OneMinusSrcColorFactor, Points, ShaderMaterial, Sphere, Vector2, Vector3,
} from "three";
import type { Star as Node } from "../../graph/Atlas";
import type { Arc as Link } from "../../graph/Atlas";
import type { Slice } from "../../graph/Slice";
import { Glass } from "./Glass";

interface Style {
	color: (node: Node) => string;
	slice: Slice;
	picking: () => boolean;
	focus: (node: Node) => number;
	linkFocus: (link: Link) => number;
	dust?: () => boolean;
	onFrame?: () => void;
}

// D3 replaces string endpoints with node objects as it starts.
type Edge = { source: Node | string; target: Node | string };

// A fixed seed keeps the backdrop stationary on graph refresh. Far-shell
// particles remain smaller and dimmer than even a distant or unfocused note.
function backdrop() {
	let seed = 41;
	const random = () => ((seed = Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
	const positions: number[] = [];
	for (let i = 0; i < 3400; i++) {
		const longitude = random() * 2 * Math.PI;
		const z = random() * 2 - 1;
		const r = Math.sqrt(1 - z * z);
		const depth = 20000 + random() * 35000;
		positions.push(Math.cos(longitude) * r * depth, Math.sin(longitude) * r * depth, z * depth);
	}
	const geometry = new BufferGeometry();
	geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
	const material = new ShaderMaterial({
		transparent: true, depthWrite: false, depthTest: false,
		uniforms: { pixelRatio: { value: 1 } },
		vertexShader: `
			uniform float pixelRatio;
			varying float strength;
			void main() {
				strength = 1. - smoothstep(20000., 55000., length(position));
				gl_PointSize = pixelRatio * (.9 + .65 * strength);
				gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
			}
		`,
		fragmentShader: `
			varying float strength;
			void main() {
				float glow = 1. - smoothstep(.12, .66, length(gl_PointCoord - .5));
				gl_FragColor = vec4(.64, .75, 1., glow * (.09 + .13 * strength));
			}
		`,
	});
	const field = new Points(geometry, material);
	field.frustumCulled = false;
	field.raycast = () => {};
	field.renderOrder = -1;
	return field;
}

// Match the taper at each link endpoint to its sphere's apparent size.
const projectedRadius = `
	float sphereSize(float radius, float depth) {
		float px = radius * viewport.y * projectionMatrix[1][1] * .5 / max(depth, .1);
		return clamp(px, 1.55, 4.) + 70. * (1. - exp(-max(0., px - 4.) / 70.));
	}
`;

// Each star is a camera-facing quad. Its radius is in world units. The minimum
// footprint keeps far-away notes legible and the corona is integrated analytically.
const starVertex = `
	uniform vec2 viewport;
	${projectedRadius}
	uniform float elapsed, translucency;
	attribute vec3 origin, tint;
	attribute float radius, focus, appeared, hub;
	varying vec3 hue, eye;
	varying vec2 p, field;
	varying float level, size, age, haze, detail;
	void main() {
		vec4 worldView = modelViewMatrix * vec4(origin, 1.);
		vec4 clip = projectionMatrix * worldView;
		eye = -worldView.xyz;
		size = sphereSize(radius, clip.w);
		if (focus > 1.5) size = max(size, 5.);
		else if (focus > 0.5) size = max(size, 3.);
		age = clamp((elapsed - appeared) / .75, 0., 1.);
		size *= mix(.28, 1., smoothstep(0., .38, age));
		detail = mix(smoothstep(8., 15., size), smoothstep(2.9, 6.2, size), smoothstep(0., .25, translucency));
		haze = hub * (1. - smoothstep(3., 10., size));
		field = position.xy;
		#ifdef GLASS_PASS
			if (detail <= 0.) {
				gl_Position = vec4(2., 2., 2., 1.);
				return;
			}
			// Keep an inspected note visible through overlapping, muted nodes.
			if (focus > 1.5 && clip.z > 0. && clip.z <= clip.w) clip.z *= .5;
			p = position.xy * (1. + 1. / size);
		#else
			// Bound overdraw when a sphere is close to the camera.
			float extent = size < 18. ? 5.5 : 1. + 24. / size;
			p = position.xy * max(extent, 48. * sqrt(haze) / size);
		#endif
		clip.xy += p * size * 2. / viewport * clip.w;
		gl_Position = clip;
		hue = tint;
		level = focus;
	}
`;

const starFragment = `
	varying vec3 hue;
	varying vec2 p, field;
	varying float level, size, age, haze, detail;
	void main() {
		float r2 = dot(p,p);
		float r = sqrt(r2);
		float aa = .64 / size;
		float disc = 1. - smoothstep(1. - aa, 1. + aa, r);
		float core = exp(-r2 * 5.8);
		vec3 pigment = mix(hue, hue * hue, .67);
		vec3 plasma = mix(pigment, vec3(1.), .94 * core + .05);
		// A point source has a halo. On a resolved surface keep only a trace
		// just outside the silhouette, independent of the sphere's diameter.
		float nearFade = smoothstep(1.8, 13., size);
		float outside = max(0., r - 1.) * size;
		float soft = (.36 * exp(-r2 * .76) + .095 * exp(-r2 * .14)) * (1. - smoothstep(8., 22., outside));
		float trace = .036 * exp(-outside * outside * .065);
		vec3 glow = pigment * mix(soft, trace, nearFade);
		// A faint inner rim gives nearby lenses a surface to reflect without
		// covering the links they will refract. The glass pass replaces it.
		float opacity = 1. - detail;
		float rim = smoothstep(.79 - aa, .96, r);
		vec3 shell = pigment * (.074 + .41 * rim);
		vec3 light = mix(glow, mix(shell, plasma, opacity), disc);
		if (haze > 0.) {
			// A drifting viewpoint sees a small asymmetric veil around the
			// most connected notes. The pattern stays anchored to the star.
			vec2 q = field;
			q.y += .16 * sin(5. * q.x + hue.g * 6.) + q.x * (hue.b - hue.r) * .6;
			float veil = exp(-5. * dot(q, q) - 5. * q.y * q.y);
			float fade = 1. - smoothstep(.65, 1., length(field));
			light += pigment * haze * (1. - disc) * fade * (.057 * veil + .077 * exp(-r2 * .032));
		}
		if (age < 1.) {
			float wave = (r - 1.) * max(1., size / 5.) - 3.8 * age * (2. - age);
			light += (glow * 1.8 + hue * .46 * exp(-wave * wave * 5.)) * (1. - age) * (1. - nearFade * .86);
		}
		if (level < -.5) light *= .15;
		if (level > .5) light += glow * .48 * (1. - disc) * (1. - nearFade);
		if (level > 1.5) {
			float ring = 1. - smoothstep(.2, 1.15, abs((r - 1.) * size - min(9., size * .92)));
			light += ring * mix(hue, vec3(1.), .25) * mix(.87, .58, nearFade);
		}
		float alpha = max(light.r, max(light.g, light.b));
		gl_FragColor = vec4(light, max(disc * opacity * step(-.5, level), alpha)) * smoothstep(0., .18, age);
	}
`;

// Extrude into screen-space strips instead of GL_LINES, whose width is
// driver-dependent. Near-plane clipping avoids streaks while flying through.
const linkVertex = `
	uniform vec2 viewport;
	${projectedRadius}
	uniform float width;
	attribute vec3 start, finish, colorA, colorB;
	attribute vec2 radii;
	attribute float focus, phaseShift, appeared;
	uniform float elapsed;
	varying vec3 hue;
	varying vec2 fade;
	varying float lateral, level, along, span, offset;
	void main() {
		vec4 a = projectionMatrix * modelViewMatrix * vec4(start, 1.);
		vec4 b = projectionMatrix * modelViewMatrix * vec4(finish, 1.);
		float da = a.z + a.w;
		float db = b.z + b.w;
		if (da < 0. && db < 0.) {
			gl_Position = vec4(2., 2., 2., 1.);
			return;
		}
		if (da < 0.) a = mix(a,b,da/(da-db));
		if (db < 0.) b = mix(b,a,db/(db-da));
		vec2 dir = (b.xy / b.w - a.xy / a.w) * viewport;
		vec2 normal = vec2(-dir.y, dir.x) / max(length(dir), .0001);
		float t = .5 + .5 * position.x;
		vec4 clip = mix(a / a.w,b / b.w,t);
		lateral = position.y * 4.;
		clip.xy += normal * lateral * width * 2. / viewport;
		gl_Position = clip;
		hue = mix(colorA, colorB, t) * smoothstep(.04, .36, elapsed - appeared);
		level = focus;
		span = .5 * length(dir);
		// Taper only the attached lines. Unrelated lines behind a glass
		// sphere remain visible across its entire diameter.
		vec2 ends = vec2(sphereSize(radii.x, a.w), sphereSize(radii.y, b.w));
		fade = max(vec2(.001), min(vec2(span * .38), max(vec2(6.), ends * 1.16)));
		along = t;
		offset = phaseShift;
	}
`;

const linkFragment = `
	uniform float elapsed, count, pulseSize, clarity;
	varying vec3 hue;
	varying vec2 fade;
	varying float lateral, level, along, span, offset;
	void main() {
		float r2 = lateral * lateral;
		float line = exp(-r2 * 2.75);
		float glow = exp(-r2 * .26);
		float power = level < -.5 ? .037 : (level > .5 ? .57 : .31 * clarity * (1. - .62 * smoothstep(65., 265., span)));
		vec3 light = hue * power * (line + glow * .16);
		if (count > .5 && level > .5 && span > 8.) {
			// Preserve spacing as the camera moves. Subpixel filaments carry
			// narrow, tapered pulses without generating any particle meshes.
			float frequency = min(count, max(1., span / 44.));
			float phase = fract(along * frequency + offset - elapsed * .76) - .5;
			float distancePx = phase * span / frequency;
			float lead = distancePx / (phase > 0. ? pulseSize : 3. * pulseSize);
			float pulse = exp(-lead * lead) * (exp(-r2 * 1.65) + .24 * glow);
			light += mix(hue, vec3(1.), .78) * pulse;
		}
		light *= smoothstep(0., 1., min(along / fade.x, (1. - along) / fade.y) * span);
		gl_FragColor = vec4(light, max(light.r, max(light.g, light.b)));
	}
`;

function quad() {
	const geometry = new InstancedBufferGeometry();
	geometry.setIndex([0, 1, 2, 0, 2, 3]);
	geometry.setAttribute("position", new Float32BufferAttribute([
		-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0,
	], 3));
	geometry.instanceCount = 0;
	return geometry;
}

class Batch {
	readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>;
	private capacity = 0;

	constructor(vertexShader: string, fragmentShader: string, private fields: Record<string, number>) {
		this.mesh = new Mesh(quad(), new ShaderMaterial({
			vertexShader, fragmentShader,
			uniforms: { viewport: { value: new Vector2() }, width: { value: 1 } },
			transparent: true, depthWrite: false, depthTest: false,
			// Screen blending accumulates light but keeps dense clusters in gamut.
			blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcColorFactor,
			blendSrcAlpha: OneFactor, blendDstAlpha: OneMinusSrcAlphaFactor,
		}));
		this.mesh.frustumCulled = false;
		this.mesh.raycast = () => {};
	}

	reserve(count: number) {
		if (count <= this.capacity) return;
		this.capacity = Math.max(count, this.capacity * 2, 32);
		this.mesh.geometry.dispose();
		const geometry = this.mesh.geometry = quad();
		for (const [key, size] of Object.entries(this.fields)) {
			const attr = new InstancedBufferAttribute(new Float32Array(this.capacity * size), size);
			geometry.setAttribute(key, attr.setUsage(DynamicDrawUsage));
		}
	}

	dispose() {
		this.mesh.removeFromParent();
		this.mesh.geometry.dispose();
		this.mesh.material.dispose();
	}
}

function nodeRadius(node: Node, size: number) {
	return size * Math.cbrt(10) * (.82 + Math.min(.5, node.neighbors.length * .035));
}

export class Starlight {
	private stars = new Batch(starVertex, starFragment, { origin: 3, radius: 1, tint: 3, focus: 1, appeared: 1, hub: 1 });
	private glass: Glass;
	private links = new Batch(linkVertex, linkFragment, { start: 3, finish: 3, colorA: 3, colorB: 3, radii: 2, focus: 1, phaseShift: 1, appeared: 1 });
	private sphere = new BufferGeometry();
	private nodeMaterial = new MeshBasicMaterial({ visible: false });
	private hits = new WeakMap<Node, Mesh>();
	private dust = backdrop();
	private nodes: Node[] = [];
	private pairs: number[] = [];
	private edges: Link[] = [];
	private focusDirty = false;
	private count = 0;
	private reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
	private dirty = true;
	private previous: ReturnType<ForceGraph3DInstance["scene"]>["onBeforeRender"];

	constructor(private graph: ForceGraph3DInstance, private style: Style) {
		// The rendered nodes are analytic spheres. Keep only invisible drag
		// handles and intersect rays with spheres, never triangle meshes.
		const sphere = new Sphere(), point = new Vector3();
		graph.nodeThreeObject((node: Node) => {
			const obj = new Mesh(this.sphere, this.nodeMaterial);
			obj.visible = false;
			obj.scale.setScalar(nodeRadius(node, graph.nodeRelSize()));
			obj.raycast = (ray, hits) => {
				if (!this.style.picking() || !this.style.slice.visible(node)) return;
				sphere.center.setFromMatrixPosition(obj.matrixWorld);
				sphere.radius = obj.scale.x;
				if (!ray.ray.intersectSphere(sphere, point)) return;
				const distance = point.distanceTo(ray.ray.origin);
				if (distance >= ray.near && distance <= ray.far) hits.push({distance, point: point.clone(), object: obj});
			};
			this.hits.set(node, obj);
			return obj;
		});
		const scene = graph.scene();
		// Render stars and halos before the glass samples the scene.
		this.stars.mesh.renderOrder = 1;
		this.stars.mesh.material.blendDst = OneMinusSrcAlphaFactor;
		this.stars.mesh.material.uniforms.elapsed = { value: 0 };
		this.stars.mesh.material.uniforms.translucency = { value: .55 };
		this.glass = new Glass(this.stars.mesh);
		Object.assign(this.links.mesh.material.uniforms, {
			elapsed: this.stars.mesh.material.uniforms.elapsed,
			clarity: { value: 1 }, count: { value: 0 }, pulseSize: { value: 2.04 },
		});
		scene.add(this.dust, this.links.mesh, this.stars.mesh, this.glass.mesh);
		this.previous = scene.onBeforeRender;
		scene.onBeforeRender = (...args) => {
			this.previous.apply(scene, args);
			this.draw();
		};
	}

	scalePositions(factor: number, target: Vector3) {
		for (const n of this.graph.graphData().nodes as Node[]) {
			if (n.x === undefined || n.y === undefined || n.z === undefined) continue;
			n.x = target.x + (n.x - target.x) * factor;
			n.y = target.y + (n.y - target.y) * factor;
			n.z = target.z + (n.z - target.z) * factor;
			this.hits.get(n)?.position.set(n.x, n.y, n.z);
		}
	}

	refresh() {
		this.dirty = true;
	}

	refreshFocus() {
		this.focusDirty = true;
	}

	// Hover can change every frame during rotation. Update just the two
	// focus buffers, without rebuilding adjacency, tints or vertex positions.
	private updateFocus() {
		const nodes = this.stars.mesh.geometry.attributes.focus;
		const links = this.links.mesh.geometry.attributes.focus;
		for (let i = 0; i < this.nodes.length; i++) nodes.setX(i, this.style.focus(this.nodes[i]));
		for (let i = 0; i < this.edges.length; i++) links.setX(i, this.style.linkFocus(this.edges[i]));
		if (this.nodes.length) nodes.needsUpdate = true;
		if (this.edges.length) links.needsUpdate = true;
	}

	private rebuild() {
		const data = this.graph.graphData();
		this.nodes = this.style.slice.ordered;
		this.pairs.length = 0;
		this.edges.length = 0;
		this.stars.reserve(this.nodes.length);
		this.links.reserve(data.links.length);
		const stars = this.stars.mesh.geometry;
		this.glass.mesh.geometry = stars;
		const links = this.links.mesh.geometry;
		const colors = new Map<string, Color>();
		const index = new Map<string, number>();
		const size = this.graph.nodeRelSize();
		this.nodes.forEach((n, i) => {
			index.set(n.id, i);
			const color = this.style.color(n);
			if (!colors.has(color)) colors.set(color, new Color(color));
			const { r, g, b } = colors.get(color)!;
			const radius = nodeRadius(n, size);
			this.hits.get(n)?.scale.setScalar(radius);
			stars.attributes.tint.setXYZ(i, r, g, b);
			stars.attributes.radius.setX(i, radius);
			stars.attributes.focus.setX(i, this.style.focus(n));
			stars.attributes.appeared.setX(i, -1);
		});
		const degree = new Uint32Array(this.nodes.length);
		const tint = stars.attributes.tint;
		const lookup = (n: Node | string) => index.get(typeof n === "string" ? n : n.id);
		// A link enters with its later endpoint. Advancing the playhead now
		// changes only draw counts and arrival timestamps, never the D3 scene.
		const rank = (edge: Edge) => Math.max(lookup(edge.source) ?? Infinity, lookup(edge.target) ?? Infinity);
		const ordered = (data.links as Link[]).slice().sort((a,b) => rank(a) - rank(b));
		for (const edge of ordered) {
			const { source, target } = edge as Edge;
			const a = lookup(source), b = lookup(target);
			if (a === undefined || b === undefined) continue;
			const i = this.pairs.length / 2;
			this.pairs.push(a, b);
			this.edges.push(edge);
			degree[a]++;
			degree[b]++;
			links.attributes.colorA.setXYZ(i, tint.getX(a), tint.getY(a), tint.getZ(a));
			links.attributes.colorB.setXYZ(i, tint.getX(b), tint.getY(b), tint.getZ(b));
			links.attributes.radii.setXY(i, stars.attributes.radius.getX(a), stars.attributes.radius.getX(b));
			links.attributes.focus.setX(i, this.style.linkFocus(edge));
			links.attributes.appeared.setX(i, -1);
			// Stagger pulses independently of the moving endpoint coordinates.
			links.attributes.phaseShift.setX(i, (i * .61803398875) % 1);
		}
		// Limit total halo fill even if a vault has many high-degree notes.
		let total = 0;
		for (const d of degree) total += Math.min(1, Math.max(0, (d - 6) / 12));
		const weight = Math.min(1, 42 / Math.max(1, total));
		degree.forEach((d, i) => stars.attributes.hub.setX(i, weight * Math.min(1, Math.max(0, (d - 6) / 12))));
		this.count = this.style.slice.shown.length;
		for (const geometry of [stars, links]) {
			for (const attr of Object.values(geometry.attributes)) attr.needsUpdate = true;
		}
	}

	private draw() {
		const now = performance.now() / 1000;
		if (this.dirty) this.rebuild();
		else if (this.focusDirty) this.updateFocus();
		const stars = this.stars.mesh.geometry, lines = this.links.mesh.geometry;
		const count = this.style.slice.shown.length, edges = this.style.slice.links;
		if (!this.dirty && count > this.count) {
			const appear = !this.reduceMotion.matches && count - this.count <= 32 ? now : -1;
			for (let i = this.count; i < count; i++) stars.attributes.appeared.setX(i, appear);
			for (let i = lines.instanceCount; i < edges; i++) lines.attributes.appeared.setX(i, appear);
			stars.attributes.appeared.needsUpdate = true;
			if (edges > lines.instanceCount) lines.attributes.appeared.needsUpdate = true;
		}
		stars.instanceCount = this.count = count;
		lines.instanceCount = edges;
		this.stars.mesh.visible = count > 0;
		this.links.mesh.visible = edges > 0;
		this.focusDirty = false;
		this.stars.mesh.material.uniforms.elapsed.value = now;
		const { graph, nodes, pairs } = this;
		this.dust.visible = count > 0 && (this.style.dust?.() ?? true);
		this.dust.material.uniforms.pixelRatio.value = graph.renderer().getPixelRatio();
		for (const batch of [this.stars, this.links]) {
			const viewport: unknown = batch.mesh.material.uniforms.viewport.value;
			if (viewport instanceof Vector2) viewport.set(Math.max(1, graph.width()), Math.max(1, graph.height()));
		}
		const flow = this.links.mesh.material.uniforms;
		flow.clarity.value = Math.max(.38, Math.min(1, 3.25 * count / Math.max(1, edges * 2)));
		flow.count.value = this.reduceMotion.matches ? 0 : 4;
		// Reuse GPU positions on settled graphs. Camera motion only changes matrices.
		const origin = this.stars.mesh.geometry.attributes.origin;
		const { radius, focus } = this.stars.mesh.geometry.attributes;
		const camera = graph.camera(), view = camera.matrixWorldInverse.elements;
		const focal = graph.height() * camera.projectionMatrix.elements[5] * .5;
		const solid = !this.stars.mesh.material.uniforms.translucency.value;
		let resolved = false;
		let moved = this.dirty;
		for (let i = 0; i < nodes.length; i++) {
			const n = nodes[i];
			const x = Math.fround(n.x || 0), y = Math.fround(n.y || 0), z = Math.fround(n.z || 0);
			if (!resolved && i < count) {
				const depth = -(view[2] * x + view[6] * y + view[10] * z + view[14]);
				resolved = depth > 0 && ((!solid && focus.getX(i) > 0) || radius.getX(i) * focal > depth * (solid ? 7.99 : 2.89));
			}
			if (origin.getX(i) === x && origin.getY(i) === y && origin.getZ(i) === z) continue;
			origin.setXYZ(i, x, y, z);
			moved = true;
		}
		this.glass.mesh.visible = resolved;
		if (moved && nodes.length) {
			origin.needsUpdate = true;
			const { start, finish } = this.links.mesh.geometry.attributes;
			for (let i = 0; i < pairs.length; i += 2) {
				const a = pairs[i], b = pairs[i + 1];
				start.setXYZ(i / 2, origin.getX(a), origin.getY(a), origin.getZ(a));
				finish.setXYZ(i / 2, origin.getX(b), origin.getY(b), origin.getZ(b));
			}
			if (pairs.length) start.needsUpdate = finish.needsUpdate = true;
		}
		this.dirty = false;
		this.style.onFrame?.();
	}

	destroy() {
		this.graph.scene().onBeforeRender = this.previous;
		this.glass.dispose();
		this.stars.dispose();
		this.links.dispose();
		this.dust.removeFromParent();
		this.dust.geometry.dispose();
		this.dust.material.dispose();
		this.sphere.dispose();
		this.nodeMaterial.dispose();
	}
}
