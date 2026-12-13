import { Plugin, TFile, Notice, addIcon, getAllTags, ItemView, WorkspaceLeaf, App } from "obsidian";
import { Atlas, dateOf, RecordData } from "./graph/Atlas";
import { Options, preferences } from "./Preferences";
import { orbitMark, orbitIcon } from "./views/graph/OrbitMark";
import { Explorer } from "./views/graph/Explorer";
import { Stage } from "./views/graph/Stage";

const panels = {
	map: { id: "vault-orbit-map", label: "Vault Orbit 3D", command: "Open global 3D graph" },
	near: { id: "vault-orbit-near", label: "Vault Orbit 3D (local)", command: "Open local 3D graph" }
};
type Scope = keyof typeof panels;

function* readInventory(app: App, media: boolean): Generator<RecordData> {
	const files = media ? app.vault.getFiles() : app.vault.getMarkdownFiles();
	for (const file of files) {
		const meta = app.metadataCache.getFileCache(file);
		const override = dateOf(meta?.frontmatter?.created);
		yield {
			path: file.path, name: file.name,
			isAttachment: file.extension.toLowerCase() !== "md",
			tags: meta ? Array.from(new Set(getAllTags(meta) ?? []), t => t.replace(/^#/, "")) : [],
			created: override || file.stat?.ctime || 0, modified: file.stat?.mtime ?? 0,
			fromProperty: override > 0
		};
	}
}

export default class OrbitPlugin extends Plugin {
	options = preferences();
	private index?: Atlas;
	private openViews = new Set<OrbitPane>();
	private anchor?: string;
	private writes = Promise.resolve();

	async onload() {
		this.options = preferences(await this.loadData());
		addIcon(orbitIcon, orbitMark().innerHTML);
		for (const modeKey of Object.keys(panels) as Scope[]) {
			const spec = panels[modeKey];
			this.registerView(spec.id, leaf => new OrbitPane(leaf, modeKey, this));
			this.addCommand({ id: modeKey, name: spec.command, callback: () => this.show(modeKey) });
		}
		this.addRibbonIcon(orbitIcon, panels.map.label, () => this.show("map"));
		const { vault, metadataCache, workspace } = this.app;
		this.registerEvent(workspace.on("file-menu", (menu, file) => {
			if (!(file instanceof TFile)) return;
			menu.addItem(item => item.setTitle("Explore nearby notes").setIcon(orbitIcon)
				.onClick(() => this.show("near", file.path)));
		}));
		this.registerEvent(workspace.on("file-open", file => {
			if (file) this.follow(file.path);
		}));

		let pending = 0;
		const schedule = () => {
			this.index = undefined;
			window.clearTimeout(pending);
			pending = window.setTimeout(() => {
				for (const view of this.openViews) view.forceGraph?.reload();
			}, 200);
		};
		this.register(() => window.clearTimeout(pending));
		this.registerEvent(vault.on("rename", (file, previous) => {
			if (previous === this.anchor) this.anchor = file.path;
			schedule();
		}));
		this.registerEvent(vault.on("delete", schedule));
		this.registerEvent(vault.on("create", schedule));
		this.registerEvent(vault.on("modify", schedule));
		this.registerEvent(metadataCache.on("resolved", schedule));
	}

	private follow(path: string) {
		if (path === this.anchor) return;
		this.anchor = path;
		for (const pane of this.openViews) if (pane.modeKey === "near") pane.forceGraph?.reload();
	}

	private async show(modeKey: Scope, path?: string) {
		const workspace = this.app.workspace;
		if (modeKey === "near") {
			const origin = path ?? workspace.getActiveFile()?.path;
			if (!origin) { new Notice("Select a note to see its neighbors."); return; }
			this.follow(origin);
		}
		const spec = panels[modeKey];
		const existing = workspace.getLeavesOfType(spec.id)[0];
		if (existing) await workspace.revealLeaf(existing);
		else await workspace.getLeaf(modeKey === "near" ? "split" : "tab")
			.setViewState({ type: spec.id, active: true });
	}

	field(local = false) {
		this.index ??= new Atlas(readInventory(this.app, this.options.doShowAttachments), this.app.metadataCache.resolvedLinks);
		const path = local ? this.anchor ?? this.app.workspace.getActiveFile()?.path ?? "" : undefined;
		return this.index.field(path);
	}

	update(patch: Partial<Options> | null) {
		const prev = this.options;
		const next = preferences(patch ? { ...prev, ...patch } : {});
		if (prev.doShowAttachments !== next.doShowAttachments) this.index = undefined;
		this.options = next;
		for (const view of this.openViews) view.forceGraph?.configure(prev);
		this.writes = this.writes.then(() => this.saveData(next)).catch(() => {
			new Notice("Could not save Vault Orbit preferences.");
		});
		return this.writes;
	}

	track(pane: OrbitPane) {
		this.openViews.add(pane);
		return () => { this.openViews.delete(pane); };
	}
}

class OrbitPane extends ItemView {
	forceGraph?: Stage;
	explorer?: Explorer;
	private forget?: () => void;

	constructor(leaf: WorkspaceLeaf, readonly modeKey: Scope, private host: OrbitPlugin) {
		super(leaf);
	}

	getIcon() { return orbitIcon; }
	getDisplayText() { return panels[this.modeKey].label; }
	getViewType() { return panels[this.modeKey].id; }
	onResize() { this.explorer?.layout(); }

	async onOpen() {
		const container = this.contentEl;
		const make = (name: string, parent: HTMLElement) => {
			const child = container.ownerDocument.createElement("div");
			child.className = "pg-" + name;
			parent.appendChild(child);
			return child;
		};
		container.classList.add("pg-host");
		const region = make("app", container);
		try {
			const stage = new Stage(this.host, make("scene", region), this.modeKey === "near");
			this.forceGraph = stage;
			this.explorer = new Explorer(stage, region);
			this.forget = this.host.track(this);
		} catch (reason) {
			this.forceGraph?.destroy();
			this.forceGraph = undefined;
			region.replaceChildren();
			const message = make("empty", region);
			message.setAttribute("role","alert");
			message.textContent = "Graph unavailable. Check WebGL support and reopen this view.";
			console.error("Vault Orbit failed to initialize", reason);
		}
	}

	async onClose() {
		this.forget?.();
		this.explorer?.destroy();
		this.forceGraph?.destroy();
		this.explorer = undefined;
		this.forceGraph = undefined;
		this.contentEl.replaceChildren();
		this.contentEl.classList.remove("pg-host");
	}
}
