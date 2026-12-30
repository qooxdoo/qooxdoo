qx.Class.define("plainClassWithDefinition", {
  extend: qx.core.Object,
  statics: {
    create() {
      class Plain extends Array {
        make() {
          return qx.Class.define("my.Inner", {
            extend: qx.core.Object,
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
      return new Plain();
    }
  }
});
