/**
 * Minimal custom compiler for the test-qx-compile integration test. It is compiled by the outer
 * qx compiler, which then spawns it to compile myproject.Application.
 */
qx.Class.define("myproject.CustomCompiler", {
  extend: qx.tool.compiler.Compiler
});
