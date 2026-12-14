import {
	FramebufferTexture, LinearFilter, Mesh, RGBAFormat, ShaderMaterial, Vector2,
	type InstancedBufferGeometry, type WebGLRenderer,
} from "three";

// The first pass draws the whole map, including halos and distant stars. This
// pass only covers the faces of resolved spheres. It shares the instance data.
const surface = `
	uniform sampler2D sceneLight;
	uniform vec2 pixels, viewport;
	uniform float translucency, captured;
	varying vec3 hue, eye;
	varying vec2 p;
	varying float size, detail, level;

	float square(float x) { return x * x; }

	// Smooth 3D value noise in the sphere's own surface coordinates.
	// Interpolate neighboring cells instead of hashing individual pixels.
	float grain(vec3 cell) {
		vec3 q = fract(cell * vec3(.1031, .103, .0973));
		q += dot(q, q.yxz + 33.33);
		return fract((q.x + q.y) * q.z);
	}
	float mineral(vec3 point) {
		vec3 cell = floor(point), f = fract(point);
		f = f*f*(3. - 2.*f);
		vec3 x = vec3(1.,0.,0.), y = x.zxy, z = x.yzx;
		return mix(
			mix(mix(grain(cell), grain(cell+x), f.x), mix(grain(cell+y), grain(cell+x+y), f.x), f.y),
			mix(mix(grain(cell+z), grain(cell+x+z), f.x), mix(grain(cell+y+z), grain(cell+1.), f.x), f.y),
			f.z);
	}

	// Project world-space area lights onto the convex surface. The soft edge
	// follows the pixel footprint so small reflections don't crawl on orbit.
	float panel(vec3 ray, vec3 axis, vec2 halfSize, float blur) {
		vec3 right = normalize(cross(vec3(0., 1., 0.), axis));
		vec3 up = cross(axis, right);
		float depth = dot(ray, axis);
		vec2 uv = vec2(dot(ray, right), dot(ray, up)) / max(.01, depth);
		vec2 d = abs(uv) - halfSize;
		float mask = 1. - smoothstep(-blur, blur, max(d.x, d.y));
		return mask * step(0., depth) * (1. - .5 * smoothstep(-halfSize.x, halfSize.x, uv.x));
	}

	vec3 studio(vec3 ray, float blur) {
		vec3 source = normalize(vec3(-.73, .96, .51));
		float key = panel(ray, source, vec2(.44, .11), blur * .76);
		float accent = panel(ray, normalize(vec3(-.94, .2, .26)), vec2(.024, .32), blur);
		float strip = panel(ray, normalize(vec3(.94, .17, -.18)), vec2(.052, .62), blur);
		float back = panel(ray, normalize(vec3(-.08, .67, -1.)), vec2(.62, .092), blur);
		float hotspot = pow(clamp(dot(ray, normalize(source + vec3(-.14, .035, -.06))), 0., 1.), 56.);
		float sweep = smoothstep(.07, .86, ray.y);
		float horizon = exp(-square((ray.y + .14) * 15.));
		vec3 ambient = vec3(.26, .36, .58) * (.1 + .86 * sweep + .22 * horizon);
		return ambient + vec3(.91, .96, 1.) * (key * 4.35 + 2.6 * hotspot) +
			vec3(.54, .77, 1.) * (strip * 3.65 + back * 3.1 + accent * 1.65);
	}

	// Read the premultiplied graph over the same dark canvas as the view.
	vec3 background(vec2 uv) {
		vec4 sampleColor = texture2D(sceneLight, clamp(uv, vec2(0.), vec2(1.)));
		return sampleColor.rgb + (1. - sampleColor.a) * vec3(.051, .055, .071);
	}

	// Integrate a small footprint so thin links don't sparkle as the curved
	// lens compresses several pixels of the graph into a single reflection.
	vec3 filtered(vec2 uv, vec2 stepUV) {
		vec2 a = stepUV * vec2(.88, .37);
		vec2 b = stepUV * vec2(-.37, .88);
		return .2 * (background(uv) + background(uv + a) + background(uv - a)
			+ background(uv + b) + background(uv - b));
	}

	void main() {
		float radius = length(p);
		float aa = .69 / size;
		float coverage = 1. - smoothstep(1. - aa, 1. + aa, radius);
		if (coverage < .001) discard;
		vec2 xy = p / max(radius, 1.);
		float cosine = sqrt(max(0., 1. - dot(xy, xy)));
		vec3 n = vec3(xy, cosine);
		vec3 incident = vec3(0., 0., -1.);
		vec3 bounce = reflect(incident, n);
		// Orient the reflection about the ray to this particular node, then
		// undo the camera rotation. The studio stays still while the map turns.
		vec3 forward = normalize(eye);
		vec3 right = normalize(vec3(forward.z, 0., -forward.x));
		vec3 up = cross(forward, right);
		mat3 basis = mat3(right, up, forward);
		vec3 ray = (basis * bounce) * mat3(viewMatrix);
		float blur = .038 + 1.46 / size;
		float fresnel = .041 + .959 * pow(1. - cosine, 5.);
		vec3 reflected = studio(ray, blur);

		// Trace a unit sphere analytically. Snell refraction at entry, the
		// second ray/sphere intersection, then refraction back into air.
		const float ior = 1.49;
		vec3 inside = refract(incident, n, 1. / ior);
		vec3 exitPoint = n - 2. * dot(n, inside) * inside;
		vec3 outgoing = refract(inside, -exitPoint, ior);
		vec2 lens = exitPoint.xy + outgoing.xy * ((2.52 + exitPoint.z) / max(.69, -outgoing.z));
		vec2 uv = gl_FragCoord.xy / pixels;
		vec2 scale = size / viewport;
		vec2 center = uv - p * scale;
		vec2 hit = center + lens * scale;
		vec2 spread = (lens - p) * scale * .008;
		vec2 footprint = (.42 + 1.1 * radius) / viewport;
		vec3 through = vec3(0.);
		if (captured > .5) {
			through = filtered(hit, footprint);
			through.r = mix(through.r, background(hit - spread).r, .28);
			through.b = mix(through.b, background(hit + spread).b, .28);
			// Don't mirror a sphere's own silhouette as a dot in its center.
			vec2 reflectionOffset = bounce.xy * 3.6;
			vec3 nearby = filtered(center + reflectionOffset * scale, 1.85 / viewport);
			reflected += nearby * 2.35 * smoothstep(1., 1.35, length(reflectionOffset));
		}

		// Tinted internal light and a concentrated return on the dark side.
		// Work in linear light for the highlight rolloff, preserving hue.
		vec3 key = mat3(viewMatrix) * normalize(vec3(-.73, .96, .51));
		vec2 toward = (key * basis).xy;
		float side = dot(xy, -toward / max(.25, length(toward)));
		float rim = smoothstep(.928 - aa, 1., radius);
		float band = exp(-square((radius - .815) / (.044 + .58 / size)));
		float returnLight = band * square(max(0., side)) * 1.72;
		float edge = .46 * rim + .19 * pow(1. - cosine, 2.);
		vec3 tint = hue * hue * mix(hue, vec3(1.), .24);
		float scatter = square(1. - translucency) * (.1 + .19 * (1. + side));
		vec3 transmission = through * mix(vec3(1.), hue, .32) * translucency * captured;
		vec3 radiance = (1. - fresnel) * (transmission * transmission + tint * scatter);
		radiance += tint * (edge + returnLight + .027 * square(1. + side));
		// Faint mineral striations inside the glass. Fade fine structure before
		// it becomes subpixel at the rim or at normal map distances.
		if (size > 8.) {
			vec3 surface = (basis * n) * mat3(viewMatrix);
			vec3 pos = surface * vec3(3.7, 6.1, 4.) + hue * 13.;
			float body = mineral(pos);
			float vein = mineral(pos * 2.1 + body * 1.75);
			float light = smoothstep(.46, .85, vein) * .038 + body * .022;
			if (size > 25.) {
				float flecks = mineral(surface * 31. + hue * 27.);
				light += smoothstep(22., 60., size * cosine) * (.085 * smoothstep(.69, .92, flecks) + .026 * (flecks - .5));
			}
			radiance += tint * light * smoothstep(8., 21., size * cosine) * (1. - fresnel);
		}
		radiance += reflected * reflected * fresnel;
		vec3 color = sqrt(1. - exp(-radiance * 1.54));
		// Keep small spheres luminous even if the reflected lights fall
		// between pixel centers. Close surfaces use the full optical shading.
		color = mix(max(color, hue * .72), color, smoothstep(3., 10., size));
		if (level < -.5) color = mix(vec3(.051, .055, .071), color, .19);
		float alpha = mix(1. - translucency * .72, 1., captured);
		gl_FragColor = vec4(color, coverage * alpha * detail);
	}
`;

