/** `npm test`: run the node:test suite through tsx on any OS.
 *
 * The old script was `NODE_ENV=test tsx --test tests/*.test.ts tests/*.test.tsx`.
 * cmd.exe (what npm uses on Windows) understands neither the environment
 * prefix nor the globs, and the expanded file list is longer than its
 * 8191-character command line. So the environment is set here, the file list
 * is read here, and the runner is started without a shell.
 *
 *   npm test                         every tests/*.test.ts and tests/*.test.tsx
 *   npm test -- tests/a.test.ts      only the named files
 *   npm test -- --test-name-pattern=foo
 *                                    options go to the runner; with no file
 *                                    named, the whole suite still runs
 *
 * Every test file starts with tests/helpers/dom-assert-report.ts loaded, so a
 * failed check on a DOM node shows a piece of its HTML, not its whole page.
 */
import { spawnSync } from "node:child_process";
import { readdirSync } from "node:fs";
import * as path from "node:path";
import { pathToFileURL } from "node:url";

const root = path.resolve(import.meta.dirname, "..");
const args = process.argv.slice(2);
const namesFiles = args.some(arg => !arg.startsWith("-"));
const files = namesFiles ? [] : readdirSync(path.join(root, "tests"))
	.filter(name => /\.test\.tsx?$/.test(name))
	.sort()
	.map(name => path.posix.join("tests", name));

const tsx = path.join(root, "node_modules", "tsx", "dist", "cli.mjs");
// Joined with "=": tsx looks for its own flags (--test, --no-cache) only up to
// the first argument that is not a flag, which a separate URL would be.
const preload = `--import=${pathToFileURL(path.join(root, "tests", "helpers", "dom-assert-report.ts")).href}`;
const result = spawnSync(process.execPath, [tsx, "--test", preload, ...args, ...files], {
	cwd: root,
	stdio: "inherit",
	env: { ...process.env, NODE_ENV: "test" },
});
if (result.error) throw result.error;
process.exit(result.status ?? 1);
