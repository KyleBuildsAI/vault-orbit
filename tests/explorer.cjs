// Exercise the bundled plugin in the offline sample, using the visible controls.
const assert = require("node:assert/strict");
const preview = require("./demo/preview.cjs");
const notes = require("./demo/generate.cjs");

const edges = new Map(notes.map((n) => [n.path, new Set()]));
for (const note of notes) {
	for (const id of note.links) {
		edges.get(note.path).add(id);
		edges.get(id).add(note.path);
	}
}

function distance(from, to) {
	const costs = new Map([[from, 0]]);
	for (const [id, cost] of costs) {
		if (id === to) return cost;
		for (const other of edges.get(id)) if (!costs.has(other)) costs.set(other, cost + 1);
	}
	return Infinity;
}

async function clickStar(page) {
	// Pick an unobstructed, well-separated star using the live camera. Exercise
	// the renderer hit test and real pointer events, without calling onSelect.
	const star = await page.evaluate(() => {
		const f = window.demo.view.forceGraph;
		const canvas = document.querySelector(".pg-scene canvas");
		const r = canvas.getBoundingClientRect();
		const points = f.slice.shown.map((n) => {
			const p = f.project(n);
			return {
				x: r.left + p.x,
				y: r.top + p.y,
				name: n.name.replace(/\.md$/i, ""),
				count: n.links.length,
			};
		});
		return points
			.filter(
				(p) =>
					p.count &&
					document.elementFromPoint(p.x, p.y) === canvas &&
					points.every((q) => p === q || Math.hypot(p.x - q.x, p.y - q.y) > 13),
			)
			.sort((a, b) => b.count - a.count)[0];
	});
	assert.ok(star, "No unobstructed star");
	await page.mouse.move(star.x, star.y);
	await page.waitForFunction(
		(name) => window.demo.view.forceGraph.over?.name.replace(/\.md$/i, "") === name,
		star.name,
	);
	assert(await page.evaluate(() => {
		const { stars, links } = window.demo.view.forceGraph.light;
		return [stars, links].every(batch => batch.mesh.geometry.attributes.focus.array.every(x => x >= 0));
	}), "Hover must not dim unrelated notes or links");
	await page.mouse.click(star.x, star.y);
	await page.locator(".pg-big").waitFor();
	assert.equal(await page.locator(".pg-big").innerText(), star.name);
	console.log("Pointer picked", star.name);
}

