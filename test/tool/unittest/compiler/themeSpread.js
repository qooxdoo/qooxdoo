// Regression fixture for spread elements in theme `aliases` and `meta` - loaded by qx.test.tool.compiler.ClassFile

qx.Theme.define("themeSpread",
  {
    aliases:
    {
      ...some.Class.aliases,
      icon: "my/icon"
    },

    meta:
    {
      ...some.Class.meta,
      color: some.Class
    }
  });
