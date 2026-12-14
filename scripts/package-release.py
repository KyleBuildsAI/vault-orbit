"""Package the release assets and a reviewed allowlist of public source files."""
import json
from hashlib import sha256
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED

root = Path(__file__).resolve().parents[1]
out = root / "release"
manifest = json.loads((root / "manifest.json").read_text(encoding="utf-8"))
plugin = manifest["id"]
assets = ["main.js", "manifest.json", "styles.css", "LICENSE", "VAULT-ORBIT-3D.md", "ORIGINS.md"]
sources = [
    "README.md", "LICENSE", "CONTRIBUTING.md", "eslint.config.mjs", ".github/workflows/attest.yml", "RELEASE.md", "VAULT-ORBIT-3D.md", "docs/vault-orbit.png",
    "package.json", "package-lock.json", "tsconfig.json", "ORIGINS.md",
    "manifest.json", "styles.css", "versions.json", ".gitignore",
    "scripts/check-release.mjs", "scripts/package-release.py", "scripts/bundle.mjs",
    "src/OrbitPlugin.ts", "src/Preferences.ts",
]
for pattern in ["src/graph/*.ts", "src/views/graph/*.ts", "tests/*.cjs", "tests/demo/*.cjs",
                "tests/demo/host.css", "tests/demo/host.js"]:
    sources.extend(sorted(p.relative_to(root).as_posix() for p in root.glob(pattern)))

def pack(target, files):
    with ZipFile(target, "w", compression=ZIP_DEFLATED) as archive:
        for name, path in files.items():
            if path.is_symlink() or root not in path.resolve().parents:
                raise ValueError(name)
            archive.write(path, name)
    with ZipFile(target) as archive:
        if archive.testzip() or any(archive.read(n) != f.read_bytes() for n, f in files.items()):
            raise ValueError("Package verification failed")
    print(target.name, len(files), "files verified")

out.mkdir(exist_ok=True)
runtime = {plugin + "/" + f: root / f for f in assets}
runtime[plugin + "/Third-party-notices.txt"] = out / "Third-party-notices.txt"
for name, path in runtime.items():
    (out / name).parent.mkdir(exist_ok=True)
    (out / name).write_bytes(path.read_bytes())
pack(out / (plugin + ".zip"), runtime)
pack(out / (plugin + "-source.zip"), {f: root / f for f in sources})
checks = [out / plugin / f for f in assets[:3]] + [out / (plugin + ".zip"), out / (plugin + "-source.zip")]
(out / "SHA256SUMS").write_text("".join(
    sha256(file.read_bytes()).hexdigest() + "  " + file.relative_to(out).as_posix() + "\n"
    for file in checks
), encoding="utf-8")
