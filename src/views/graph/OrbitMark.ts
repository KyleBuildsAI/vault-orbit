export const orbitIcon = "vault-orbit-3d";

// The header and Obsidian's icon registry share a 100-unit drawing.
export function orbitMark() {
	const svg = createSvg("svg");
	svg.setAttribute("viewBox", "0 0 100 100");
	svg.setAttribute("aria-hidden", "true");
	svg.classList.add("pg-logo");
	const plane = createSvg("g");
	plane.setAttribute("transform", "rotate(-43 50 50)");
	const orbit = createSvg("ellipse");
	orbit.setAttribute("cx", "50");
	orbit.setAttribute("cy", "50");
	orbit.setAttribute("rx", "47");
	orbit.setAttribute("ry", "33");
	orbit.setAttribute("stroke", "currentColor");
	orbit.setAttribute("stroke-width", "6");
	orbit.setAttribute("fill", "none");
	plane.append(orbit);
	for (const [x, y, radius] of [[50, 50, 12], [96.54, 45.41, 8.5], [13.99, 71.21, 10]]) {
		const node = createSvg("circle");
		node.setAttribute("cx", String(x));
		node.setAttribute("cy", String(y));
		node.setAttribute("r", String(radius));
		node.setAttribute("fill", "currentColor");
		node.setAttribute("stroke", "none");
		plane.append(node);
	}
	svg.append(plane);
	return svg;
}
