# Project history and review notes

The earlier Vault Orbit 2.x prototype was developed in a checkout of [3D Graph by Alexander Weichart](https://github.com/AlexW00/obsidian-3d-graph/tree/869a912f7199b3c6e6b02668398d32bc4be7e66b). That prototype was a fork and retains the original copyright notice. [Galaxy Graph](https://github.com/ZachFara/galaxy-graph) inspired the idea of coloring linked neighborhoods.

## What changed for 3.0

Version 3 is developed in a new repository. Its authors had access to the earlier prototype. This was not a blind clean-room process. The implementation separates the vault inventory from mutable simulation data and replaces the previous plugin integration, rendering controller, settings wrappers and event bus.

| Responsibility | Implementation |
| --- | --- |
| File inventory and undirected edges | `src/graph/Atlas.ts` builds symmetric neighbor sets and materializes a separate field per view. |
| Host lifecycle and local note switching | `src/OrbitPlugin.ts` registers commands, maintains open panes, batches change events and serializes preference writes. |
| Options | `src/Preferences.ts` validates a flat schema and imports older preferences. |
| Rendering and movement | `Stage.ts` and `CameraRig.ts` manage simulation, picking, selection, orbit and framing. |
| Build | `scripts/bundle.mjs` bundles the runtime with the corresponding dependency licenses. |

The Vault Orbit-specific timeline, graph analysis, layout, materials, labels, custom interface, interaction tests and synthetic vault were developed during the prototype and carried forward. The public third-party libraries Three.js and 3d-force-graph remain dependencies. They are separate projects from the Obsidian plugin 3D Graph.

This history is provided for transparent review under the [Obsidian Community directory developer policies](https://docs.obsidian.md/community-directory/developer-policies). Directory eligibility is for Obsidian to determine.
