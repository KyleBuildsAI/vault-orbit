# Vault Orbit 3D

Explore connections between notes in Obsidian. Watch a network grow from its earliest notes, turn it to see overlapping neighborhoods, then pick two notes to find the shortest path between them.

[Watch the 27-second video](https://kylebuildsai.github.io/vault-orbit/) · [Try the sample vault](https://kylebuildsai.github.io/vault-orbit/demo.html) · [Download the plugin](https://kylebuildsai.github.io/vault-orbit/vault-orbit-3.0.1.zip)

[![Watch Vault Orbit 3D in the Field Notes sample vault](./docs/vault-orbit.png)](https://kylebuildsai.github.io/vault-orbit/)

The video uses 374 fictional notes. It shows a camera orbit, an accelerated timeline and a three-link path from *Field Recordings* to *Seeds and Seasons*.

## First run

1. Install **Vault Orbit 3D** from [Community plugins](https://community.obsidian.md/plugins/vault-orbit) or follow the [manual instructions](./VAULT-ORBIT-3D.md). WebGL is required. If you have a 2.x development copy, disable it first.
2. Click the orbit symbol in the ribbon to map your vault. For a smaller view, open a note and run **Vault Orbit 3D: Open local 3D graph**.
3. Drag to rotate, right-drag to pan and scroll to zoom. The outer slider adjusts spacing between 1 and 50. Press **F** to fit the view.
4. Press **/** to find a note. Choose **Trace path** to see how it connects to another note.
5. Press **Space** to replay dated notes. Set a date, change playback speed, or skip straight to the next period with activity.

**Created** uses the note's ISO creation property when valid, then the file's creation time. **Last edited** uses the latest modification. Each file appears once. Lines show current connections between visible files. Earlier edits and deleted files cannot be reconstructed.

## Privacy and performance

To include unlinked notes, Vault Orbit lists the paths of all Markdown files in the vault. Enabling **Attachments** extends that list to all files. The graph uses Obsidian's metadata cache, file dates, tags and resolved links locally. It saves preferences in the plugin folder. No note edits, telemetry, account, payment or network service are needed. Attachments are optional and can slow down large graphs.

## Development

Use Node.js 24, npm and Python 3. Run `npm ci` then `npm run release:check`. Run `npm run demo` to generate the offline sample using 374 fictional notes. Set `SHELL_EXE` to a Chromium executable for `npm run test:ui`. Use `TEST_GPU=1` for Windows GPU testing. After verification run `python scripts/package-release.py` to build the install and source archives.

[Contributing](./CONTRIBUTING.md) | [Controls and date behavior](./VAULT-ORBIT-3D.md) | [Project history](./ORIGINS.md) | [MIT license](./LICENSE)

Vault Orbit 3D is maintained by Kyle Coleman.
