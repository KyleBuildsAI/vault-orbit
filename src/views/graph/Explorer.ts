import { clampSpacing, spacingRange } from "../../Preferences";
import { Labels } from "./Labels";
import { Stage } from "./Stage";
import { Inspector } from "./Inspector";
import { Playback } from "./Playback";
import { orbitMark } from "./OrbitMark";
import { button, count, el } from "./Ui";

export class Explorer {
	private header = el("div", "header");
	private stats = el("div", "stats");
	private rail = el("div", "rail");
	private spread = el("input", "spread");
	private spreadValue = el("span", "spread-value");
	private labels = new Labels(this.f);
	private empty = el("div", "empty");
	private playback: Playback;
	private inspector: Inspector;
	private orbit = button("orbit", "Slow orbit", () => void this.f.plugin.update({ autoOrbit: !this.display.autoOrbit }));
	private names = button("labels", "Note labels", () => void this.f.plugin.update({ labels: !this.display.labels }));
	private hide = button("hide", "Hide controls (H)", () => this.cinema());
	private restore = button("restore", "Show controls (H)", () => this.cinema());
	private s = this.f.slice;
	private get display() { return this.f.settings; }
	private panels = new Map<string, HTMLButtonElement>();

	constructor(private f: Stage, private root: HTMLElement) {
		const brand = el("div", "brand");
		const wordmark = el("span", "wordmark", "Vault Orbit");
		wordmark.append(el("span", "dimension", " 3D"));
		brand.append(orbitMark(), wordmark);
		const vault = el("div", "vault");
		vault.append(el("div", "vault-name", f.local ? "Local graph" : f.plugin.app.vault.getName?.() || "Vault"), this.stats);
		const search = button("search", "Find a note (/)", () => this.toggle("search"));
		search.classList.add("pg-find", "pg-captioned");
		search.append(el("span", "caption", "Find a note"), el("kbd", "shortcut", "/"));
		const settings = button("settings", "Display settings", () => this.toggle("settings"));
		this.panels.set("search", search).set("settings", settings);
		this.header.append(brand, vault, search, settings);
		this.header.setAttribute("role", "group");
		this.header.setAttribute("aria-label", "Graph tools");
		this.rail.setAttribute("role", "group");
		this.rail.setAttribute("aria-label", "Camera and labels");
		this.empty.setAttribute("role", "status");
		this.rail.append(button("plus", "Zoom in", () => f.zoom(.78)), button("minus", "Zoom out", () => f.zoom(1.28)),
			button("fit", "Fit graph (F)", () => f.frame()), el("div", "divider"), this.orbit, this.names, this.hide);
		this.restore.classList.add("pg-restore");
		this.restore.hidden = true;
		this.inspector = new Inspector(f, () => this.layout());
		const spacing = el("div", "spacing");
		spacing.setAttribute("role", "group");
		spacing.setAttribute("aria-label", "Graph spacing");
		const spread = this.spread;
		spread.title = "Drag up to shrink, down to expand. Double-click to reset.";
		spread.type = "range";
		spread.min = String(spacingRange.min);
		spread.max = String(spacingRange.max);
		spread.step = String(spacingRange.step);
		spread.setAttribute("aria-label", "Spread notes apart");
		spread.setAttribute("aria-orientation", "vertical");
		spread.oninput = () => {
			this.spreadValue.textContent = spread.value;
			f.previewSpacing(spread.valueAsNumber);
		};
		spread.onchange = () => void this.f.plugin.update({ spacing: spread.valueAsNumber });
		spread.ondblclick = () => void this.f.plugin.update({ spacing: spacingRange.initial });
		const adjust = (step: number) => {
			void this.f.plugin.update({ spacing: clampSpacing(this.display.spacing + step) });
		};
		spacing.append(button("compact", "Shrink node spacing", () => adjust(-1)), spread,
			button("expand", "Expand node spacing", () => adjust(1)), this.spreadValue);
		this.rail.append(spacing);
		this.playback = new Playback(this.s, this.seek, basis => f.applyFilter(basis), () => this.toggle("dates"));
		root.append(this.header, this.rail, this.empty, this.playback.root, this.inspector.root, this.restore);
		f.onSelect = (n, open) => {
			if (open && n) return this.inspector.open(n);
			if (f.silent) this.cinema();
			this.playback.stop();
			if (n) this.inspector.note(n);
			else this.inspector.close();
		};
		f.onChanged = data => {
			if (data) {
				if (this.inspector.mode !== "settings") this.inspector.close(false);
				this.playback.build();
			}
			this.update();
		};
		f.onFrame = () => this.labels.draw();
		root.tabIndex = 0;
		root.addEventListener("pointerdown", e => {
			if ((e.target as HTMLElement).closest(".pg-scene")) root.focus({preventScroll: true});
		});
		root.onkeydown = this.keys;
		this.layout();
		this.update();
	}

