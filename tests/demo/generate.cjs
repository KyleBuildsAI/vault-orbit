const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const qa = path.resolve(__dirname, "../../.qa/real");
const root = path.join(qa, "Field Atlas");
const day = 86400000,
	epoch = new Date(2022, 0, 6, 11).getTime(),
	cutoff = new Date(2026, 11, 10, 15).getTime();
let seed = 8421;
const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
const pick = (arr) => arr[Math.floor(rand() * arr.length)];
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-");
const groupSpecs = [
	[
		"Astronomy",
		"Night Sky Atlas",
		63,
		0,
		[
			"Moonrise",
			"Pleiades",
			"Lunar halo",
			"Cassiopeia",
			"Orion",
			"Sirius",
			"Perseid shower",
			"Blue hour",
			"Summer triangle",
			"Venus",
		],
		[
			"over Cedar Ridge",
			"in winter",
			"from the pier",
			"through frosted glass",
			"in a long exposure",
			"at low tide",
			"on the horizon",
		],
	],
	[
		"Sound",
		"Field Recordings",
		43,
		42,
		[
			"Wind chimes",
			"Woodsmoke",
			"Night trains",
			"Rain on glass",
			"Magpies",
			"Swifts",
			"Voices",
			"Bicycle bells",
		],
		[
			"at first light",
			"under stone arches",
			"across the river",
			"after dark",
			"by the mill",
			"on tape",
			"at dusk",
		],
	],
	[
		"Water",
		"Tide Tables",
		32,
		179,
		["Kelp forests", "Ghost nets", "Rip currents", "Harbor seals", "Dune grasses", "Rock pools"],
		[
			"in spring",
			"around Point Reyes",
			"before the storm",
			"at Cape Flattery",
			"on the bay",
			"at Moss Landing",
		],
	],
	[
		"Photography",
		"The Darkroom",
		47,
		242,
		[
			"Red filters",
			"Tri-X",
			"Expired film",
			"Half frames",
			"Pinhole tests",
			"Still lifes",
			"Diptychs",
			"Portrait negatives",
		],
		[
			"in shade",
			"under sodium light",
			"after the flood",
			"on contact sheets",
			"at home",
			"in the field",
			"at sunset",
		],
	],
	[
		"Botany",
		"Seeds and Seasons",
		28,
		354,
		["Yarrow", "Milkweed", "Sorrel", "Rosemary", "Salvia", "Wild thyme"],
		["in dry shade", "from seed", "near the creek", "on the balcony", "after rain", "in clay soil"],
	],
	[
		"Writing",
		"The Distance Between",
		41,
		552,
		[
			"A small kindness",
			"Quiet streets",
			"Glass houses",
			"Letters home",
			"Falling stars",
			"The year of fog",
			"The last summer",
		],
		["first draft", "revisions", "opening", "notes on pacing", "final page", "motifs", "sketches"],
	],
	[
		"Architecture",
		"Places to Return To",
		24,
		710,
		["An old cinema", "The water tower", "A floating library", "The station", "A greenhouse"],
		["in ink", "at noon", "after midnight", "from above", "in miniature", "in ruins"],
	],
	[
		"Travel",
		"Westward",
		39,
		904,
		[
			"Salt flats",
			"The Coast Range",
			"The Mojave",
			"The Pacific Crest",
			"Pine Ridge",
			"Hidden Lake",
			"The Cascades",
		],
		["in fog", "by train", "at daybreak", "from the air", "on foot", "from memory"],
	],
	[
		"Music",
		"Tape Loops",
		22,
		1130,
		["Slow arpeggios", "Granular textures", "Crossfades", "Ghost rhythms", "Soft pads"],
		["in D minor", "at half speed", "in reverse", "for strings", "on the modular"],
	],
	[
		"Reading",
		"Books on the Nightstand",
		17,
		1398,
		["Margins", "Passages", "Bookmarks", "Underlines", "Dedications"],
		["in travel journals", "in poetry", "in natural history", "in short fiction"],
	],
	[
		"Recipes",
		"On the Hearth",
		10,
		1507,
		["Focaccia", "Rice porridge", "Pickled pears"],
		["with ginger", "with lemon", "with cardamom"],
	],
];
const notes = [],
	groups = [];
