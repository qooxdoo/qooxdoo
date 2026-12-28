const { test } = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const fsp = require("fs").promises;
const path = require("path");
const testUtils = require("../../../bin/tools/utils");
const qxCmdPath = testUtils.getCompiler("source");
const testDir = path.join(__dirname, "test-lint");
const myAppDir = path.join(testDir, "myapp");

//colorize output

function reportError(result) {
  if (result.error) {
    return new Error(`The command exited with an error: ${result.error}. Output was: ${result.output}`);
  }
  return "";
}

async function assertPathExists(path){
  let stat = await fsp.stat(path);
  if (stat.isFile() || stat.isDirectory()) {
    return true;
  }
  throw new Error(`Path does not exist: ${path}`);
}

async function createTestApp() {
  await testUtils.deleteRecursive(myAppDir);
  
  // Create test directory if it doesn't exist
  if (!fs.existsSync(testDir)) {
    await fsp.mkdir(testDir, { recursive: true });
  }
  
  let result = await testUtils.runCommand(testDir, qxCmdPath, "create", "myapp", "-I", "--type=server", "-v");
  if (result.exitCode !== 0) {
    throw new Error(`Failed to create test app: ${result.error || result.output}`);
  }
  return result;
}

async function createCompileJsonWithConfig(eslintConfig) {
  const compileJsonPath = path.join(myAppDir, "compile.json");
  const compileJson = JSON.parse(await fsp.readFile(compileJsonPath, "utf8"));
  compileJson.eslintConfig = eslintConfig;
  await fsp.writeFile(compileJsonPath, JSON.stringify(compileJson, null, 2));
}

async function createTestFileWithError() {
  const testFilePath = path.join(myAppDir, "source", "class", "myapp", "TestFile.js");
  const testFileContent = `/* Test file with intentional ESLint errors */
qx.Class.define("myapp.TestFile", {
  extend: qx.core.Object,
  members: {
    testMethod() {
      // Intentional ESLint error: curly rule violation
      if (true) console.log("test");
      
      // Another error: no-unused-vars
      var unusedVar = "unused";
      
      return "test";
    }
  }
});`;
  await fsp.writeFile(testFilePath, testFileContent);
  return testFilePath;
}

test("setup test app", async () => {
  try {
    await createTestApp();
    assert.ok(await assertPathExists(path.join(myAppDir, "compile.json")));
  } catch (ex) {
    throw ex;
  }
});

test("lint with legacy config format", async () => {
  try {
    // Create legacy format eslint config
    const legacyConfig = {
      "extends": [
        "@qooxdoo/qx/browser",
        "@qooxdoo/qx"
      ],
      "ignorePatterns": ["compiled/**", "node_modules/**"],
      "rules": {
        "curly": "error",
        "no-unused-vars": "error",
        "no-constant-condition": "off",
        "no-console": "off"
      }
    };
    
    await createCompileJsonWithConfig(legacyConfig);
    await createTestFileWithError();
    
    // Run lint command
    let result = await testUtils.runCommand(myAppDir, qxCmdPath, "lint", "--quiet", "source/class/myapp/TestFile.js");
    
    // Should fail because of ESLint errors
    assert.ok(result.exitCode !== 0, "Lint should fail with errors");
    assert.ok(result.output.includes("curly") || result.error.includes("curly"), "Should report curly rule violation");
    
  } catch (ex) {
    throw ex;
  }
});

test("lint with flat config format", async () => {
  try {
    // Create flat format eslint config - properly structured for flat config
    const flatConfig = [
      {
        "ignores": ["compiled/**", "node_modules/**"]
      },
      {
        "requires": ["@qooxdoo/eslint-config-qx/browser"],
        "languageOptions": {
          "ecmaVersion": 2020
        },
        "rules": {
          "curly": "error",
          "no-unused-vars": "error",
          "no-constant-condition": "off",
          "no-console": "off"
        }
      }
    ];
    
    await createCompileJsonWithConfig(flatConfig);
    
    // Run lint command on the same test file
    let result = await testUtils.runCommand(myAppDir, qxCmdPath, "lint", "--quiet", "source/class/myapp/TestFile.js");
    
    // Should fail because of ESLint errors
    assert.ok(result.exitCode !== 0, "Lint should fail with errors");
    assert.ok(result.output.includes("curly") || result.error.includes("curly"), "Should report curly rule violation");
    
  } catch (ex) {
    throw ex;
  }
});

