import { Basis } from "../../graph/History";
import { Slice } from "../../graph/Slice";
import { icon, button, count, date, el, select, setButton, textButton } from "./Ui";

const playbackSpeeds = [1, 2, 4, .5, .75];

export class Playback {
	readonly root = el("div", "timeline");
	private stamp = el("span", "stamp");
	private picker = el("input", "picker");
	private track = el("div", "track");
	private bars = el("div", "bars");
	private cursor = el("div", "cursor");
	private axis = el("div", "axis");
	private readout = el("div", "readout");
	private summary = el("span", "summary");
	private range = el("input", "range");
	private play = button("play", "Play timeline", () => this.toggle());
	private prev = button("prev", "Previous period", () => this.step(this.s.index - 1));
	private next = button("next", "Next period", () => this.step(this.s.next));
	private speed = playbackSpeeds[0];
	private timer = 0;
	private position = 1;
	private trackWidth = 0;
	private lastIndex = -1;
	private period = "";
	private reduced = matchMedia("(prefers-reduced-motion: reduce)");
	private all = textButton("Show all", () => this.step(this.s.end));
	private observer: ResizeObserver;

	private get win() { return this.root.ownerDocument.defaultView ?? window; }

	constructor(private s: Slice, private seek: (index: number, through?: number, take?: number) => void, basis: (b: Basis) => void, help: () => void) {
		this.root.setAttribute("role", "group");
		this.root.setAttribute("aria-label", "Timeline");
		const transport = el("div", "transport");
		this.play.classList.add("pg-play");
		const speed = textButton(this.speed + "x", () => {
			this.speed = playbackSpeeds[(playbackSpeeds.indexOf(this.speed) + 1) % playbackSpeeds.length];
			speed.textContent = this.speed + "x";
			speed.setAttribute("aria-label", "Change playback speed, " + this.speed + "x");
		});
		speed.classList.add("pg-speed");
		speed.title = "Change playback speed";
		speed.setAttribute("aria-label", speed.title + ", " + this.speed + "x");
		transport.append(this.prev, this.play, this.next, speed);
		const left = el("div", "time-left");
		const dateField = el("label", "date-field");
		this.picker.type = "date";
		this.picker.setAttribute("aria-label", "Jump to date");
		this.picker.onchange = () => {
			const value = this.picker.value;
			if (!value || !this.picker.validity.valid) return;
			const through = +new Date(value + "T23:59:59.999");
			this.stop();
			this.seek(s.end, through);
		};
		dateField.append(icon("calendar"), this.stamp, this.picker);
		dateField.title = "Jump to date";
		left.append(dateField, transport);
		const top = el("div", "time-top");
		const mode = select<Basis>("Date source", {created: "Created", modified: "Last edited"}, s.basis, b => {
			this.stop();
			basis(b);
		});
		const source = el("label", "source");
		const field = el("span", "field");
		field.append(mode, icon("chevron"));
		source.append(el("span", "", "Date source"), field);
		top.append(el("span", "time-title", "Timeline"), this.summary, this.all, button("info", "How dates work", help));
		this.range.type = "range";
		this.range.min = "0";
		this.range.step = "1";
		this.range.setAttribute("aria-label", "Timeline cutoff");
		let pending = 0;
		this.range.oninput = () => {
			this.stop();
			if (pending) return;
			pending = this.win.requestAnimationFrame(() => {
				pending = 0;
				if (this.root.isConnected) this.step(this.range.valueAsNumber);
			});
		};
		this.range.onpointermove = event => {
			const r = this.range.getBoundingClientRect();
			const f = Math.min(1, Math.max(0, (event.clientX - r.left) / r.width));
			const i = Math.round(f * s.end);
			const bin = s.time.bins[i];
			if (!bin) return;
			this.readout.textContent = this.interval(i) + "  ·  " + count(bin.count, this.noun);
			this.readout.style.left = Math.max(0, Math.min(r.width - 185, f * r.width - 93)) + "px";
			this.readout.hidden = false;
		};
		this.range.onpointerleave = () => this.readout.hidden = true;
		this.readout.hidden = true;
		this.track.append(this.bars, this.cursor, this.range, this.readout);
		const plot = el("div", "plot");
		plot.append(top, this.track, this.axis);
		this.root.append(left, plot, source);
		this.observer = new ResizeObserver(() => {
			this.trackWidth = this.track.clientWidth;
			this.move(this.position);
			this.drawAxis();
		});
		this.observer.observe(this.track);
		this.build();
	}

