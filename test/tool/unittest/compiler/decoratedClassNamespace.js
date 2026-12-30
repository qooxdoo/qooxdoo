/** The full name is the namespace and the name of the ES6 class */
@qx.define.Class({ namespace: "deco.names" })
class DecoratedClassNamespace extends qx.core.Object {
  static createInner(namespace) {
    @qx.define.Class({ namespace })
    class Inner extends qx.core.Object {}
    return Inner;
  }
}