test("lint with --fix option (legacy config)", async () => {
  try {
    // Create legacy config with fixable rules
    const legacyConfig = {
      "extends": ["@qooxdoo/qx/browser"],
      "ignorePatterns": ["compiled/**", "node_modules/**"],
      "rules": {
        "semi": "error",
        "quotes": ["error", "double"]
      }
    };
    
    await createCompileJsonWithConfig(legacyConfig);
    
    // Create file with fixable errors
    const testFilePath = path.join(myAppDir, "source", "class", "myapp", "FixableTest.js");
    const testFileContent = `qx.Class.define('myapp.FixableTest', {
  extend: qx.core.Object,
  members: {
    testMethod() {
      var test = 'single quotes'
      return test
    }
  }
})`;
    await fsp.writeFile(testFilePath, testFileContent);
    
    // Run lint with --fix
    let result = await testUtils.runCommand(myAppDir, qxCmdPath, "lint", "--fix", "--quiet", "source/class/myapp/FixableTest.js");
    
    // Should succeed after fixing
    assert.ok(result.exitCode === 0, "Lint with --fix should succeed");
    
    // Check that file was modified
    const fixedContent = await fsp.readFile(testFilePath, "utf8");
    assert.ok(fixedContent.includes('"myapp.FixableTest"'), "Should fix single quotes to double quotes");
    assert.ok(fixedContent.includes('var test = "single quotes";'), "Should add semicolons and fix quotes");
    
  } catch (ex) {
    throw ex;
  }
});

test("lint with --fix option (flat config)", async () => {
  try {
    // Create flat config with fixable rules
    const flatConfig = [
      {
        "ignores": ["compiled/**", "node_modules/**"]
      },
      {
        "requires": ["@qooxdoo/eslint-config-qx/browser"],
        "languageOptions": {
          "ecmaVersion": 2020
        },
        "rules": {
          "semi": "error",
          "quotes": ["error", "double"]
        }
      }
    ];
    
    await createCompileJsonWithConfig(flatConfig);
    
    // Create file with fixable errors
    const testFilePath = path.join(myAppDir, "source", "class", "myapp", "FixableTestFlat.js");
    const testFileContent = `qx.Class.define('myapp.FixableTestFlat', {
  extend: qx.core.Object,
  members: {
    testMethod() {
      var test = 'single quotes'
      return test
    }
  }
})`;
    await fsp.writeFile(testFilePath, testFileContent);
    
    // Run lint with --fix
    let result = await testUtils.runCommand(myAppDir, qxCmdPath, "lint", "--fix", "--quiet", "source/class/myapp/FixableTestFlat.js");
    
    // Should succeed after fixing
    assert.ok(result.exitCode === 0, "Lint with --fix should succeed");
    
    // Check that file was modified
    const fixedContent = await fsp.readFile(testFilePath, "utf8");
    assert.ok(fixedContent.includes('"myapp.FixableTestFlat"'), "Should fix single quotes to double quotes");
    assert.ok(fixedContent.includes('var test = "single quotes";'), "Should add semicolons and fix quotes");
    
  } catch (ex) {
    throw ex;
  }
});

test("lint with --print-config option", async () => {
  try {
    const legacyConfig = {
      "extends": ["@qooxdoo/qx/browser"],
      "rules": {
        "curly": "error"
      }
    };
    
    await createCompileJsonWithConfig(legacyConfig);
    
    // Run lint with --print-config
    let result = await testUtils.runCommand(myAppDir, qxCmdPath, "lint", "--print-config", "source/class/myapp/Application.js");
    
    assert.ok(result.exitCode === 0, "Print config should succeed");
    assert.ok(result.output.includes("curly"), "Should include curly rule in config output");
    assert.ok(result.output.includes("parser"), "Should include parser configuration");
    
  } catch (ex) {
    throw ex;
  }
});

