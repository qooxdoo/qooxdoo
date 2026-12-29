/**
 * Minimal server application, compiled by the custom compiler (myproject.CustomCompiler).
 */
qx.Class.define("myproject.Application", {
  extend: qx.application.Basic,

  members: {
    async main() {
      this.info("myproject ready");
    }
  }
});
