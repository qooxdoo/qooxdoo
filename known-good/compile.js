/**
 * Compiler API of the known-good compiler. It skips the collection of meta data, which that
 * compiler does for every class of the framework after it has written the application. The
 * bootstrap does not use this data, and the known-good compiler reports a syntax error for
 * classes with decorators, such as `qx.test.Decorator`.
 */
class CompilerApi extends qx.tool.cli.api.CompilerApi {
  /**
   * @Override
   */
  async load() {
    qx.tool.compiler.MetaDatabase.prototype.addFile = async () => {};
    return super.load();
  }
}

module.exports = {
  CompilerApi
};