test("lint with custom ignores in legacy config", async () => {
  try {
    const legacyConfig = {
      "extends": ["@qooxdoo/qx/browser"],
      "ignorePatterns": ["compiled/**", "node_modules/**", "source/class/myapp/Ignored.js"],
      "rules": {
        "curly": "error"
      }
    };
    
    await createCompileJsonWithConfig(legacyConfig);
    
    // Create file that should be ignored
    const ignoredFilePath = path.join(myAppDir, "source", "class", "myapp", "Ignored.js");
    const ignoredFileContent = `qx.Class.define("myapp.Ignored", {
  extend: qx.core.Object,
  members: {
    testMethod() {
      if (true) console.log("ignored error");
    }
  }
});`;
    await fsp.writeFile(ignoredFilePath, ignoredFileContent);
    
    // Run lint - should succeed because file is ignored
    let result = await testUtils.runCommand(myAppDir, qxCmdPath, "lint", "--quiet", "source/class/myapp/Ignored.js");
    
    assert.ok(result.exitCode === 0, "Lint should succeed for ignored files");
    
  } catch (ex) {
    throw ex;
  }
});

test("lint with custom ignores in flat config", async () => {
  try {
    const flatConfig = [
      {
        "ignores": ["compiled/**", "node_modules/**", "source/class/myapp/IgnoredFlat.js"]
      },
      {
        "requires": ["@qooxdoo/eslint-config-qx/browser"],
        "rules": {
          "curly": "error"
        }
      }
    ];
    
    await createCompileJsonWithConfig(flatConfig);
    
    // Create file that should be ignored
    const ignoredFilePath = path.join(myAppDir, "source", "class", "myapp", "IgnoredFlat.js");
    const ignoredFileContent = `qx.Class.define("myapp.IgnoredFlat", {
  extend: qx.core.Object,
  members: {
    testMethod() {
      if (true) console.log("ignored error");
    }
  }
});`;
    await fsp.writeFile(ignoredFilePath, ignoredFileContent);
    
    // Run lint - should succeed because file is ignored
    let result = await testUtils.runCommand(myAppDir, qxCmdPath, "lint", "--quiet", "source/class/myapp/IgnoredFlat.js");
    
    assert.ok(result.exitCode === 0, "Lint should succeed for ignored files");
    
  } catch (ex) {
    throw ex;
  }
});

test("lint entire project with both config formats", async () => {
  try {
    // Test with legacy config
    const legacyConfig = {
      "extends": ["@qooxdoo/qx/browser"],
      "ignorePatterns": ["compiled/**", "node_modules/**"],
      "rules": {
        "curly": "off",
        "no-unused-vars": "off",
        "linebreak-style": "off",
        "brace-style": "off",
        "keyword-spacing": "off",
        "no-constant-condition": "off",
        "no-console": "off",
        "eol-last": "off"
      }
    };
    
    await createCompileJsonWithConfig(legacyConfig);
    
    // Run lint on entire project
    let result = await testUtils.runCommand(myAppDir, qxCmdPath, "lint", "--quiet");
    assert.ok(result.exitCode === 0, "Project lint with legacy config should succeed with rules turned off");
    
    // Test with flat config
    const flatConfig = [
      {
        "ignores": ["compiled/**", "node_modules/**"]
      },
      {
        "requires": ["@qooxdoo/eslint-config-qx/browser"],
        "rules": {
          "curly": "off",
          "no-unused-vars": "off",
          "linebreak-style": "off",
          "brace-style": "off",
          "keyword-spacing": "off",
          "no-constant-condition": "off",
          "no-console": "off",
          "eol-last": "off"
        }
      }
    ];
    
    await createCompileJsonWithConfig(flatConfig);
    
    // Run lint on entire project
    result = await testUtils.runCommand(myAppDir, qxCmdPath, "lint", "--quiet");
    assert.ok(result.exitCode === 0, "Project lint with flat config should succeed with rules turned off");
    
  } catch (ex) {
    throw ex;
  }
});

