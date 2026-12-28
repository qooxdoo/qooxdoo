@qx.define.Class()
class DecoratedClassInner extends qx.core.Object {
  static create() {
    @qx.define.Class()
    class DecoratedClassInner extends qx.core.Object {}
    return DecoratedClassInner;
  }
}
