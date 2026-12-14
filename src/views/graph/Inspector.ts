import { TFile } from "obsidian";
import type { Star as Node } from "../../graph/Atlas";
import { shortestPath } from "../../graph/History";
import { Stage } from "./Stage";
import { button, count, date, el, icon, textButton, title } from "./Ui";

type Panel = "search" | "settings" | "note" | "route" | "dates";
export class Inspector {
	readonly root = el("aside", "inspector");
	private body = el("div", "body");
	private opener?: HTMLElement;
	private head = el("div", "head");
	private heading = el("h2");
	private back = button("back", "Back to search", () => this.search());
	mode?: Panel;
	private s = this.f.slice;
	constructor(private f: Stage, private change: () => void) {
		this.head.append(this.back, this.heading, button("close", "Close panel", () => this.close()));
		this.root.append(this.head, this.body);
		this.root.setAttribute("aria-label", "Graph inspector");
		this.root.hidden = true;
	}

	close(move = true) {
		const focused = this.f.selected.length > 0;
		if (this.root.contains(this.root.ownerDocument.activeElement)) this.opener?.focus({preventScroll: true});
		this.mode = undefined;
		this.root.hidden = true;
		this.body.replaceChildren();
		this.f.select([], false);
		this.change();
		if (focused && move) this.f.frame();
	}

	private panel(mode: Panel, label: string) {
		const wasFocused = this.f.selected.length > 0;
		if (!this.mode) this.opener = this.focussedElement();
		const restoreFocus = this.body.contains(this.root.ownerDocument.activeElement) || this.root.hidden;
		this.mode = mode;
		this.back.onclick = () => this.search();
		this.back.setAttribute("aria-label", this.back.title = "Back to search");
		this.heading.textContent = label;
		this.root.hidden = false;
		this.back.hidden = mode !== "note" && mode !== "route";
		this.head.classList.toggle("pg-has-back", !this.back.hidden);
		this.body.replaceChildren();
		this.body.scrollTop = 0;
		this.root.setAttribute("aria-label", label);
		this.change();
		if (restoreFocus) {
			this.heading.tabIndex = -1;
			this.heading.focus({preventScroll: true});
		}
		if (wasFocused && this.back.hidden) this.f.select([]);
	}

	private focussedElement() {
		const current = this.root.ownerDocument.activeElement;
		return current?.instanceOf(HTMLElement) ? current : undefined;
	}

	private row(n: Node, meta: string, choose: (n: Node) => void = this.note) {
		const btn = button(null, n.path, () => choose(n));
		btn.classList.add("pg-note");
		const dot = el("i", "dot");
		dot.style.backgroundColor = this.f.color(n);
		btn.append(dot, el("span", "name", title(n)), el("span", "meta", meta), icon("chevron"));
		return btn;
	}

	open = (n: Node) => {
		const file = this.f.plugin.app.vault.getAbstractFileByPath(n.path);
		if (file instanceof TFile) void this.f.plugin.app.workspace.getLeaf("tab").openFile(file);
	};

	note = (n: Node) => {
		const detail = this.s.info.details.get(n.id);
		if (!detail) return;
		this.panel("note", "Note details");
		this.f.select([n]);
		this.body.append(el("div", "big", title(n)), el("p", "path", n.path));
		const actions = el("div", "actions");
		actions.append(button("open", "Open file in new tab", () => this.open(n), "Open"),
			button("route", "Trace a path", () => this.search(n), "Trace path"));
		this.body.append(actions);
		if (n.tags.length) this.body.append(el("p", "tags", n.tags.map(t => "#" + t).join("   ")));
		const dates = el("div", "dates");
		dates.append(el("span", "", n.fromProperty ? "Created (property)" : "Created"), el("span", "", date(n.created)),
			el("span", "", "Last edited"), el("span", "", date(n.modified)));
		this.body.append(dates);
		if (detail.branches > 1) {
			this.body.append(el("h3", "", "A bridge between " + count(detail.branches, "part")),
				el("p", "", "Every route between " + count(detail.separatedPairs, "pair") +
				" of other files passes through this one."));
		}
		// Look for two-hop neighbors with independent supporting links. Score
		// by shared neighbors, excluding existing links and the note itself.
		const direct = new Set([n, ...detail.neighbors]);
		const overlap = new Map<Node, number>();
		for (const neighbor of detail.neighbors) {
			for (const candidate of this.s.info.details.get(neighbor.id)!.neighbors) {
				if (direct.has(candidate)) continue;
				overlap.set(candidate, (overlap.get(candidate) || 0) + 1);
			}
		}
		const related = [...overlap].filter(([, shared]) => shared >= 2)
			.sort((a, b) => b[1] - a[1]).slice(0, 3);
		if (related.length) {
			this.body.append(el("h3", "", "Possible connections"),
				el("p", "", "These files share neighbors with this one, but have no direct link. Select one to trace a route."));
			for (const [candidate, shared] of related) {
				this.body.append(this.row(candidate, shared + " shared", other => this.trace(n, other)));
			}
		}
		this.body.append(el("h3", "", count(detail.degree, "direct link")));
		const ordered = [...detail.neighbors].sort((a,b) => b.modified - a.modified);
		this.list(ordered, this.body, this.note);
	};

