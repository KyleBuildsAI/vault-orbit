import { PerspectiveCamera, Spherical, Vector3 } from "three";
import type { OrbitControls } from "three/examples/jsm/controls/OrbitControls";

// Observe the rotation OrbitControls actually applied. A pan, zoom or node
// drag can cover a lot of pixels without rotating the camera at all.
export class OrbitMomentum {
	private pointer: number | null = null;
	private last = 0;
	private yaw = 0;
	private pitch = 0;
	private travel = 0;
	private frame = 0;
	private offset = new Vector3();
	private angle = new Spherical();
	private events = new AbortController();

	private get win() { return this.root.ownerDocument.defaultView ?? window; }

	constructor(
		private root: HTMLElement, private camera: PerspectiveCamera,
		private controls: OrbitControls, private reduced: MediaQueryList,
		private sync: () => void,
	) {
		// Bubble after the canvas controls, including their pointer capture.
		const options = {signal: this.events.signal};
		root.addEventListener("pointerdown", this.begin, options);
		root.addEventListener("pointermove", this.sample, options);
		root.addEventListener("pointerup", this.release, options);
		root.addEventListener("pointercancel", this.stop, options);
		root.addEventListener("wheel", this.stop, options);
		root.ownerDocument.defaultView?.addEventListener("blur", this.stop, options);
		reduced.addEventListener("change", this.stop, options);
	}

	get active() { return this.pointer !== null || !!this.frame; }

	private read() {
		return this.angle.setFromVector3(this.offset.subVectors(this.camera.position, this.controls.target));
	}

	private begin = (event: PointerEvent) => {
		this.stop();
		if (!event.isPrimary || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey ||
			!this.controls.enabled || this.reduced.matches) return;
		this.pointer = event.pointerId;
		this.yaw = this.pitch = this.travel = 0;
		this.last = event.timeStamp;
		this.read();
		this.sync();
	};

	private sample = (event: PointerEvent) => {
		if (event.pointerId !== this.pointer) return;
		if (!this.controls.enabled) return this.stop();
		const {theta, phi} = this.angle;
		this.read();
		const delta = this.angle.theta - theta;
		const dx = Math.atan2(Math.sin(delta), Math.cos(delta));
		const dy = this.angle.phi - phi;
		const dt = Math.max(1, event.timeStamp - this.last);
		this.last = event.timeStamp;
		this.travel += Math.hypot(dx, dy);
		// Smooth uneven mouse event spacing over the last ~40 ms.
		const blend = 1 - Math.exp(-dt / 40);
		this.yaw += (dx * 1000 / dt - this.yaw) * blend;
		this.pitch += (dy * 1000 / dt - this.pitch) * blend;
	};

	private release = (event: PointerEvent) => {
		if (event.pointerId !== this.pointer) return;
		const speed = Math.hypot(this.yaw, this.pitch);
		const age = Math.max(0, event.timeStamp - this.last);
		// Leave precise adjustments alone. Holding still before release brakes.
		if (this.travel < .07 || speed < .85 || age >= 95 || !this.controls.enabled) return this.stop();
		const gain = Math.min(4, (speed - .85) * .75) / speed * (1 - age / 95);
		this.yaw *= gain;
		this.pitch *= gain;
		this.pointer = null;
		this.last = this.win.performance.now();
		this.frame = this.win.requestAnimationFrame(this.coast);
		this.root.classList.add("pg-coasting");
	};

	private coast = (now: number) => {
		const dt = Math.max(0, now - this.last) / 1000;
		if (dt > .25 || !this.controls.enabled) return this.stop();
		this.last = Math.max(now, this.last);
		// Integrate exponential drag exactly, independent of display refresh rate.
		const decay = Math.exp(-dt / .32);
		const step = .32 * (1 - decay);
		const angle = this.read();
		angle.theta += this.yaw * step;
		angle.phi += this.pitch * step;
		if (angle.phi <= 0 || angle.phi >= Math.PI) this.pitch = 0;
		angle.makeSafe();
		this.camera.position.setFromSpherical(angle).add(this.controls.target);
		this.camera.lookAt(this.controls.target);
		this.yaw *= decay;
		this.pitch *= decay;
		if (Math.hypot(this.yaw, this.pitch) < .025) return this.stop();
		this.frame = this.win.requestAnimationFrame(this.coast);
	};

	stop = () => {
		if (!this.active) return;
		this.win.cancelAnimationFrame(this.frame);
		this.frame = 0;
		this.pointer = null;
		this.root.classList.remove("pg-coasting");
		this.sync();
	};

	destroy() {
		this.stop();
		this.events.abort();
	}
}