async function check(page, capture) {
	page.setDefaultTimeout(6000);
	assert.match(page.url(), /^file:.*Vault-Orbit-3D-Demo\.html$/);
	assert.equal(await page.locator(".pg-wordmark").textContent(), "Vault Orbit 3D");
	assert.equal(await page.locator(".pg-logo circle").count(), 3);
	assert.equal(await page.locator(".pg-logo ellipse").count(), 1);
	assert.equal(await page.evaluate(() => window.demo.view.getIcon()), "vault-orbit-3d");
	const button = (name) => page.getByRole("button", { name, exact: true });
	const click = (name) => button(name).click();
	const panel = page.locator(".pg-inspector");
	const stats = page.locator(".pg-stats");
	const slider = page.getByLabel("Timeline cutoff");
	const dateSource = page.getByLabel("Date source");
	const index = async () => Number(await slider.inputValue());
	const full = await stats.textContent();
	assert.match(full, /374 notes\s+·\s+700 links/);
	const end = await index();
	assert(end > 12);
	await clickStar(page);
	await click("Open file in new tab");
	const overlay = page.getByRole("dialog");
	assert.equal(await overlay.locator("h1").textContent(), await panel.locator(".pg-big").textContent());
	await overlay.locator(".demo-reference").first().click();
	await page.keyboard.press("Escape");
	assert(!(await overlay.isVisible()));
	assert(await panel.isVisible());
	await click("Close panel");

	assert.equal(await button("Play story").count(), 0);
	assert.equal(await button("Insights").count(), 0);
	assert.equal(await page.locator(".pg-chapter").count(), 0);
	for (const basis of ["created", "modified"]) {
		await dateSource.selectOption(basis);
		const picker = page.getByLabel("Jump to date");
		await picker.fill("2024-02-15");
		assert.equal(await picker.inputValue(), "2024-02-15");
		const through = new Date("2024-02-15T23:59:59.999").valueOf();
		const expected = notes.filter((n) => n.stat[basis === "created" ? "ctime" : "mtime"] <= through);
		assert.equal(parseInt(await stats.textContent(), 10), expected.length);
		await click("Show all");
		const box = await slider.boundingBox();
		await page.mouse.move(box.x + box.width * 0.75, box.y + box.height * 0.5);
		await page.mouse.down();
		await page.mouse.move(box.x + box.width * 0.4, box.y + box.height * 0.5, { steps: 5 });
		await page.mouse.up();
		const current = await index();
		assert(current > 0 && current < end);
		const cutoff = await page.evaluate(() => window.demo.view.forceGraph.slice.cutoff);
		const selected = notes.filter((n) => n.stat[basis === "created" ? "ctime" : "mtime"] <= cutoff);
		const paths = new Set(selected.map((n) => n.path));
		const links = selected.reduce((sum, n) => sum + n.links.filter((id) => paths.has(id)).length, 0);
		assert.deepEqual((await stats.textContent()).match(/\d+/g).map(Number), [selected.length, links]);
		await click("Previous period");
		assert.equal(await index(), current - 1);
		await click("Next period");
		assert.equal(await index(), current);
		await click("Show all");
		assert.equal(await stats.textContent(), full);
	}
	await dateSource.selectOption("created");
	await click("Play timeline");
	await page.waitForFunction(() => Number(document.querySelector(".pg-range").value) > 0);
	await click("Pause timeline");
	const paused = await index();
	assert(paused < end);
	await page.waitForTimeout(550);
	assert.equal(await index(), paused);
	await click("Show all");
	console.log("Scrubbing, date sources and timeline transport passed");

	await click("Find a note (/)");
	const search = page.getByRole("searchbox");
	await search.fill("Field Recordings");
	const from = await panel.locator(".pg-note").first().getAttribute("aria-label");
	await search.press("Enter");
	await click("Trace a path");
	await search.fill("Seeds and Seasons");
	await search.press("Enter");
	const targets = await panel
		.locator(".pg-note")
		.evaluateAll((rows) => rows.map((r) => r.getAttribute("aria-label")));
	const to = "Botany/Seeds and Seasons.md";
	assert.equal(targets[0], from);
	assert.equal(targets.at(-1), to);
	assert.equal(targets.length - 1, distance(from, to));
	assert(targets.every((id, i) => !i || edges.get(id).has(targets[i - 1])));
	await click("Choose another destination");
	await search.fill("Unfinished postcards");
	await search.press("Enter");
	assert.match(await panel.innerText(), /no route joins/i);
	await click("Close panel");
	console.log("Search, shortest path and disconnected destination passed");

	const spacing = page.getByRole("slider", {name: "Spread notes apart"});
	assert.equal(await spacing.inputValue(), "6");
	await spacing.press("ArrowRight");
	assert.equal(await spacing.inputValue(), "6.1");
	await spacing.press("End");
	assert.equal(await spacing.inputValue(), "50");
	await click("Display settings");
	assert(await panel.getByText("May cause lag.", {exact: true}).isVisible());
	assert.equal(await panel.getByRole("slider").count(), 0);
	assert.equal(await panel.getByText(/Node spacing|Run motion test|Star size|Sphere translucency|Particle size|Particles per link/i).count(), 0);
	await page.getByLabel("Unlinked files").uncheck();
	assert.match(await stats.textContent(), /366 notes/);
	const restored = await page.evaluate(async () => {
		const { plugin } = window.demo;
		return plugin.loadData();
	});
	assert.equal(restored.spacing, 50);
	for (const key of ["nodeSize", "translucency", "particleCount", "particleSize"]) assert(!(key in restored));
	assert.equal(await panel.getByText("Custom colors").count(), 0);
	assert.equal(await panel.getByText("Link width").count(), 0);
	assert.equal(await panel.locator("input[type=color]").count(), 0);
	assert.equal(await page.evaluate(()=>window.demo.view.forceGraph.light.links.mesh.material.uniforms.width.value),1);
	await click("Reset display");
	assert.deepEqual(await page.evaluate(() => {
		const f = window.demo.view.forceGraph;
		return [f.instance.nodeRelSize(), f.light.glass.mesh.material.uniforms.translucency.value];
	}), [1, .55]);
	assert.equal(await stats.textContent(), full);
	await click("Close panel");
	assert.equal(await spacing.inputValue(), "6");
	await page.locator(".pg-app").focus();
	await page.keyboard.press("b");
	assert.equal(await page.locator(".pg-motion-test").count(), 0);
	console.log("Display filters, fixed glass, spacing persistence, fixed link width and reset passed");

	await page.setViewportSize({ width: 390, height: 820 });
	await page.waitForFunction(() => document.querySelector(".pg-scene canvas").clientWidth === 390);
	await click("Find a note (/)");
	await search.fill("#botany");
	assert.match(await panel.innerText(), /28 matches/i);
	await search.press("Enter");
	assert.equal(await panel.locator(".pg-big").innerText(), "Seeds and Seasons");
	for (const selector of [".pg-header", ".pg-inspector", ".pg-timeline", ".pg-track"]) {
		const box = await page.locator(selector).boundingBox();
		assert(
			box && box.x >= 0 && box.x + box.width <= 391 && box.y >= 0 && box.y + box.height <= 821,
			selector,
		);
	}
	await capture("narrow-note");
	await click("Close panel");
	await click("Hide controls (H)");
	await click("Show controls (H)");
	assert(await slider.isVisible());
	console.log("Narrow pane and distraction-free controls passed");
}

preview({ wait: 3800, action: check }).catch((error) => {
	console.error(error);
	process.exitCode = 1;
});
