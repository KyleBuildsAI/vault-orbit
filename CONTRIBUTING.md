# Contributing to Vault Orbit 3D

Report bugs in [GitHub Issues](https://github.com/KyleBuildsAI/vault-orbit/issues). Include the plugin version, Obsidian version, operating system, approximate graph size and steps to reproduce. Use fictional note names and remove private paths from screenshots. The [sample vault](https://kylebuildsai.github.io/vault-orbit/demo.html) can reproduce many interaction bugs without exposing personal notes.

## Development

1. Install Node.js 24 and run `npm ci`.
2. Run `npm run release:check` to lint the plugin, test graph logic and verify the built files.
3. Set `SHELL_EXE` to a Chromium executable and run `npm run test:ui`. Set `TEST_GPU=1` to test hardware rendering on Windows.
4. For host integration changes, load `main.js`, `manifest.json` and `styles.css` in a disposable vault under `.obsidian/plugins/vault-orbit/`. Check the global graph, local view, popout windows and plugin unload.
5. Open a focused pull request describing the user-visible change and the tests you ran. Include a regression test where possible.

Keep note data local. Preserve keyboard navigation and reduced motion, and use synthetic data in videos and examples. Leave generated bundles and plugin settings out of commits.
