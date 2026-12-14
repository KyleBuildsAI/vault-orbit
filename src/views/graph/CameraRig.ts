import { PerspectiveCamera, Vector3 } from "three";
import type { OrbitControls } from "three/examples/jsm/controls/OrbitControls";
import type { Star } from "../../graph/Atlas";
import { point, fit, openingAngle } from "./Framing";

export class CameraRig {
	free = false;
	private animation = 0;
	private bounds = { tx: 1, ty: 1 };
	private width = 1;
	private height = 1;
	get busy() { return !!this.animation; }

	private get win() { return this.orbit.domElement.ownerDocument?.defaultView ?? window; }

	constructor(readonly eye: PerspectiveCamera, readonly orbit: OrbitControls, private settled: () => void) {
		orbit.minDistance = 12;
		// Convert the integration clock to OrbitControls' nominal 60 Hz rate.
		const tick = orbit.update.bind(orbit);
		orbit.update = (seconds = 0) => {
			orbit.autoRotateSpeed = 19.2 * Math.max(0, Math.min(seconds, 0.05));
			return tick();
		};
	}

	viewport(width: number, height: number, panel: number, bottom: number, top: number) {
		this.width = width;
		this.height = height;
		this.eye.setViewOffset(width, height, panel / 2, (bottom - top) / 2, width, height);
		const unit = 2 * Math.tan(this.eye.fov * Math.PI / 360) / height;
		this.bounds = {
			tx: unit * Math.max(78, (width - panel) / 2 - (panel ? 42 : 70)),
			ty: unit * Math.max(66, .454 * (height - bottom - top))
		};
	}

	screen(star: Star) {
		const { x, y, z } = point(star).project(this.eye);
		return { x: this.width * (.5 + .5*x), y: this.height * (.5 - .5*y), z };
	}

	orient(stars: Star[]) {
		const {tx, ty} = this.bounds;
		const q = openingAngle(stars, tx, ty);
		const v = new Vector3();
		for (const n of stars) {
			const p = point(n).applyQuaternion(q);
			v.set(n.vx ?? 0, n.vy ?? 0, n.vz ?? 0).applyQuaternion(q);
			n.x = p.x; n.y = p.y; n.z = p.z;
			n.vx = v.x; n.vy = v.y; n.vz = v.z;
		}
		this.orbit.target.setScalar(0);
		this.eye.position.set(0, 0, 500);
		this.eye.lookAt(this.orbit.target);
	}

	stop() {
		this.win.cancelAnimationFrame(this.animation);
		this.animation = 0;
	}

	fitTo(stars: Star[], focus: boolean, animated: boolean) {
		if (!stars.length || stars[0].x === undefined) return;
		const { tx, ty } = this.bounds;
		const inverse = this.eye.quaternion.clone().invert();
		const extent = fit(stars.map(n => point(n).applyQuaternion(inverse)), tx, ty);
		const clearance = !focus ? 120 : stars.length === 1 ? Math.max(230, 125/tx) : 215;
		const distance = Math.max(clearance, extent.distance + 15);
		this.free = focus;
		this.travel(extent.center.applyQuaternion(this.eye.quaternion), distance, animated ? 760 : 0);
	}

	zoom(factor: number, animated: boolean) {
		this.free = true;
		this.travel(this.orbit.target.clone(), Math.max(15, factor * this.orbit.getDistance()), animated ? 230 : 0);
	}

	private travel(destination: Vector3, range: number, duration: number) {
		this.stop();
		const target = this.orbit.target, eye = this.eye.position;
		const start = target.clone(), direction = eye.clone().sub(start);
		const r = direction.length();
		direction.normalize();
		const began = this.win.performance.now();
		const move = (time: number) => {
			const t = duration ? Math.min(1, Math.max(0, (time-began)/duration)) : 1;
			const weight = t*t*(3-2*t);
			target.lerpVectors(start, destination, weight);
			eye.copy(target).addScaledVector(direction, r + weight * (range - r));
			this.eye.lookAt(target);
			if (t < 1) this.animation = this.win.requestAnimationFrame(move);
			else {
				this.animation = 0;
				this.settled();
			}
		};
		move(began);
	}
}
