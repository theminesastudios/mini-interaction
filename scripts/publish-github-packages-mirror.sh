#!/usr/bin/env bash
set -euo pipefail

mirror_name="@theminesastudios/mini-interactions"
version="$(node -p "require('./package.json').version")"

if npm view "${mirror_name}@${version}" version >/dev/null 2>&1; then
  echo "${mirror_name}@${version} is already published to GitHub Packages; skipping."
  exit 0
fi

if [ ! -f dist/index.js ]; then
  echo "dist/index.js is missing; run bun run build before publishing." >&2
  exit 1
fi

backup="$(mktemp)"
cp package.json "$backup"
restore_package_json() {
  cp "$backup" package.json
  rm -f "$backup"
}
trap restore_package_json EXIT

node <<'NODE'
const fs = require("node:fs");
const path = "package.json";
const packageJson = JSON.parse(fs.readFileSync(path, "utf8"));
packageJson.name = "@theminesastudios/mini-interactions";
fs.writeFileSync(path, `${JSON.stringify(packageJson, null, 2)}\n`);
NODE

npm publish --ignore-scripts
