const assert = require("node:assert/strict");
const preview = require("./demo/preview.cjs");

preview({width: 1024, height: 768, action: async page => {
	const speed = page.getByRole("button", {name: /^Change playback speed/});
	assert.equal(await speed.textContent(), "1x");
	for (const rate of [2, 4, .5, .75, 1]) {
		await speed.click();
		assert.equal(await speed.textContent(), rate + "x");
		assert.equal(await speed.getAttribute("aria-label"), "Change playback speed, " + rate + "x");
		assert.equal(await page.evaluate(() => window.demo.view.explorer.playback.speed), rate);
		assert(await speed.evaluate(el => el.scrollWidth <= el.clientWidth));
	}
	console.log("Playback speed cycle including 0.75x and return to 1x passed.");
	const spread = page.getByRole("slider", {name: "Spread notes apart"});
	const box = await spread.boundingBox();
	assert(box.height > 100 && box.width < 40);
	const rail = await page.locator(".pg-rail").boundingBox();
	assert(box.x >= rail.x + rail.width && box.x + box.width < 1024);
	const distance = () => page.evaluate(() => {
		const f = window.demo.view.forceGraph, [a,b] = f.slice.shown;
		return Math.hypot(a.x-b.x, a.y-b.y, a.z-b.z);
	});
	const before = await distance();
	const shrink = page.getByRole("button", {name: "Shrink node spacing"});
	const expand = page.getByRole("button", {name: "Expand node spacing"});
	assert((await shrink.boundingBox()).y < box.y && (await expand.boundingBox()).y >= box.y + box.height);
	await shrink.click();
	assert.equal(await spread.inputValue(), "5");
	await expand.click();
	assert.equal(await spread.inputValue(), "6");
	await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
	await page.mouse.down();
	await page.mouse.move(box.x + box.width / 2, box.y + box.height - 1, {steps: 5});
	await page.mouse.up();
	await page.waitForFunction(() => !window.demo.view.forceGraph.spacingFrame);
	assert.equal(await spread.inputValue(), "50");
	await expand.click();
	assert.equal(await spread.inputValue(), "50");
	assert(Math.abs(await distance() / before - 5.4) < .01);
	await page.mouse.click(box.x + box.width / 2, box.y + 1);
	await page.waitForFunction(() => !window.demo.view.forceGraph.spacingFrame);
	assert.equal(await spread.inputValue(), "1");
	assert(Math.abs(await distance() / before - .5) < .01);
	await spread.dblclick();
	await page.waitForFunction(() => !window.demo.view.forceGraph.spacingFrame);
	assert.equal(await spread.inputValue(), "6");
	assert(Math.abs(await distance() / before - 1) < .01);

	const result = await page.evaluate(async () => {
		const f = window.demo.view.forceGraph, renderer = f.light;
		const next = () => new Promise(resolve => requestAnimationFrame(resolve));
		await f.plugin.update({autoOrbit:true});
		// Reproduce different refresh rates synchronously for one second.
		const controls = f.instance.controls();
		const rates = [30,60,144,240].map(fps => {
			const angle = controls.getAzimuthalAngle();
			for (let i=0; i<fps; i++) controls.update(1/fps);
			const d = angle - controls.getAzimuthalAngle();
			return Math.atan2(Math.sin(d),Math.cos(d))*180/Math.PI;
		});
		const positions = new Set();
		for (let i=0;i<22;i++) {
			await next();
			const tag = window.demo.view.explorer.labels.pool.find(tag => tag.mesh.visible);
			if (tag) positions.add(tag.pin.clone().project(f.camera).x);
		}
		const play = document.querySelector(".pg-play");
		const cursor = document.querySelector(".pg-cursor");
		const started = performance.now();
		play.click();
		const needle = [], counts = [];
		for (let i=0;i<1200;i++) {
			await next();
			needle.push(new DOMMatrix(cursor.style.transform).m41);
			counts.push(renderer.stars.mesh.geometry.instanceCount);
			if (counts.at(-1) >= 9) break;
		}
		play.click();
		const elapsed = performance.now() - started;
		const paused = cursor.style.transform;
		for (let i=0;i<4;i++) await next();
		return {rates, elapsed, needle, counts, held: paused === cursor.style.transform, positions: positions.size};
	});
	console.log("Degrees per second at 30/60/144/240 Hz", result.rates.map(x=>x.toFixed(2)), "first 8 arrivals (ms)", Math.round(result.elapsed));
	assert(result.rates.every(x => Math.abs(x-1.92)<.001));
	assert(result.elapsed >= 8 * 180 - 25, "1x should allow at least 180 ms per note");
	assert(result.held);
	assert(result.positions >= 19);
	assert(result.needle.every((p,i) => !i || p >= result.needle[i-1]));
	assert(new Set(result.needle).size > 8);
	assert.deepEqual([...new Set(result.counts)], Array.from({length:9},(_,i)=>i+1));
	console.log("Spacing drag and reset, label tracking, continuous needle, pause and individual arrivals passed.");
}}).catch(error => { console.error(error); process.exitCode = 1; });
