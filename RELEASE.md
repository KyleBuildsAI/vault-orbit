# Vault Orbit 3D 3.0.1

[Watch the 27-second video](https://kylebuildsai.github.io/vault-orbit/) · [Try the sample vault](https://kylebuildsai.github.io/vault-orbit/demo.html) · [Download the plugin](https://kylebuildsai.github.io/vault-orbit/vault-orbit-3.0.1.zip)

Explore your notes in a 3D graph. Rotate through neighborhoods of linked notes, replay the timeline, then trace the shortest path between any two notes. The 27-second demo uses fictional notes and speeds up the timeline.

## Changes

- Camera motion and timeline updates use the graph window's animation clock.
- Removed the unused remote graph loader and the optional physics engine that generated code at runtime.
- Tightened types and preference handling and simplified CSS selectors.
- Added automated plugin linting and GitHub build provenance. Only the three files Obsidian installs are attached to this release.

## Manual installation

1. Use the **Download the plugin** link above to get the manual ZIP. Extract it into your vault's `.obsidian/plugins/` folder.
2. Disable the earlier development build if installed. Restart Obsidian and enable **Vault Orbit 3D** in Community plugins.
3. Click the orbit icon or run **Open global 3D graph** in the command palette.

Requires Obsidian 1.8.7 or newer and WebGL. Tested in a desktop Chromium harness. Mobile behavior is unverified.

[Controls and migration](https://github.com/KyleBuildsAI/vault-orbit/blob/3.0.1/VAULT-ORBIT-3D.md) · [Project history](https://github.com/KyleBuildsAI/vault-orbit/blob/3.0.1/ORIGINS.md) · [Download the video](https://github.com/KyleBuildsAI/vault-orbit/releases/download/3.0.0/Vault-Orbit-3D-1080p.mp4)