for (const [folder, title, count, offset, subjects, phrases] of groupSpecs) {
	const names = subjects.flatMap((a) => phrases.map((b) => a + (folder === "Writing" ? " - " : " ") + b));
	const group = [];
	for (let i = 0; i < count; i++) {
		const name = i === 0 ? title : names.splice(Math.floor(rand() * names.length), 1)[0];
		const burst = i % 5 === 0 ? rand() ** 2 : Math.min(1, (Math.floor(rand() * 5) + rand() * 0.34) / 4.4);
		const date = Math.round(
			epoch +
				day *
					(offset +
						burst * Math.min(1760 - offset, folder === "Astronomy" ? 1700 : 470 + 360 * rand())),
		);
		const ctime = i === 0 ? epoch + offset * day : date;
		const mtime = Math.round(ctime + (cutoff - ctime) * rand() ** 3);
		const tags = [
			slug(folder),
			i === 0
				? "index"
				: pick(["ideas", "reference", "journal", "notes", "observation", "draft", "archive"]),
		];
		const note = {
			name: name + ".md",
			basename: name,
			extension: "md",
			path: folder + "/" + name + ".md",
			tags,
			stat: { ctime, mtime },
			links: [],
		};
		group.push(note);
		notes.push(note);
	}
	groups.push(group);
}
const link = (a, b) => {
	if (a !== b && !a.links.includes(b.path) && !b.links.includes(a.path)) a.links.push(b.path);
};
for (const group of groups) {
	for (let i = 1; i < group.length; i++) {
		const n = group[i],
			earlier = group.slice(0, i);
		link(n, i < 6 || rand() < 0.52 ? group[0] : pick(earlier.slice(0, 7)));
		if (i > 3 && rand() < 0.74) link(n, pick(earlier));
		if (i > 10 && rand() < 0.38) link(n, pick(earlier));
	}
}
for (const [a, b, n] of [
	[0, 3, 5],
	[0, 2, 3],
	[1, 3, 2],
	[1, 8, 1],
	[1, 7, 1],
	[2, 4, 1],
	[2, 7, 2],
	[3, 5, 3],
	[3, 6, 3],
	[4, 7, 1],
	[5, 6, 3],
	[5, 7, 2],
	[5, 9, 1],
	[6, 7, 2],
]) {
	for (let i = 0; i < n; i++)
		link(groups[a][i === 0 ? 0 : Math.floor(rand() * groups[a].length)], pick(groups[b]));
}
for (const name of [
	"A letter to June",
	"Paths across water",
	"Green flash",
	"Cold air and oranges",
	"Indigo",
	"Farthest point north",
	"Late checkout",
	"Unfinished postcards",
]) {
	const ctime = Math.round(epoch + day * 1560 * rand());
	notes.push({
		name: name + ".md",
		basename: name,
		extension: "md",
		path: "Inbox/" + name + ".md",
		tags: ["inbox"],
		stat: { ctime, mtime: ctime + 4 * day },
		links: [],
	});
}
// Original excerpts for the index pages and the as-yet unlinked inbox notes.
const entries = [
	"Six winters on the same hill with the same pair of binoculars. I mark where the moon clears the trees and which stars survive the glow from town.",
	"The best recordings begin a minute before I expect them to. Keep the tape rolling through the pause after each train.",
	"At the lowest tide the rocks look like a street map. The narrow channels fill first, then the whole map disappears.",
	"Leave the edges of the strip in the print. The dates and frame numbers tell another story alongside the picture.",
	"Keep a record of the first shoots, even in the pots that never flower. I want to know what changes when I move the trays out of the wind.",
	"A collection about two sisters who remember the same road trip differently. Let the landscape carry the argument.",
	"The buildings I can still draw from memory. Visit each one in two kinds of light before drawing it again.",
	"Follow the old route to the coast. Stop where the road changes color or the radio loses its signal.",
	"A library of small sounds that change on repetition. Leave the clicks and room tone in the first pass.",
	"A reading list compiled from what people left in the pages. Pressed leaves, train tickets, shopping lists.",
	"Recipes that survived the move. Write down the smell or texture that tells me when each one is ready.",
];

groups.forEach((g, i) => {
	g[0].excerpt = entries[i];
});
const scraps = [
	"I found the photograph you asked about. It was tucked into the back of the atlas with your address penciled onto the margin.",
	"Look for the path the ferries leave at dawn. From the footbridge you can see three wakes crossing at once.",
	"The last sliver of sunlight went green just before the horizon swallowed it. Try again on a colder night.",
	"December smelled like this in the old kitchen. Someone had placed a bowl of orange peel on the radiator.",
	"The third dip turned the cotton almost black. A pale crease runs down the center where I folded it.",
	"The highway ends just beyond the row of yellow houses. Beyond that, boot prints in a single line.",
	"I kept the key until the last possible minute so I could listen to the piano upstairs.",
	"Half a sheet of stamps, nine cards and no return address. Decide which ones to send on Monday.",
];
notes.slice(-scraps.length).forEach((note, i) => {
	note.excerpt = scraps[i];
});

if (new Set(notes.map((n) => n.path)).size !== notes.length) throw Error("Duplicate names");
module.exports = notes;
if (require.main === module) {
	fs.mkdirSync(root, { recursive: true });
	for (const n of notes) {
		const target = path.join(root, n.path);
		fs.mkdirSync(path.dirname(target), { recursive: true });
		const body =
			"# " +
			n.basename +
			"\n\n" +
			n.tags.map((t) => "#" + t).join(" ") +
			"\n\n" +
			(n.excerpt ? n.excerpt + "\n\n" : "") +
			n.links.map((x) => "- [[" + path.basename(x, ".md") + "]]").join("\n") +
			"\n";
		fs.writeFileSync(target, body);
		n.stat.size = Buffer.byteLength(body);
	}
	fs.writeFileSync(path.join(qa, "manifest.json"), JSON.stringify(notes, null, 2));
	if (process.platform === "win32") {
		execFileSync(
			"powershell.exe",
			[
				"-NoProfile",
				"-NonInteractive",
				"-Command",
				`
 $ErrorActionPreference = "Stop"
 $notes = Get-Content -LiteralPath manifest.json -Raw | ConvertFrom-Json
 foreach($n in $notes) {
   $file = Get-Item -LiteralPath (Join-Path 'Field Atlas' $n.path)
   $file.CreationTimeUtc = [DateTimeOffset]::FromUnixTimeMilliseconds($n.stat.ctime).UtcDateTime
   $file.LastWriteTimeUtc = [DateTimeOffset]::FromUnixTimeMilliseconds($n.stat.mtime).UtcDateTime
 }
 `,
			],
			{ cwd: qa, windowsHide: true },
		);
		for (const n of notes) {
			const stat = fs.statSync(path.join(root, n.path));
			if (Math.abs(stat.birthtimeMs - n.stat.ctime) > 2 || Math.abs(stat.mtimeMs - n.stat.mtime) > 2)
				throw Error("Timestamp mismatch: " + n.path);
		}
	}
	console.log(
		"Generated",
		notes.length,
		"notes,",
		notes.reduce((sum, n) => sum + n.links.length, 0),
		"unique links.",
	);
}
