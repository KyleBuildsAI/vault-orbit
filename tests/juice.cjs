// Run after npm run demo. This suite only changes the sample vault in page memory.
const assert = require("node:assert/strict");
const preview = require("./demo/preview.cjs");

function contrast(a, b, min, label) {
	const luminance = (color) => {
		const channels = color.match(/[\d.]+/g).map(n => Number(n) / 255);
		assert.equal(channels.length, 3, "Use opaque RGB colors for " + label);
		return channels.reduce((sum, c, i) => sum + [0.2126, 0.7152, 0.0722][i] *
			(c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4), 0);
	};
	const x = luminance(a), y = luminance(b);
	const ratio = (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
	console.log(label, ratio.toFixed(2));
	assert(ratio >= min, label + " needs " + min + ":1 contrast");
}

async function style(locator) {
	return locator.evaluate(el => {
		const css = getComputedStyle(el);
		const thumb = getComputedStyle(el, "::before");
		return {
			ink: css.color,
			fill: css.backgroundColor,
			border: css.borderTopColor,
			font: css.fontFamily,
			height: el.offsetHeight,
			thumb: { position: thumb.justifySelf, radius: thumb.borderRadius, fill: thumb.backgroundColor },
		};
	});
}

async function checkLayout(page, selectors) {
	const overflow = await page.evaluate((selectors) => {
		const out = [];
		for (const selector of selectors) {
			const el = document.querySelector(selector);
			if (!el) throw new Error("Missing " + selector);
			const r = el.getBoundingClientRect();
			// The end-of-range playhead deliberately straddles the plot edge.
			const spills = selector !== ".pg-track" && el.scrollWidth > el.clientWidth + 1;
			if (!r.width || !r.height || r.left < -1 || r.top < -1 ||
				r.right > innerWidth + 1 || r.bottom > innerHeight + 1 ||
				spills) out.push(selector);
		}
		return out;
	}, selectors);
	assert.deepEqual(overflow, [], "Clipped controls: " + overflow.join(", "));
}

async function checkWebGLFailure(page) {
	// Isolate intentional renderer failure from the existing working demo.
	const second = await page.context().browser().newPage();
	const errors = [];
	try {
		second.on("pageerror", (e) => errors.push(e.message));
		await second.route(/^https?:/, (route) => route.abort());
		await second.addInitScript(() => {
			const original = HTMLCanvasElement.prototype.getContext;
			HTMLCanvasElement.prototype.getContext = function (kind, ...args) {
				return kind.includes("webgl") ? null : original.call(this, kind, ...args);
			};
		});
		await second.goto(page.url());
		await second.getByText(/WebGL/i).first().waitFor({ timeout: 6000 });
		assert.equal(await second.locator(".pg-scene canvas").count(), 0);
		await second.evaluate(() => window.demo.close());
		assert.deepEqual(errors, []);
	} finally {
		await second.close();
	}
}

async function check(page, capture) {
	assert.match(page.url(), /^file:.*Vault-Orbit-3D-Demo\.html$/);
	page.setDefaultTimeout(6000);
	const button = (name) => page.getByRole("button", { name, exact: true });
	const base = [".pg-header", ".pg-timeline", ".pg-track"];
	const app = page.locator(".pg-app");
	const play = button("Play timeline");
	await checkLayout(page, base);
	await app.focus();
	for (let i = 0; i < 18 && !(await play.evaluate(el => el === document.activeElement)); i++) {
		await page.keyboard.press("Tab");
	}
	const focus = await play.evaluate(el => {
		const css = getComputedStyle(el);
		return {
			keyboard: el.matches(":focus-visible"),
			outline: css.outlineStyle,
			width: parseFloat(css.outlineWidth),
			offset: parseFloat(css.outlineOffset),
			font: css.fontFamily,
		};
	});
	console.log("Primary action", focus);
	assert(focus.keyboard && focus.outline !== "none" && focus.width >= 2 && focus.offset >= 3);
	assert.match(focus.font, /inter/i);
	const primary = await style(play);
	contrast(primary.ink, primary.fill, 4.5, "Primary label");
	await capture("juice-keyboard");
	await page.keyboard.press("Enter");
	assert(await button("Pause timeline").evaluate(el => el === document.activeElement));
	await page.keyboard.press("Enter");
	assert(await play.isVisible());
	await button("Show all").click();
	const source = page.getByLabel("Date source", { exact: true });
	assert(await source.evaluate(el => el instanceof HTMLSelectElement));
	const field = await style(source);
	assert.match(field.font, /inter/i);
	assert.equal(field.height, 40);
	contrast(field.ink, field.fill, 4.5, "Select text");
	contrast(field.border, field.fill, 3, "Select boundary");
	await source.press("End");
	assert.equal(await source.inputValue(), "modified");
	await source.press("Home");
	assert.equal(await source.inputValue(), "created");
	await button("Display settings").click();
	const toggle = page.getByLabel("Unlinked files", { exact: true });
	assert(await toggle.evaluate(el => el instanceof HTMLInputElement && el.type === "checkbox"));
	assert(await toggle.isChecked());
	const checked = await style(toggle);
	assert.equal(checked.fill, primary.fill);
	assert.equal(checked.thumb.radius, "0px");
	assert.equal(checked.thumb.position, "end");
	contrast(checked.thumb.fill, checked.fill, 3, "Checked thumb");
	await toggle.press("Space");
	assert(!(await toggle.isChecked()));
	assert.match(await page.locator(".pg-stats").innerText(), /366 notes/);
	const unchecked = await style(toggle);
	assert.notEqual(checked.fill, unchecked.fill);
	assert.equal(unchecked.thumb.position, "start");
	contrast(unchecked.thumb.fill, unchecked.fill, 3, "Unchecked thumb");
	contrast(unchecked.border, unchecked.fill, 3, "Switch boundary");
	await capture("juice-switches");
	await toggle.press("Space");
	assert(await toggle.isChecked());
	assert.match(await page.locator(".pg-stats").innerText(), /374 notes/);
	await button("Close panel").click();

	// Stress real search results with an unbroken title, rather than replacing
	// rendered note text. No file is written to the user's vault.
	const title = "FieldStudies".repeat(12);
	await page.evaluate((title) => {
		const file = { ...app.vault.getFiles()[0], name: title + ".md", path: title + ".md" };
		app.vault.getFiles().push(file);
		app.metadataCache.trigger("resolved");
	}, title);
	await page.waitForFunction(() => document.querySelector(".pg-stats").innerText.includes("375"));
	await page.setViewportSize({ width: 390, height: 820 });
	await app.focus();
	await page.keyboard.press("/");
	const search = page.getByRole("searchbox");
	await search.fill("FieldStudies");
	assert(await search.evaluate(el => el === document.activeElement));
	await search.press("Enter");
	assert.equal(await page.locator(".pg-big").textContent(), title);
	const panels = [...base, ".pg-inspector", ".pg-body"];
	await checkLayout(page, panels);
	await capture("juice-long-note");
	// CSS zoom changes available space, unlike device pixel ratio alone.
	await page.setViewportSize({ width: 1280, height: 900 });
	await page.evaluate(() => document.documentElement.style.zoom = "2");
	await page.waitForFunction(() => document.querySelector(".pg-app").clientWidth <= 641);
	await checkLayout(page, panels);
	await capture("juice-zoom");
	await page.evaluate(() => document.documentElement.style.zoom = "");
	await button("Close panel").click();

	await page.evaluate(() => {
		app.vault.getFiles().splice(0);
		app.metadataCache.trigger("resolved");
	});
	await page.locator(".pg-empty").waitFor();
	assert(await button("Play timeline").isDisabled());
	await capture("juice-empty");
	await checkWebGLFailure(page);
	console.log("Keyboard, playback, date basis, switches, narrow pane, zoom, long title, empty vault and WebGL fallback passed");
}

preview({ action: check }).catch(error => {
	console.error(error);
	process.exitCode = 1;
});
