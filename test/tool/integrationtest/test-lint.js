const test = require("tape");
const colorize = require("tap-colorize");
const fs = require("fs");
const os = require("os");
const path = require("path");
const testUtils = require("../../../bin/tools/utils");
const qxCmdPath = testUtils.getCompiler();

// outside the repository, so the compiler is installed outside the project,
// as it is when installed globally or in a parent folder
const workDir = fs.mkdtempSync(path.join(os.tmpdir(), "qx-lint-"));
const appDir = path.join(workDir, "lintapp");

test.createStream().pipe(colorize()).pipe(process.stdout);

test("lint a project outside the compiler's folder", async assert => {
  try {
    let result = await testUtils.runCommand(workDir, "node", qxCmdPath, "create", "lintapp", "-I");
    assert.equal(result.exitCode, 0, "qx create made the app");
    fs.writeFileSync(
      path.join(appDir, "source", "class", "lintapp", "Undefined.js"),
      'qx.Class.define("lintapp.Undefined", {\n  statics: {\n    read() {\n      return notDefined;\n    }\n  }\n});\n'
    );

    result = await testUtils.runCommand(appDir, "node", qxCmdPath, "lint");
    assert.match(result.output + result.error, /'notDefined' is not defined/, "the default formatter reports the error");

    result = await testUtils.runCommand(appDir, "node", qxCmdPath, "lint", "--format=checkstyle", "--output-file=lint.xml");
    assert.equal(result.exitCode, 0, "qx lint wrote the report");
    const report = fs.readFileSync(path.join(appDir, "lint.xml"), "utf8");
    assert.match(report, /<checkstyle/, "the checkstyle formatter wrote the report");
    assert.match(report, /no-undef/, "the report holds the error");
    assert.end();
  } catch (ex) {
    assert.end(ex);
  } finally {
    await testUtils.deleteRecursive(workDir);
  }
});