test("lint ES6 class with decorators", async () => {
  await createCompileJsonWithConfig([
    {
      requires: ["@qooxdoo/qx/browser"],
      rules: { "no-unused-vars": "error" }
    }
  ]);
  const content = unused => `@qx.decorator.Class({ name: "myapp.Decorated" })
class Decorated extends qx.core.Object {
  #count = 0;

  @qx.decorator.Property({ check: "String", init: "" })
  accessor heading;

  increase() {
    ${unused}
    return ++this.#count;
  }
}
`;
  const file = path.join(myAppDir, "source", "class", "myapp", "Decorated.js");
  await fsp.writeFile(file, content(""));
  let result = await testUtils.runCommand(myAppDir, qxCmdPath, "lint", "source/class/myapp/Decorated.js");
  assert.ok(result.exitCode === 0, testUtils.reportError(result));

  await fsp.writeFile(file, content("const unused = 1;"));
  result = await testUtils.runCommand(myAppDir, qxCmdPath, "lint", "source/class/myapp/Decorated.js");
  assert.ok(result.exitCode !== 0, "Other unused variables should still be reported");
  assert.ok((result.output + result.error).includes("'unused' is assigned a value but never used"));
});

test("lint with several items with rules in flat config", async () => {
  const file = path.join(myAppDir, "source", "class", "myapp", "Several.js");
  await fsp.writeFile(file, `@qx.decorator.Class()
class Several extends qx.core.Object {
  make(factory) {
    return factory.Widget();
  }
}
`);
  const lint = async eslintConfig => {
    await createCompileJsonWithConfig(eslintConfig);
    const result = await testUtils.runCommand(myAppDir, qxCmdPath, "lint", "source/class/myapp/Several.js");
    return { exitCode: result.exitCode, output: result.output + result.error };
  };

  // The second item must not switch `new-cap` or `class-methods-use-this` on again
  let result = await lint([
    { requires: ["@qooxdoo/qx/browser"], rules: { "new-cap": "off" } },
    { rules: { "no-empty": "error" } }
  ]);
  assert.ok(result.exitCode === 0, result.output);

  // The shared configuration does not have to be in the first item
  result = await lint([
    { rules: { "no-empty": "error" } },
    { requires: ["@qooxdoo/qx/browser"], rules: { "new-cap": "off" } }
  ]);
  assert.ok(result.exitCode === 0, result.output);

  // The project's own rules take precedence, also those of the first item
  result = await lint([
    { requires: ["@qooxdoo/qx/browser"], rules: { "new-cap": "off", "class-methods-use-this": "error" } },
    { rules: { "no-empty": "error" } }
  ]);
  assert.ok(result.exitCode !== 0, "class-methods-use-this should be reported");
  assert.ok(result.output.includes("class-methods-use-this"), result.output);
});

test("lint does not switch new-cap on, but allows decorators", async () => {
  const file = path.join(myAppDir, "source", "class", "myapp", "NewCap.js");
  await fsp.writeFile(file, `@qx.decorator.Class()
class NewCap extends qx.core.Object {
  make(factory) {
    return factory.Widget();
  }
}
`);
  const lint = async rules => {
    await createCompileJsonWithConfig([{ rules }]);
    const result = await testUtils.runCommand(myAppDir, qxCmdPath, "lint", "source/class/myapp/NewCap.js");
    return { exitCode: result.exitCode, output: result.output + result.error };
  };

  let result = await lint({ curly: "error" });
  assert.ok(result.exitCode === 0, result.output);

  // The only error is the one in the method, with and without options
  for (const rule of ["error", ["error", { newIsCap: true }], ["error", { capIsNewExceptionPattern: "^other\\." }]]) {
    result = await lint({ "new-cap": rule });
    assert.ok(result.exitCode !== 0, "new-cap should be reported");
    assert.ok(result.output.includes("1 error"), result.output);
    assert.ok(result.output.includes("NewCap.js:4"), result.output);
  }

  // The project's own exceptions still apply
  result = await lint({ "new-cap": ["error", { capIsNewExceptionPattern: "^factory\\." }] });
  assert.ok(result.exitCode === 0, result.output);
});

test("cleanup", async () => {
  try {
    await testUtils.deleteRecursive(testDir);
  } catch (ex) {
    throw ex;
  }
});