	private localDate(ms: number) {
		if (!ms) return "";
		const d = new Date(ms);
		return new Date(ms - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
	}

	private get noun() { return this.s.nodes.some(n => n.isAttachment) ? "file" : "note"; }
	private get clock() { return ["hour", "minute", "second"].includes(this.s.time.unit); }

	private label(ms: number, short = false) {
		if (!ms) return "Undated";
		const d = new Date(ms);
		if (this.clock) return d.toLocaleTimeString(undefined, {
			hour: "numeric", minute: "2-digit", second: this.s.time.unit === "second" ? "2-digit" : undefined,
		});
		if (!short) return date(ms);
		const {unit} = this.s.time;
		return d.toLocaleDateString(undefined, unit === "year" ? {year: "numeric"} :
			unit === "month" ? {month: "short", year: "numeric"} : {month: "short", day: "numeric"});
	}

	private interval(i: number) {
		const {bins, first, last, unit} = this.s.time;
		const a = Math.max(first, bins[i].start), b = Math.min(last, bins[i].end);
		const from = this.label(a, unit === "month" || unit === "year");
		const to = this.label(b, unit === "month" || unit === "year");
		return this.clock || from === to ? from : from + " to " + to;
	}

	private intervalText(index: number) {
		if (!this.s.time.bins.length) return "";
		if (this.clock) return " at " + this.interval(index);
		if (this.s.time.unit === "day") return " on " + this.interval(index);
		return " in " + this.interval(index);
	}

	private drawAxis() {
		this.axis.replaceChildren();
		const {time, end} = this.s;
		if (!time.bins.length) return;
		const ticks = Math.min(Math.max(1, Math.floor(this.track.clientWidth / 110)), end);
		const months = time.unit === "month" && end > 15 && time.bins.every((bin, i) =>
			(!i || time.bins[i - 1].end + 1 === bin.start) && new Date(bin.start).getMonth() === new Date(bin.end).getMonth());
		const stride = [3,6,12,24,48,96].find(n => n >= end / Math.max(1, ticks)) ?? 96;
		const positions = months ? time.bins.map((_,i) => i).filter(i => i === 0 || i === end ||
			(i >= stride * .68 && end - i >= stride * .68 && (new Date(time.first).getMonth() + i) % stride === 0)) :
			Array.from({length: ticks + 1}, (_,i) => ticks ? Math.round(i / ticks * end) : 0);
		for (const index of positions) {
			const label = el("span", "tick", this.label(index === end ? time.last : Math.max(time.first, time.bins[index].start), true));
			label.style.left = (ticks ? 100 * index / end : 0) + "%";
			this.axis.append(label);
		}
	}

	build() {
		this.stop();
		const {bins} = this.s.time;
		const peak = Math.max(...bins.map(b => b.count), 1);
		this.bars.replaceChildren();
		this.track.classList.toggle("pg-still", bins.length < 2);
		for (const b of bins) {
			const bar = el("i");
			// All bins contain activity. Reserve a visible base even for a
			// single note next to a bulk import, then scale the remaining height.
			const ratio = Math.sqrt(b.count / peak);
			bar.style.height = "calc(" + (100 * ratio) + "% + " + (4 * (1 - ratio)) + "px)";
			this.bars.append(bar);
		}
		this.picker.min = this.localDate(this.s.time.first);
		this.picker.max = this.localDate(this.s.time.last);
		this.picker.disabled = this.picker.min === this.picker.max;
		this.range.max = String(this.s.end);
		this.root.querySelector<HTMLButtonElement>(".pg-speed")!.disabled = !bins.length || this.s.nodes.length < 2;
		this.range.disabled = !this.s.end;
		this.play.disabled = !bins.length || this.s.nodes.length < 2;
		this.lastIndex = -1;
		this.drawAxis();
		this.update();
	}

	move(position: number) {
		this.position = position;
		this.cursor.style.transform = "translate3d(" + (this.trackWidth * position) + "px,0,0)";
	}

	update(keepPosition = false) {
		const {time, index, end, cutoff} = this.s;
		const bin = time.bins[index];
		if (!keepPosition && !this.timer) this.move(end ? index / end : 1);
		this.next.disabled = this.all.hidden = this.s.full;
		if (index !== this.lastIndex || !keepPosition) {
			this.lastIndex = index;
			this.period = this.intervalText(index);
			this.summary.title = bin ? this.interval(index) : "";
			this.picker.value = this.localDate(cutoff);
			this.stamp.textContent = this.label(cutoff);
			this.stamp.title = this.clock ? date(cutoff) : "Showing files through " + date(cutoff);
			this.range.value = String(index);
			this.range.setAttribute("aria-valuetext", this.clock ? date(cutoff) + " " + this.label(cutoff) : date(cutoff));
			this.prev.disabled = index === 0;
			this.cursor.hidden = !end && this.play.disabled;
			Array.from(this.bars.children).forEach((b, i) => b.classList.toggle("pg-future", i > index));
		}
		const period = this.period;
		this.summary.textContent = bin ? (this.clock ? date(cutoff) + "  ·  " : "") +
			count(Math.min(bin.count, this.s.shown.length - bin.total + bin.count), this.noun) + period + (time.unknown ? "  ·  " + time.unknown + " undated" : "")
			: "No dated files";
	}

	step(index: number) {
		this.stop();
		this.seek(index);
	}

	toggle() {
		if (this.timer || this.play.disabled) return this.stop();
		if (this.s.full) {
			this.move(0);
			this.seek(0, undefined, 1);
		}
		this.lastIndex = -1;
		setButton(this.play, "pause", "Pause timeline");
		const segment = () => {
			const {end, next, time, shown} = this.s;
			const start = shown.length;
			const total = next === end ? this.s.nodes.length : time.bins[next].total;
			const remaining = total - start;
			if (remaining <= 0) return this.stop();
			const from = this.position;
			const to = next === end ? 1 : (next + .5) / end;
			// Busy periods get extra time. At normal speed give each note its
			// own frame, even after a stall or when returning from a hidden tab.
			const period = Math.min(1400, 22000 / Math.max(1, end));
			// The former 1x pace is now 4x. Scale the whole interval, including
			// sparse periods, so both timing and node spacing change together.
			const duration = 4 * Math.max(period * Math.min(1, remaining / time.bins[next].count), remaining * 45);
			let elapsed = 0, last = this.win.performance.now();
			const tick = (now: number) => {
				const dt = Math.max(0, Math.min(64, now - last));
				last = now;
				elapsed += Math.min(dt * this.speed, duration / remaining);
				const t = Math.min(1, elapsed / duration);
				if (!this.reduced.matches || t === 1) this.move(from + (to - from) * t);
				const count = start + Math.floor(t * remaining);
				if (count > this.s.shown.length) this.seek(next, undefined, count);
				if (t < 1) this.timer = this.win.requestAnimationFrame(tick);
				else if (this.s.full) this.stop();
				else segment();
			};
			this.timer = this.win.requestAnimationFrame(tick);
		};
		segment();
	}

	stop() {
		this.win.cancelAnimationFrame(this.timer);
		this.timer = 0;
		setButton(this.play, "play", "Play timeline");
	}

	destroy() {
		this.observer.disconnect();
		this.stop();
	}
}
