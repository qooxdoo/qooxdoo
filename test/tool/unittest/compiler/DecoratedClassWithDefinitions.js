@qx.decorator.Class()
class DecoratedClassWithDefinitions extends qx.core.Object {
  static create() {
    qx.Mixin.define("my.MInner", {
      members: {
        hello() {
          return super.hello();
        }
      }
    });
    return qx.Class.define("my.Inner", {
      extend: qx.core.Object,
      construct() {
        super();
      },
      members: {
        hello() {
          return super.hello();
        }
      }
    });
  }

  own() {
    return super.own();
  }
}
