export const spacingRange = { min: 1, max: 50, initial: 6, step: 0.1 };
export function clampSpacing(n: number) {
	const { min, max, initial, step } = spacingRange;
	if (!Number.isFinite(n)) return initial;
	return Math.round(Math.min(max, Math.max(min, n)) / step) / 10;
}

const defaults = {
	spacing: spacingRange.initial, labels: true, galaxyColors: true, dust: true,
	autoOrbit: false, doShowOrphans: true, doShowAttachments: false
};

export type Options = Readonly<typeof defaults>;

function dictionary(input: unknown): Record<string, unknown> {
	return input && typeof input === "object" ? input as Record<string, unknown> : {};
}

export function preferences(raw?: unknown): Options {
	const obj = dictionary(raw);
	// Accept preferences exported by the earlier local builds.
	const fields = { ...dictionary(obj.display), ...dictionary(obj.filters), ...obj };
	const result = { ...defaults };
	for (const key of Object.keys(defaults) as (keyof Options)[]) {
		const value = fields[key];
		if (key === "spacing") {
			if (typeof value === "number") result.spacing = clampSpacing(value);
		} else if (typeof value === "boolean") result[key] = value;
	}
	return Object.freeze(result);
}
