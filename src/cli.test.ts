import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

function runCli(cwd: string, args: string[]) {
	return spawnSync(process.execPath, [path.resolve(import.meta.dirname, "cli.ts"), "generate", ...args], {
		cwd,
		encoding: "utf8",
	});
}

test("explicit unreadable module directories fail instead of generating an empty manifest", () => {
	const cwd = mkdtempSync(path.join(tmpdir(), "mini-interactions-cli-"));
	try {
		const result = runCli(cwd, ["--commands", "missing", "--out", "generated.ts"]);

		assert.notEqual(result.status, 0);
		assert.match(result.stderr, /Cannot read module directory/);
	} finally {
		rmSync(cwd, { recursive: true, force: true });
	}
});

test("default optional module directories may be absent", () => {
	const cwd = mkdtempSync(path.join(tmpdir(), "mini-interactions-cli-"));
	try {
		const result = runCli(cwd, ["--out", "generated.ts"]);

		assert.equal(result.status, 0, result.stderr);
		assert.match(result.stdout, /generated generated\.ts/);
	} finally {
		rmSync(cwd, { recursive: true, force: true });
	}
});
