import createScene, {type ForceGraph3DInstance} from "3d-force-graph";
import type { PerspectiveCamera } from "three";
import type { OrbitControls } from "three/examples/jsm/controls/OrbitControls";
import type OrbitPlugin from "../../OrbitPlugin";
import type { Options } from "../../Preferences";
import { reconcile, type Arc, type Field, type Star } from "../../graph/Atlas";
import { neighborhoodColors } from "../../graph/Colors";
import { Slice } from "../../graph/Slice";
import type { Basis } from "../../graph/History";
import { Starlight } from "./Starlight";
import { OrbitMomentum } from "./OrbitMomentum";
import { CameraRig } from "./CameraRig";
import { configureLayout } from "./Layout";
import { title } from "./Ui";

export class Stage {
	readonly instance: ForceGraph3DInstance;
	readonly slice = new Slice();
	private data: Field;
	private rig: CameraRig;
	private light: Starlight;
	private motion: OrbitMomentum;
	private palette = new Map<string,string>();
	private strength = new Map<Star,number>();
	private traced = new Set<Arc>();
	private pointer = false;
	private tick = 0;
	private gap: number;
	private spacingFrame = 0;
	private observer: IntersectionObserver;
	private events = new AbortController();
	private preference = matchMedia("(prefers-reduced-motion: reduce)");
	private occluded = 0;
	panelWidth = 0;
	silent = false;
	selected: Star[] = [];
	over: Star | null = null;
	onSelect?: (star: Star | null, open?: boolean) => void;
	onChanged?: (rebuild: boolean) => void;
	onFrame?: () => void;
	get settings() { return this.plugin.options; }
	get camera() { return this.rig.eye; }
	get width() { return this.instance.width(); }
	get height() { return this.instance.height(); }
	get reduced() { return this.preference.matches; }
	get inset() {
		if (this.silent) return 0;
		const compact = this.height < 520;
		return this.occluded + (this.width < 680 ? (compact ? 136 : 180) : (compact ? 96 : 140));
	}

	private get win() { return this.host.ownerDocument.defaultView ?? window; }

	constructor(readonly plugin: OrbitPlugin, private host: HTMLElement, readonly local: boolean) {
		this.gap = plugin.options.spacing;
		this.data = plugin.field(local);
		this.instance = createScene({
			rendererConfig: { antialias: false, alpha: true },
			controlType: "orbit"
		})(host);
		const engine = this.instance;
		const controls = engine.controls() as OrbitControls;
		this.rig = new CameraRig(engine.camera() as PerspectiveCamera, controls, this.spin);
		this.motion = new OrbitMomentum(host, this.camera, controls, this.preference, () => {
			this.spin();
			this.light.refreshFocus();
		});
		engine.showNavInfo(false).backgroundColor("rgba(13, 14, 18, 0)").linkVisibility(false)
			.nodeRelSize(1).nodeColor(this.color).linkHoverPrecision(0).d3AlphaDecay(.035);
		engine.nodeLabel((star: Star) => {
			const element = createSpan();
			element.classList.add("pg-tooltip");
			element.innerText = title(star);
			return element.outerHTML;
		});
		engine.onNodeClick((star: Star, event) => {
			this.onSelect?.(star, event.detail >= 2 || event.metaKey || event.ctrlKey);
		});
		engine.onNodeHover(this.onNodeHover).onBackgroundClick(() => this.onSelect?.(null));
		this.light = new Starlight(engine, {
			slice: this.slice,
			color: this.color,
			dust: () => this.settings.dust,
			picking: () => !this.motion.active && this.pointer,
			onFrame: () => this.onFrame?.(),
			focus: star => star === this.over && !this.motion.active ? 2 :
				this.strength.get(star) ?? (this.selected.length ? -1 : 0),
			linkFocus: line => !this.selected.length ? 0 : this.traced.has(line) ? 1 : -1
		});
		engine.onEngineTick(() => {
			if (this.rig.free) return;
			const frame = ++this.tick;
			if (frame === 1) {
				if (this.slice.shown.length >= 6) this.rig.orient(this.data.nodes);
				this.frame([], false);
			} else if (frame === 48 && this.slice.full && !controls.autoRotate) this.frame();
		});
		const signal = this.events.signal;
		host.addEventListener("pointerenter", () => { this.pointer = true; }, { signal });
		host.addEventListener("pointerleave", () => {
			this.pointer = false;
			this.onNodeHover(null);
		}, { signal });
		this.preference.addEventListener("change", this.spin, { signal });
		controls.addEventListener("start", this.takeControl);
		this.observer = new IntersectionObserver(changes => {
			if (changes.some(entry => entry.isIntersecting)) engine.resumeAnimation();
			else { this.motion.stop(); engine.pauseAnimation(); }
		});
		this.updateDimensions();
		this.install(true);
		this.observer.observe(host);
	}