	private list(nodes: Node[], root: HTMLElement, pick: (n: Node) => void, paths = false) {
		const more = textButton("Show more", () => batch());
		let offset = 0;
		const batch = () => {
			more.remove();
			for (const n of nodes.slice(offset, offset + 30)) {
				const folder = n.path.split("/").slice(0, -1).join("/");
				root.append(this.row(n, paths && folder ? folder : count(this.s.info.details.get(n.id)!.degree, "link"), pick));
			}
			offset += 30;
			if (nodes.length > offset) root.append(more);
		};
		batch();
	}

	search = (from?: Node) => {
		this.panel(from ? "route" : "search", from ? "Trace a path" : "Find a note");
		if (from) {
			this.body.append(el("p", "", "From “" + title(from) + "” to"));
			this.back.setAttribute("aria-label", this.back.title = "Back to note");
			this.back.onclick = () => this.note(from);
		}
		const input = el("input", "search");
		input.type = "search";
		input.placeholder = "Title, folder or #tag";
		input.setAttribute("aria-label", input.placeholder);
		const results = el("div", "results");
		const pick = (n: Node) => from ? this.trace(from, n) : this.note(n);
		const update = () => {
			const q = input.value.trim().toLocaleLowerCase();
			const found = this.s.shown.filter(n => n !== from && (n.path.toLocaleLowerCase().includes(q) ||
				n.tags.some(t => ("#" + t).toLocaleLowerCase().includes(q))));
			results.replaceChildren(el("p", "fine", found.length.toLocaleString() + (found.length === 1 ? " match" : " matches") + " in view"));
			this.list(found, results, pick, true);
			input.onkeydown = e => {
				if (e.key === "Enter" && found.length) pick(found[0]);
			};
		};
		this.body.append(input, results);
		input.oninput = update;
		update();
		input.focus();
	};

	private trace(from: Node, to: Node) {
		this.panel("route", "Shortest path");
		const route = shortestPath(this.s.info, from.id, to.id);
		this.back.setAttribute("aria-label", this.back.title = "Choose a destination");
		this.back.onclick = () => this.search(from);
		if (!route.length) {
			this.body.append(el("p", "", "No route joins “" + title(from) + "” and “" + title(to) + "” in this view."));
		} else {
			this.f.select(route);
			this.body.append(el("p", "lead", count(route.length - 1, "link") + " from “" + title(from) + "” to “" + title(to) + "”."));
			let offset = 0;
			const more = textButton("Show more steps", () => batch());
			const batch = () => {
				more.remove();
				for (const n of route.slice(offset, offset + 40)) this.body.append(this.row(n, String(++offset)));
				if (offset < route.length) this.body.append(more);
			};
			batch();
		}
		this.body.append(textButton("Choose another destination", () => this.search(from)));
	}

	dates = () => {
		this.panel("dates", "About the timeline");
		const fromMeta = this.s.nodes.filter(n => n.fromProperty).length;
		this.body.append(el("h3", "", "Created"),
			el("p", "", count(fromMeta, "file") + " with a valid ISO date in the created property. Other files use their creation time on disk. Copying or syncing can reset that date."),
			el("h3", "", "Last edited"), el("p", "", "Each file appears once, at its most recent save. Earlier revisions are unavailable."),
			el("h3", "", "Reading the graph"),
			el("p", "", "Bar heights use a square-root scale so quiet periods stay visible. Hover for exact file counts. The timeline skips empty periods. Select the date to pick any day, including a day between bars. Undated files appear only at the end."),
			el("p", "", "The graph uses current links. The timeline cannot tell when a link was added or removed."),
			el("h3", "", "Controls"), el("p", "", "Drag to rotate, right-drag to pan and scroll to zoom. Select a star to inspect it. Ctrl-click opens a file directly."),
			el("p", "", "Press / to search, Space to play or pause, F to fit, H to hide controls and Esc to return."));
	};

	settings = () => {
		this.panel("settings", "Display");
		const prefs = this.f.settings;
		const toggle = (label: string, value: boolean, run: (b: boolean) => void, hint?: string) => {
			const input = el("input");
			input.type = "checkbox";
			input.setAttribute("role", "switch");
			input.checked = value;
			input.onchange = () => run(input.checked);
			const row = el("label", "setting");
			const caption = el("span", "", label);
			if (hint) {
				caption.append(el("span", "hint", hint));
				input.setAttribute("aria-label", label);
				input.setAttribute("aria-description", hint);
			}
			row.append(caption, input);
			this.body.append(row);
		};
		toggle("Galaxy colors", prefs.galaxyColors, v => void this.f.plugin.update({ galaxyColors: v }));
		toggle("Distant stars", prefs.dust, v => void this.f.plugin.update({ dust: v }));
		toggle("Unlinked files", !!prefs.doShowOrphans, v => void this.f.plugin.update({ doShowOrphans: v }));
		toggle("Attachments", !!prefs.doShowAttachments, v => void this.f.plugin.update({ doShowAttachments: v }), "May cause lag.");
		const controls = el("div", "actions");
		controls.append(textButton("Reset display", () => {
			void this.f.plugin.update(null);
			this.settings();
		}));
		this.body.append(controls);
	};
}