export class Glass {
	readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>;
	private texture?: FramebufferTexture;
	private captureSize = new Vector2();
	private origin = new Vector2();
	private pixels = new Vector2(1, 1);

	constructor(stars: Mesh<InstancedBufferGeometry, ShaderMaterial>) {
		this.mesh = new Mesh(stars.geometry, new ShaderMaterial({
			vertexShader: stars.material.vertexShader,
			defines: { GLASS_PASS: 1 },
			fragmentShader: surface,
			uniforms: {
				...stars.material.uniforms,
				sceneLight: { value: null }, pixels: { value: this.pixels }, captured: { value: 0 },
			},
			transparent: true, depthTest: true, depthWrite: true,
		}));
		this.mesh.frustumCulled = false;
		this.mesh.renderOrder = 2;
		this.mesh.raycast = () => {};
		this.mesh.onBeforeRender = (renderer) => this.capture(renderer);
	}

	private capture(renderer: WebGLRenderer) {
		const u = this.mesh.material.uniforms;
		const target = renderer.getRenderTarget();
		u.captured.value = 0;
		if (target?.samples || !u.translucency.value) return;
		if (target) this.pixels.set(target.width, target.height);
		else renderer.getDrawingBufferSize(this.pixels);
		const { x: w, y: h } = this.pixels;
		if (!w || !h || Math.max(w, h) > renderer.capabilities.maxTextureSize) return;
		if (!this.texture || !this.captureSize.equals(this.pixels)) {
			this.texture?.dispose();
			this.texture = new FramebufferTexture(w, h, RGBAFormat);
			this.captureSize.copy(this.pixels);
			this.texture.minFilter = this.texture.magFilter = LinearFilter;
			u.sceneLight.value = this.texture;
		}
		// One GPU copy for the entire graph, with no CPU pixel readback.
		renderer.copyFramebufferToTexture(this.origin, this.texture);
		u.captured.value = 1;
	}

	dispose() {
		this.mesh.removeFromParent();
		this.mesh.material.dispose();
		this.texture?.dispose();
		// The star batch owns the shared geometry.
	}
}