	private install(fresh: boolean) {
		const n = this.data.nodes.length;
		if (fresh) { this.rig.free = false; this.tick = 0; }
		this.applyFilter();
		configureLayout(this.instance, this.data.nodes, this.settings.spacing);
		const passes = n > 3000 ? 3 : n > 800 ? 20 : 63;
		this.instance.cooldownTicks(this.reduced ? 1 : 78).warmupTicks(fresh ? passes : 0)
			.graphData({ nodes: this.data.nodes, links: this.data.links });
		this.spin();
	}

	reload() {
		const next = this.plugin.field(this.local);
		const kind = reconcile(this.data, next);
		if (kind === "dates") this.applyFilter();
		if (kind !== "layout") return;
		const count = this.data.nodes.length;
		this.data = next;
		this.install(this.local || count === 0 || Math.abs(count - next.nodes.length) > count / 5);
	}

	configure(prev: Options) {
		const now = this.settings;
		if (prev.spacing !== now.spacing) {
			this.previewSpacing(now.spacing);
			configureLayout(this.instance, this.data.nodes, now.spacing);
		}
		if (prev.doShowAttachments !== now.doShowAttachments) this.reload();
		if (prev.doShowOrphans !== now.doShowOrphans) this.applyFilter();
		if (prev.galaxyColors !== now.galaxyColors) this.paint();
		this.spin();
		this.onChanged?.(false);
	}

	private paint() {
		this.palette = this.settings.galaxyColors ? neighborhoodColors(this.slice.nodes) : new Map<string, string>();
		this.light.refresh();
	}

	color = (n: Star) => this.palette.get(n.id) ?? "#91ccff";

	applyFilter(basis?: Basis) {
		this.slice.load(this.data, this.settings, basis);
		this.paint();
		this.select([], false);
		this.onChanged?.(true);
	}

	seek(period: number, date?: number, count?: number) {
		this.slice.seek(period, date, count);
		if (this.selected.length || (this.over && !this.slice.visible(this.over))) this.select([], false);
	}

	onNodeHover = (star: Star | null) => {
		this.over = this.pointer && star && this.slice.visible(star) ? star : null;
		this.spin();
		this.light.refreshFocus();
	};

	select(path: Star[], move = true) {
		this.strength.clear();
		this.traced.clear();
		this.selected = path;
		this.over = null;
		if (path.length === 1) {
			for (const other of path[0].neighbors) this.strength.set(other, 1);
			for (const line of path[0].links) this.traced.add(line);
		}
		path.forEach((n,i) => {
			this.strength.set(n, 2);
			if (i === 0) return;
			const edge = n.links.find(link => link.ends.includes(path[i-1]));
			if (edge) this.traced.add(edge);
		});
		this.light.refreshFocus();
		if (move) this.frame(path);
		this.spin();
	}

	private spin = () => {
		const idle = !(this.reduced || this.motion.active || this.rig.busy || this.over);
		this.rig.orbit.autoRotate = this.settings.autoOrbit && idle;
	};

	private takeControl = () => {
		this.rig.free = true;
		this.rig.stop();
		this.motion.stop();
		this.spin();
	};

	previewSpacing(value: number) {
		this.takeControl();
		this.win.cancelAnimationFrame(this.spacingFrame);
		const startGap = this.gap, start = this.win.performance.now();
		const adjust = (time: number) => {
			const t = this.reduced ? 1 : Math.min(1, Math.max(0,(time-start)/320));
			const next = value + (startGap-value) * (1-t)**4;
			this.light.scalePositions((next + 4)/(this.gap + 4), this.rig.orbit.target);
			this.gap = next;
			this.spacingFrame = t === 1 ? 0 : this.win.requestAnimationFrame(adjust);
		};
		this.spacingFrame = this.win.requestAnimationFrame(adjust);
	}

	updateDimensions(panel = this.panelWidth, sheet = this.occluded) {
		this.panelWidth = panel;
		this.occluded = sheet;
		const w = this.host.clientWidth, h = this.host.clientHeight;
		if (Math.min(w,h) < 1) return;
		this.instance.height(h).width(w);
		this.rig.viewport(w,h,panel,this.inset,this.silent ? 0 : 64);
		if (!this.rig.free) this.frame([],false,true);
	}

	project(star: Star) { return this.rig.screen(star); }

	frame(focus: Star[] = [], animated = true, all = false) {
		this.motion.stop();
		const list = all ? this.slice.nodes : this.slice.shown;
		this.rig.fitTo(focus.length ? focus : list, !!focus.length, animated && !this.reduced);
		this.spin();
	}

	zoom(factor: number) {
		this.motion.stop();
		this.rig.zoom(factor, !this.reduced);
		this.spin();
	}

	destroy() {
		this.events.abort();
		this.observer.disconnect();
		this.win.cancelAnimationFrame(this.spacingFrame);
		this.rig.orbit.removeEventListener("start", this.takeControl);
		this.rig.stop();
		this.motion.destroy();
		const engine = this.instance;
		engine.pauseAnimation();
		this.light.destroy();
		this.rig.orbit.dispose();
		const composer = engine.postProcessingComposer();
		for (const target of [composer.renderTarget1,composer.renderTarget2]) target.dispose();
		engine._destructor();
		engine.renderer().dispose();
	}
}
