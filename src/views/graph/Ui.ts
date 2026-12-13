import type { Star as Node } from "../../graph/Atlas";

const paths = {
	expand: "M8 8 4 4m0 5V4h5m7 12 4 4m0-5v5h-5M12 10a2 2 0 1 1 0 4 2 2 0 1 1 0-4Z",
	compact: "M3 3 8 8m0-5v5H3m18 13-5-5m0 5v-5h5M12 10a2 2 0 1 1 0 4 2 2 0 1 1 0-4Z",
	search: "M19 19l-4.4-4.4 M16.5 10a6.5 6.5 0 1 1-13 0 6.5 6.5 0 1 1 13 0Z",
	play: "M6 4L19 12 6 20Z",
	pause: "M6 4h4v16H6zM14 4h4v16h-4z",
	prev: "M18 5 8 12l10 7zM5 5v14",
	next: "M6 5l10 7-10 7zM19 5v14",
	close: "M5 5l14 14M5 19 19 5",
	fit: "M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z",
	plus: "M5 12h14M12 5v14",
	minus: "M5 12h14",
	orbit: "M5.4 9A9 9 0 0 1 20 6M19 2l1 4-4 1M18.6 15A9 9 0 0 1 4 18m1 4-1-4 4-1M15.5 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0Z",
	labels: "M3 7V4h13v3M9.5 4v15M6 19h7M15 11h6m-3 0v8",
	settings: "M3 6h4m4 0h10M3 18h4m4 0h10M3 12h10m4 0h4M11 6a2 2 0 1 1-4 0 2 2 0 1 1 4 0Zm0 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0Zm6-6a2 2 0 1 1-4 0 2 2 0 1 1 4 0Z",
	hide: "M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6",
	restore: "M9 3v6H3m12-6v6h6m0 6h-6v6m-6 0v-6H3",
	open: "M14 4h6v6m-9 3 9-9M9 5H5a1 1 0 0 0-1 1v13a1 1 0 0 0 1 1h13a1 1 0 0 0 1-1v-4",
	route: "M7 6a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0Zm10 12a2.5 2.5 0 1 1 5 0 2.5 2.5 0 1 1-5 0ZM7 6h10a3 3 0 0 1 0 6H7a3 3 0 0 0 0 6h10",
	info: "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM12 11v5m0-9v.5",
	back: "M20 12H4m7-7-7 7 7 7",
	chevron: "M9 6l6 6-6 6",
	calendar: "M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2ZM8 3v4m8-4v4M3 10h18",
	spark: "M10 4Q9 12 2 13q7 1 8 9 1-8 8-9-7-1-8-9ZM18 2v6m-3-3h6",
};
export type Icon = keyof typeof paths;

export function icon(name: Icon) {
	const ns = "http://www.w3.org/2000/svg";
	const svg = document.createElementNS(ns, "svg");
	svg.setAttribute("viewBox", "0 0 24 24");
	svg.setAttribute("aria-hidden", "true");
	const p = document.createElementNS(ns, "path");
	p.setAttribute("d", paths[name]);
	if (name === "play" || name === "pause") p.setAttribute("fill", "currentColor");
	svg.append(p);
	return svg;
}

export function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = "", text = "") {
	const element = document.createElement(tag);
	if (cls) element.className = "pg-" + cls;
	if (text) element.textContent = text;
	return element;
}

export function setButton(btn: HTMLButtonElement, name: Icon | null, title: string, text = "") {
	btn.title = title;
	btn.setAttribute("aria-label", title);
	btn.replaceChildren();
	if (name) btn.append(icon(name));
	if (text) btn.append(el("span", "caption", text));
}

export function button(name: Icon | null, title: string, run: () => void, caption = "") {
	const btn = el("button", "btn");
	btn.type = "button";
	setButton(btn, name, title, caption);
	btn.onclick = run;
	return btn;
}

export function textButton(label: string, run: () => void) {
	return button(null, label, run, label);
}

export function select<T extends string>(label: string, labels: Record<T, string>, current: T, run: (value: T) => void) {
	const menu = el("select", "select");
	menu.setAttribute("aria-label", label);
	menu.title = label;
	for (const key of Object.keys(labels) as T[]) menu.add(new Option(labels[key], key));
	menu.value = current;
	menu.onchange = () => run(menu.value as T);
	return menu;
}

export const title = (node: Node) => node.name.replace(/\.md$/i, "");
export const count = (n: number, noun: string) => n.toLocaleString() + " " + noun + (n === 1 ? "" : "s");
export const date = (ms: number) => ms ? new Date(ms).toLocaleDateString(undefined,
	{month: "short", day: "numeric", year: "numeric"}) : "Undated";

