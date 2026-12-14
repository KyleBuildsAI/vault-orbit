# Vault Orbit 3D 3.0.1

Vault Orbit 3D uses Obsidian's local file metadata and resolved links. It never edits your notes. The plugin runs locally, without a server or API key.

## Install on desktop

1. Extract the ZIP into your vault's hidden `.obsidian/plugins/` folder. The result should include `.obsidian/plugins/vault-orbit/main.js`, `styles.css` and `manifest.json` together. If you have the earlier development plugin in `vault-orbit-3d`, disable it before enabling this build. Keep a backup of that folder. To import previous preferences into a fresh install, copy only `data.json` before enabling the new plugin.
2. Restart Obsidian. In Settings > Community plugins, enable Vault Orbit 3D.
3. Open the command palette and choose **Vault Orbit 3D: Open global 3D graph**. For a single note and its neighbors, use **Open local 3D graph**.

You can keep the original 3D Graph installed. Vault Orbit 3D uses a separate plugin ID. The graph needs WebGL.

## Explore your vault

Drag the background to orbit. Slow orbit follows elapsed time so its speed stays consistent across display refresh rates. Release a fast drag to coast, or hold still briefly before releasing to stop. Grab the graph again to brake. Reduced motion disables coasting. Right-drag to pan and scroll to zoom. Drag a star to move it temporarily.

Hover to see a note's title in full color. Click to inspect it and dim unrelated notes. Ctrl-click to open its file in another tab. Colors distinguish groups of closely linked notes and can repeat. Unlinked notes appear in muted blue. The faint background specks are decorative. Turn off Distant stars under Display for a data-only view.

The spacing slider sits on the outer right edge of the camera controls. Drag up to bring notes closer together or down to spread them apart. Click the buttons at either end to change spacing by one step. Spacing ranges from 1 to 50. Double-click the slider to reset to 6. Link width is fixed at 1. Longer links are dimmed until highlighted. Press **F** to fit the current graph. Hidden attachments stay out of the simulation unless you turn on **Attachments**. Including them may cause lag.

Star size is fixed at 1 and sphere translucency at 55%. Zoom in and orbit to see nearby links bend through the glass and highlights shift across it. Fine mineral texture comes into view and the glow fades as you approach. Distant notes keep a little extra light so they stay visible.

The WebGL shader models each sphere as a lens. It samples the visible map for reflections and refraction, so objects outside the frame cannot appear in the glass. It uses no NVIDIA-specific features.

**Trace path** finds a shortest route between two visible notes. The details panel also suggests files with at least two shared neighbors and no direct link. Selecting one shows an existing route. A link is counted once even when two notes reference each other. Link pulses carry no direction.

## Read the timeline

Select the date to jump to a local calendar day, or drag the playhead. Each bar counts files in an active period. Heights use a square-root scale with a visible minimum. Hover over a bar for the exact count. Playback skips empty periods, so adjacent bars can be months apart. Picking a date in a gap shows files through that date. At 1x, Play reveals notes individually in date order. Notes with identical timestamps appear in file path order. Links fade in when both endpoints are visible. Select **Show all** for the whole range. The speed control cycles through 1x, 2x, 4x, 0.5x and 0.75x.

- **Created** prefers an ISO date or timestamp in the YAML `created` property. A date such as `2024-02-29` means local midnight. Other files use their creation time on disk. Imports and sync can change those dates.
- **Last edited** uses each file's current modification time. A file appears only once.
- Undated files appear only at the end. Today’s links are shown when both endpoints are visible. Past revisions, deleted notes and past link changes cannot be reconstructed from this data.
- The layout stays spatially consistent during playback. Time filtering keeps the full note layout stable. A soft boundary keeps detached groups close to the graph.

## Shortcuts

With focus in the map, use **/** for search, **Space** for playback, **F** to fit, **H** for a clean view and **Esc** to return. Search matches titles, paths and tags.

## Credits

Vault Orbit 3D by Kyle Coleman.

See [project history](./ORIGINS.md) for the development prototype and the new implementation. [Galaxy Graph](https://github.com/ZachFara/galaxy-graph) inspired the neighborhood colors. The 3D scene uses Three.js and 3d-force-graph.
