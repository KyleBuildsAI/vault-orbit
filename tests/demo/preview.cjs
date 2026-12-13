const fs = require("node:fs");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const root = path.resolve(__dirname, "../..");
const qa = path.join(root, ".qa", "real");
fs.mkdirSync(qa, { recursive: true });
process.env.TMP = process.env.TEMP = process.env.TMPDIR = qa;
const { chromium } = require("playwright-core");
async function preview({ width = 1440, height = 900, wait = 3400, action, name = "preview" } = {}) {
	const dir = path.join(process.env.LOCALAPPDATA || "", "ms-playwright");
	const shell =
		process.env.SHELL_EXE ||
		(fs.existsSync(dir) &&
			fs
				.readdirSync(dir)
				.filter((k) => k.startsWith("chromium_headless_shell-"))
				.sort()
				.reverse()
				.map((k) => path.join(dir, k, "chrome-headless-shell-win64", "chrome-headless-shell.exe"))
				.find((p) => fs.existsSync(p)));
	const browser = await chromium.launch({
		executablePath: shell || undefined,
		args: process.env.TEST_GPU ? ["--enable-gpu", "--use-angle=d3d11"] : ["--enable-unsafe-swiftshader"],
	});
	try {
		const page = await browser.newPage({ viewport: { width, height } });
		const errors = [];
		page.on("pageerror", (error) => {
			errors.push(error);
			console.error(error.stack?.slice(0, 900));
		});
		page.on("console", (message) => {
			if (!["warning", "error"].includes(message.type())) return;
			console.log(message.text().slice(0, 1000));
			if (message.type() === "error") errors.push(message.text());
		});
		await page.route(/^https?:/, (route) => {
			errors.push("Unexpected network request: " + route.request().url());
			return route.abort();
		});
		await page.goto(pathToFileURL(path.join(root, "release", "Vault-Orbit-3D-Demo.html")).href);
		await page.waitForFunction(() => !!window.demo, undefined, { timeout: 6000 });
		await page.waitForTimeout(wait);
		const capture = async (base = name) => {
			const target = path.join(qa, path.basename(base) + ".png");
			await page.screenshot({ path: target });
			console.log("Saved", target);
		};
		if (action) await action(page, capture);
		else await capture();
		console.log((await page.locator("main").innerText()).slice(0, 600));
		await page.evaluate(() => window.demo.close());
		if (errors.length) throw new Error(errors.join("\n"));
	} finally {
		await browser.close();
	}
}
module.exports = preview;
if (require.main === module) {
	const [width, height, wait, name] = process.argv.slice(2);
	preview({
		width: Number(width) || 1440,
		height: Number(height) || 900,
		wait: Number(wait) || 3400,
		name,
	}).catch((error) => {
		console.error(error);
		process.exitCode = 1;
	});
}
