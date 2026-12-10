// Regression fixture for spread elements in class `properties` and `events` - loaded by qx.test.tool.compiler.ClassFile

qx.Class.define("propertiesEventsSpread",
  {
    extend: qx.core.Object,

    events:
    {
      ...some.Class.EVENTS,
      changeFoo: "qx.event.type.Data"
    },

    properties:
    {
      ...some.Class.PROPERTIES,
      foo: { check: "String", nullable: true, event: "changeFoo" }
    }
  });
