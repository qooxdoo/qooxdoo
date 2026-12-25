@qx.decorator.Class({ name: "decoratedClassBase" })
class DecoratedClassBase extends qx.core.Object {
  toString() {
    return this.base(arguments);
  }
}
