/* Small offline stand-in for Obsidian APIs used by Vault Orbit 3D. No vault or network access. */
function createDemo(files) {
	class Events {
		callbacks = new Map();
		on(event, fn) {
			if (!this.callbacks.has(event)) this.callbacks.set(event, new Set());
			this.callbacks.get(event).add(fn);
			return { off: () => this.off(event, fn) };
		}
		off(event, fn) {
			this.callbacks.get(event)?.delete(fn);
		}
		trigger(event, ...args) {
			this.callbacks.get(event)?.forEach((fn) => fn(...args));
		}
	}
	class Component {
		handlers = [];
		register(fn) {
			this.handlers.push(fn);
		}
		registerEvent(event) {
			this.register(event.off);
		}
		registerDomEvent(target, type, fn, options) {
			target.addEventListener(type, fn, options);
			this.register(() => target.removeEventListener(type, fn, options));
		}
		registerInterval(id) {
			this.register(() => clearInterval(id));
		}
		unload() {
			this.handlers
				.splice(0)
				.reverse()
				.forEach((fn) => fn());
		}
	}
	class Plugin extends Component {
		views = new Map();
		constructor() {
			super();
			this.app = app;
		}
		registerView(type, fn) {
			this.views.set(type, fn);
		}
		addCommand() {}
		addRibbonIcon() {}
		async loadData() {
			return this.saved || null;
		}
		async saveData(value) {
			this.saved = JSON.parse(JSON.stringify(value));
		}
	}
	class ItemView extends Component {
		constructor(leaf) {
			super();
			this.app = app;
			this.leaf = leaf;
			this.containerEl = document.querySelector("main");
			this.contentEl = this.containerEl.querySelector(".view-content");
		}
		onResize() {}
	}
	function child(parent, tag, options = {}) {
		if (typeof options === "string") options = { cls: options };
		const el = document.createElement(tag);
		if (options.cls) el.className = Array.isArray(options.cls) ? options.cls.join(" ") : options.cls;
		if (options.text != null) el.textContent = options.text;
		for (const [k, v] of Object.entries(options.attr || {})) el.setAttribute(k, v);
		parent?.append(el);
		return el;
	}
	window.createSpan = () => document.createElement("span");
	window.createSvg = tag => document.createElementNS("http://www.w3.org/2000/svg", tag);
	Node.prototype.instanceOf = function (type) { return this instanceof type; };
	window.createEl = (tag, options) => child(null, tag, options);
	window.createDiv = (o) => child(null, "div", o);
	Object.assign(HTMLElement.prototype, {
		createEl(tag, options) {
			return child(this, tag, options);
		},
		createDiv(options) {
			return child(this, "div", options);
		},
		createSpan(options) {
			return child(this, "span", options);
		},
		empty() {
			this.replaceChildren();
		},
		addClass(...names) {
			this.classList.add(...names);
		},
		removeClass(...names) {
			this.classList.remove(...names);
		},
		toggleClass(name, force) {
			this.classList.toggle(name, force);
		},
		setText(text) {
			this.textContent = text;
		},
		setAttr(key, value) {
			this.setAttribute(key, value);
		},
		hide() {
			this.hidden = true;
		},
		show() {
			this.hidden = false;
		},
	});
	class ButtonComponent {
		constructor(parent) {
			this.buttonEl = child(parent, "button", "clickable-icon");
		}
		setButtonText(text) {
			this.buttonEl.textContent = text;
			return this;
		}
		setTooltip(label) {
			this.buttonEl.title = label;
			this.buttonEl.setAttribute("aria-label", label);
			return this;
		}
		setClass(cls) {
			this.buttonEl.classList.add(cls);
			return this;
		}
		onClick(fn) {
			this.buttonEl.addEventListener("click", fn);
			return this;
		}
		setDisabled(flag) {
			this.buttonEl.disabled = flag;
			return this;
		}
		setIcon(name) {
			this.buttonEl.textContent = { eraser: "↺", settings: "⚙", x: "×", cross: "×" }[name] || name;
			return this;
		}
	}
	class TextComponent {
		constructor(parent, type = "text") {
			this.inputEl = child(parent, "input");
			this.inputEl.type = type;
		}
		setLimits(min, max, step) {
			Object.assign(this.inputEl, { min, max, step });
			return this;
		}
		setValue(v) {
			this.inputEl[this.inputEl.type === "checkbox" ? "checked" : "value"] = v;
			return this;
		}
		onChange(fn) {
			const el = this.inputEl;
			el.addEventListener("input", () =>
				fn(el.type === "checkbox" ? el.checked : el.type === "range" ? el.valueAsNumber : el.value),
			);
			return this;
		}
	}
	class Setting {
		constructor(parent) {
			this.settingEl = child(parent, "label", "setting-item");
			this.nameEl = child(this.settingEl, "span");
		}
		setName(name) {
			this.nameEl.textContent = name;
			return this;
		}
		setClass(cls) {
			this.settingEl.classList.add(cls);
			return this;
		}
		addToggle(fn) {
			fn(new TextComponent(this.settingEl, "checkbox"));
			return this;
		}
		addSlider(fn) {
			fn(new TextComponent(this.settingEl, "range"));
			return this;
		}
	}
	class Notice {
		constructor(text) {
			const notice = child(document.body, "div", { cls: "demo-notice", text });
			setTimeout(() => notice.remove(), 4200);
		}
	}

	class TFile {
		constructor(info) {
			Object.assign(this, info);
		}
	}
	const notes = files.map((f) => new TFile(f));
	const byPath = new Map(notes.map((n) => [n.path, n]));
	const resolvedLinks = Object.fromEntries(
		notes.map((n) => [n.path, Object.fromEntries(n.links.map((p) => [p, 1]))]),
	);
	const dialog = document.querySelector("dialog");
	const labelDate = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", year: "numeric" });
	function readNote(note) {
		dialog.replaceChildren();
		const close = child(dialog, "button", {
			cls: "demo-close",
			text: "×",
			attr: { "aria-label": "Close note" },
		});
		close.onclick = () => dialog.close();
		child(dialog, "div", {
			cls: "demo-meta",
			text: note.path.split("/")[0] + "  /  " + labelDate.format(note.stat.ctime),
		});
		child(dialog, "h1", { text: note.basename });
		child(dialog, "div", { cls: "demo-tags", text: note.tags.map((t) => "#" + t).join("   ") });
		if (note.excerpt) child(dialog, "p", { text: note.excerpt });
		const sections = [
			["Links", note.links.map((id) => byPath.get(id))],
			["Backlinks", notes.filter((n) => n.links.includes(note.path))],
		];
		for (const [heading, group] of sections) {
			if (!group.length) continue;
			child(dialog, "h2", { text: heading + "  ·  " + group.length });
			for (const n of group) {
				const link = child(dialog, "button", { cls: "demo-reference", text: n.basename });
				link.onclick = () => readNote(n);
			}
		}
		if (!dialog.open) dialog.showModal();
		dialog.scrollTop = 0;
		close.focus({ preventScroll: true });
	}
	dialog.addEventListener("click", (event) => {
		const r = dialog.getBoundingClientRect();
		if (
			event.clientX < r.left ||
			event.clientX > r.right ||
			event.clientY < r.top ||
			event.clientY > r.bottom
		)
			dialog.close();
	});
	// Keep graph keyboard shortcuts inactive while a sample note is open.
	window.addEventListener(
		"keydown",
		(event) => {
			if (!dialog.open) return;
			event.stopImmediatePropagation();
			if (event.key === "Escape") dialog.close();
		},
		true,
	);
	const leaf = { openFile: async (file) => readNote(file) };
	const app = {
		vault: Object.assign(new Events(), {
			getName: () => "Field Notes",
			getFiles: () => notes,
			getMarkdownFiles: () => notes,
			getAbstractFileByPath: (path) => byPath.get(path),
			getFileByPath: (path) => byPath.get(path),
		}),
		workspace: Object.assign(new Events(), {
			containerEl: document.body,
			getActiveFile: () => null,
			getLeaf: () => leaf,
		}),
		metadataCache: Object.assign(new Events(), {
			getFileCache: (file) => file,
			resolvedLinks,
		}),
	};
	window.app = app;
	const obsidian = {
		addIcon() {},
		Plugin,
		ItemView,
		TFile,
		Events,
		Notice,
		ButtonComponent,
		TextComponent,
		Setting,
		ExtraButtonComponent: ButtonComponent,
		getAllTags: (file) => file.tags.map((tag) => "#" + tag),
	};
	async function start(PluginClass) {
		const plugin = new PluginClass();
		await plugin.onload();
		const view = plugin.views.get("vault-orbit-map")(leaf);
		await view.onOpen();
		const observer = new ResizeObserver(() => view.onResize());
		observer.observe(view.contentEl);
		return {
			plugin,
			view,
			async close() {
				observer.disconnect();
				await view.onClose();
				view.unload();
				plugin.unload();
			},
		};
	}
	return { obsidian, start };
}
