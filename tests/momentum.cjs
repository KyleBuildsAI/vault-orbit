const assert = require("node:assert/strict");
const preview = require("./demo/preview.cjs");

async function check(page) {
	const scene = page.locator(".pg-scene");
	const spinning = () => scene.evaluate(el => el.classList.contains("pg-coasting"));
	const drag = async (hold = 0, button = "left") => {
		await page.mouse.move(60, 110);
		await page.mouse.down({ button });
		await page.mouse.move(220, 110, { steps: 4 });
		if (hold) await page.waitForTimeout(hold);
		await page.mouse.up({ button });
	};
	await page.evaluate(() => {
		const graph = window.demo.view.forceGraph;
		const camera = graph.instance.camera(), controls = graph.instance.controls();
		const offset = camera.position.clone();
		const root = document.querySelector(".pg-scene");
		root.addEventListener("pointerup", () => {
			const start = performance.now();
			window.path = [];
			const record = () => {
				offset.subVectors(camera.position, controls.target);
				window.path.push([performance.now() - start, Math.atan2(offset.x, offset.z), offset.length()]);
				if (root.classList.contains("pg-coasting")) requestAnimationFrame(record);
			};
			record();
		}, { once: true });
	});
	await drag();
	assert(await spinning(), "Fast drag should coast");
	await page.waitForFunction(() => !document.querySelector(".pg-coasting"), undefined, { timeout: 3500 });
	const path = await page.evaluate(() => window.path);
	const start = path[0], mid = path.find(([t]) => t >= 420), end = path.at(-1);
	assert(mid && end[0] > 700 && end[0] < 2000, JSON.stringify(path));
	assert(start[1] > mid[1] && mid[1] > end[1], "Keep rotating in the drag direction");
	assert(start[1] - mid[1] > mid[1] - end[1], "Rotation should ease out");
	assert(path.every(p => Math.abs(p[2] - start[2]) < .001), "Zoom drift");
	console.log("Coast", Math.round(end[0]), "ms,", Math.round((start[1] - end[1]) * 180 / Math.PI), "degrees");
	await drag(160);
	assert(!await spinning(), "Hold before release should brake");
	await page.mouse.move(60, 110);
	await page.mouse.down();
	for (let x = 62; x <= 76; x += 2) {
		await page.waitForTimeout(40);
		await page.mouse.move(x, 110);
	}
	await page.mouse.up();
	assert(!await spinning(), "Slow fine adjustment should not coast");
	await drag(0, "right");
	assert(!await spinning(), "Panning should not spin");
	await drag();
	assert(await spinning());
	await page.mouse.down();
	assert(!await spinning(), "Grab should stop the camera");
	await page.mouse.up();
	await page.emulateMedia({reducedMotion: "reduce"});
	await page.waitForFunction(() => window.demo.view.forceGraph.reduced);
	await drag();
	assert(!await spinning(), "Respect reduced motion");
	console.log("Hold, fine adjustment, pan, brake and reduced motion passed");
}

preview({width: 1100, height: 760, wait: 3000, action: check}).catch(error => {
	console.error(error);
	process.exitCode = 1;
});
