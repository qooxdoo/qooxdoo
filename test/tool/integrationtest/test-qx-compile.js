/**
 * Integration tests for `qx compile` and `qx deploy` with a custom compiler.
 *
 * The outer qx compiler compiles the custom compiler and then spawns it to compile the
 * applications. Each of the two processes has its own targets, so `--clean` has to erase the
 * output of both. The applications must not be written to the directory of the custom compiler,
 * because it would erase itself while it is running.
 */

const { test, beforeEach, afterEach } = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const testUtils = require("../../../bin/tools/utils");

const qxCmdPath = testUtils.getCompiler();
const projectDir = path.join(__dirname, "test-qx-compile", "myproject");
const overlapConfigFile = path.join(projectDir, "compile-overlap.json");

async function cleanup() {
  await testUtils.deleteRecursive(path.join(projectDir, "compiled"));
  await testUtils.deleteRecursive(path.join(projectDir, "deploy"));
  await testUtils.safeDelete(overlapConfigFile);
}

async function runQx(...args) {
  let result = await testUtils.runCommand(projectDir, qxCmdPath, ...args);
  assert.ok(result.exitCode === 0, `qx ${args.join(" ")} failed:\n${testUtils.reportError(result)}`);
}

/**
 * Puts a file into the directory which only --clean deletes. This needs a previous compile, because
 * the compiler always erases an output directory which has no database yet.
 */
async function addStaleFile(dir) {
  await fs.promises.writeFile(path.join(projectDir, dir, "stale.txt"), "stale");
}

function exists(...segs) {
  return fs.existsSync(path.join(projectDir, ...segs));
}

beforeEach(cleanup);
afterEach(cleanup);

test("compile --clean erases the output of the custom compiler and of the applications", async () => {
  await runQx("compile");
  await addStaleFile("compiled/compiler");
  await addStaleFile("compiled/server");

  await runQx("compile", "--clean");

  assert.ok(!exists("compiled/compiler/stale.txt"), "output directory of the custom compiler must be erased");
  assert.ok(!exists("compiled/server/stale.txt"), "output directory of the application must be erased");
  assert.ok(exists("compiled/server/myapp/index.js"), "application must be compiled");
});

test("deploy --clean erases the output and the deploy directory of the applications", async () => {
  await runQx("deploy");
  await addStaleFile("compiled/server.build");
  await addStaleFile("deploy/server");

  await runQx("deploy", "--clean");

  assert.ok(!exists("compiled/server.build/stale.txt"), "output directory of the application must be erased");
  assert.ok(!exists("deploy/server/stale.txt"), "deploy directory must be erased");
  assert.ok(exists("deploy/server/myapp/index.js"), "application must be deployed");
});

for (const outputPath of ["compiled/compiler", "compiled"]) {
  test(`compile rejects the output path "${outputPath}", which contains the custom compiler`, async () => {
    let config = JSON.parse(await fs.promises.readFile(path.join(projectDir, "compile.json"), "utf8"));
    config.targets.find(target => target.outputPath === "compiled/server").outputPath = outputPath;
    await fs.promises.writeFile(overlapConfigFile, JSON.stringify(config));
    await fs.promises.mkdir(path.join(projectDir, "compiled/compiler"), { recursive: true });
    await addStaleFile("compiled/compiler");

    let result = await testUtils.runCommand(projectDir, qxCmdPath, "compile", "--config-file=compile-overlap.json", "--clean");

    assert.ok(result.exitCode !== 0, "compile must fail");
    assert.match(result.output + result.error, /must not contain the output path of the custom compiler/);
    assert.ok(exists("compiled/compiler/stale.txt"), "nothing must be erased");
  });
}

test("compile without --clean keeps the output of the custom compiler and of the applications", async () => {
  await runQx("compile");
  await addStaleFile("compiled/compiler");
  await addStaleFile("compiled/server");

  await runQx("compile");

  assert.ok(exists("compiled/compiler/stale.txt"), "output directory of the custom compiler must be kept");
  assert.ok(exists("compiled/server/stale.txt"), "output directory of the application must be kept");
});
