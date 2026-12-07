// Regression fixture for holes in array-destructuring parameters - loaded by qx.test.tool.compiler.ClassFile

qx.Class.define("arrayDestructuringHole",
  {
    members:
    {
      test_1: function (refs) {
        return refs.filter(([, color]) => color);
      },
      test_2: function ([first, , third]) {
        console.log(first, third);
      }
    }
  });