	private toggle(mode: "search" | "settings" | "dates") {
		this.playback.stop();
		if (this.inspector.mode === mode) this.inspector.close();
		else this.inspector[mode]();
	}

	layout() {
		const panel = this.inspector;
		const sheet = !panel.root.hidden && this.root.clientWidth < 580;
		const side = !panel.root.hidden && !sheet ? panel.root.offsetWidth + 16 : 0;
		const lower = sheet && this.root.clientHeight >= 520 ? Math.round(this.root.clientHeight * .42) + 12 : 0;
		this.f.updateDimensions(side, lower);
		this.rail.hidden = !!panel.mode;
		for (const [mode, btn] of this.panels) btn.setAttribute("aria-pressed", String(panel.mode === mode));
	}

	private cinema() {
		if (!this.f.silent) this.inspector.close(false);
		this.f.silent = !this.f.silent;
		this.root.classList.toggle("pg-silent", this.f.silent);
		this.restore.hidden = !this.f.silent;
		this.layout();
	}

	private keys = (e: KeyboardEvent) => {
		if (e.ctrlKey || e.altKey || e.metaKey || e.isComposing) return;
		const target = (e.target as HTMLElement).tagName;
		if (e.key === "Escape") {
			if (this.f.silent) this.cinema();
			else if (this.inspector.mode) this.inspector.close();
			else this.playback.stop();
			this.root.focus();
		} else if (target === "INPUT" || target === "SELECT") return;
		else if (e.key === "/" && !this.f.silent) this.toggle("search");
		else if (e.key === " " && target !== "BUTTON") this.playback.toggle();
		else if (e.key.toLowerCase() === "h") this.cinema();
		else if (e.key.toLowerCase() === "f") this.f.frame();
		else return;
		e.preventDefault();
		e.stopPropagation();
	};

	private update(playing = false) {
		const notes = this.s.shown.length, links = this.s.links;
		this.stats.textContent = count(notes, this.f.settings.doShowAttachments ? "file" : "note") + "   ·   " + count(links, "link");
		if (playing) {
			this.empty.hidden = notes > 0;
			this.playback.update(true);
			return;
		}
		this.spread.value = String(this.display.spacing);
		this.spreadValue.textContent = this.spread.value;
		this.empty.hidden = notes > 0;
		this.empty.textContent = "No files in view. Add a note or check the display filters.";
		this.orbit.disabled = this.f.reduced;
		this.orbit.title = this.f.reduced ? "Orbit disabled by reduced motion" : "Slow orbit";
		this.orbit.setAttribute("aria-pressed", String(this.display.autoOrbit && !this.f.reduced));
		this.names.setAttribute("aria-pressed", String(this.display.labels));
		this.playback.update();
	}

	private seek = (index: number, through?: number, take?: number) => {
		const reframe = this.f.selected.length;
		if (this.inspector.mode) this.inspector.close();
		this.f.seek(index, through, take);
		if (reframe) this.f.frame([], true, true);
		this.update(take !== undefined);
	};

	destroy() {
		this.root.onkeydown = null;
		this.labels.destroy();
		this.playback.destroy();
	}
}
