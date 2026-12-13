// Render a single note at macro distance to measure the material independently
// of moving links, neighboring stars, and the CSS background.
const assert = require("node:assert/strict");
const preview = require("./demo/preview.cjs");

preview({ width: 1024, height: 720, action: async page => {
	const result = await page.evaluate(() => {
		const f = window.demo.view.forceGraph;
		void f.plugin.update({dust:false,labels:false});
		if (f.instance.nodeRelSize() !== 1 || f.light.glass.mesh.material.uniforms.translucency.value !== .55)
			throw Error("Expected fixed size 1 and 55% glass");
		f.seek(0, f.slice.time.first);
		const [n] = f.slice.shown;
		const renderer = f.instance.renderer();
		const gl = renderer.getContext();
		const camera = f.camera, controls = f.instance.controls();
		controls.target.set(n.x, n.y, n.z);
		// Move the camera ten times closer to test the fixed size at macro scale.
		controls.minDistance = 1;
		const render = angle => {
			camera.position.set(2.4 * Math.sin(angle), 0, 2.4 * Math.cos(angle)).add(controls.target);
			controls.update();
			renderer.render(f.instance.scene(), camera);
			const { x, y } = f.project(n);
			const pixels = new Uint8Array(224 * 224 * 4);
			gl.readPixels(Math.round(x) - 112, gl.drawingBufferHeight - Math.round(y) - 112,
				224, 224, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
			return pixels;
		};
		const first = render(0), turned = render(1.2);
		f.select([n], false);
		const selected = render(0);
		f.light.stars.mesh.material.uniforms.translucency.value = 0;
		const solid = render(0);
		const solidSurface = f.light.glass.mesh.visible && !f.light.glass.mesh.material.uniforms.captured.value;
		let peak = 0, changed = 0, spill = 0;
		for (let i = 0; i < first.length; i += 4) {
			const r = Math.hypot((i / 4) % 224 - 112, Math.floor(i / 896) - 112);
			for (let k = i; k < i + 3; k++) {
				if (r < 68) {
					peak = Math.max(peak, first[k]);
					if (Math.abs(first[k] - turned[k]) > 40) changed++;
				}
				// Maximum radius 74 px, with a 9 px selection gap.
				if (r > 87) spill = Math.max(spill, first[k], selected[k], solid[k]);
			}
		}
		return { notes: f.slice.shown.length, peak, changed, spill, solidSurface, error: gl.getError() };
	});
	console.log("Close-up glass", result);
	assert.equal(result.notes, 1);
	assert.equal(result.error, 0);
	assert(result.solidSurface, "Opaque close-ups should keep their surface without a framebuffer copy");
	assert(result.peak > 200, "Missing specular highlight");
	assert(result.changed > 150, "Reflections did not shift on orbit");
	assert(result.spill <= 2, "Glow spread beyond the close-up rim");
} }).catch(error => {
	console.error(error);
	process.exitCode = 1;
});
