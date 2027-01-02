/* ************************************************************************

   qooxdoo - the new era of web development

   http://qooxdoo.org

   License:
     MIT: https://opensource.org/licenses/MIT
     See the LICENSE file in the project's top-level directory for details.

   Authors:
   * Henner Kollmann

************************************************************************ */

/**
 * Tests `qx.tool.compiler.ClassFile`'s scope / symbol analysis: various JavaScript
 * constructs (ES6 shorthand methods in `delegate` objects, labelled loops, array and
 * object-rest destructuring, external super classes, calls to undeclared functions)
 * must NOT be reported as "unresolved" symbols.
 *
 * The fixtures live in `test/tool/unittest/compiler/` and are compiled directly (not
 * through the full compiler / worker pool). `ClassFile` only needs two synchronous
 * methods from the meta database - `getSymbolType()` and `getPackageClasses()` - so a
 * lightweight stand-in is used instead of a real `ShadowMetaDatabaseApi`.
 *
 * @ignore(require)
 */
qx.Class.define("qx.test.tool.compiler.ClassFile", {
  extend: qx.dev.unit.TestCase,

  members: {
    /**
     * Builds a minimal `ClassFileConfig` sufficient for scope analysis.
     * @param {String} [manglePrivates] "off" (the default), "readable" or "unreadable"
     * @returns {qx.tool.compiler.ClassFileConfig}
     */
    __createConfig(manglePrivates = "off") {
      const CF = qx.tool.compiler.ClassFile;
      let config = new qx.tool.compiler.ClassFileConfig();
      config.setBabelConfig({});
      config.setEnvironment({});
      config.setApplicationTypes(["node"]);
      config.setManglePrivates(manglePrivates);
      config.setSymbols([...CF.QX_GLOBALS, ...CF.COMMON_GLOBALS, ...CF.BROWSER_GLOBALS]);
      return config;
    },

    /**
     * A stand-in for the shadow meta database.  `ClassFile` only calls `getSymbolType()`
     * and `getPackageClasses()` (both synchronous).  The classes referenced by the
     * fixtures are seeded so that only genuinely unknown symbols remain unresolved.
     * @returns {Object}
     */
    __createMetaDb() {
      const knownClasses = ["qx.Class", "qx.core.Object", "qx.data.Array", "qx.application.Standalone", "qx.ui.container.Composite", "my.application.control.EditableList", "some.Class"];
      const known = {};
      const packages = {};
      for (let cls of knownClasses) {
        known[cls] = true;
        let segs = cls.split(".");
        for (let i = 1; i < segs.length; i++) {
          packages[segs.slice(0, i).join(".")] = true;
        }
      }
      return {
        getSymbolType(name) {
          if (known[name]) {
            return { symbolType: "class", className: name, name };
          }
          if (packages[name]) {
            return { symbolType: "package", className: null, name };
          }
          let segs = name.split(".");
          while (segs.length > 1) {
            segs.pop();
            let container = segs.join(".");
            if (known[container]) {
              return { symbolType: "member", className: container, name };
            }
          }
          return null;
        },
        getPackageClasses(packageName) {
          return Object.keys(known).filter(cls => cls.startsWith(packageName + "."));
        }
      };
    },

    /**
     * Compiles a fixture class.
     * @param {String} className the fixture class name (also its filename stem)
     * @returns {{classFile: qx.tool.compiler.ClassFile, dbClassInfo: Object, markerIds: String[]}}
     */
    __compileFixture(className) {
      const fs = require("fs");
      const path = require("path");
      let filename = path.join("unittest", "compiler", className + ".js");
      return this.__compileSource(className, fs.readFileSync(filename, "utf8"), filename);
    },

    /**
     * Compiles the source code of a class.
     * @param {String} className name of the class which is defined in `src`
     * @param {String} src the source code
     * @param {String} filename the filename to report
     * @param {String} [manglePrivates] "off" (the default), "readable" or "unreadable"
     * @returns {{classFile: qx.tool.compiler.ClassFile, code: String, dbClassInfo: Object, markerIds: String[]}}
     */
    __compileSource(className, src, filename, manglePrivates) {
      let classFile = new qx.tool.compiler.ClassFile(this.__createMetaDb(), this.__createConfig(manglePrivates), className, "__P_1_");
      let result = classFile.compile(src, filename);
      let dbClassInfo = (result && result.dbClassInfo) || {};
      let markerIds = (dbClassInfo.markers || []).map(marker => marker.msgId);
      return { classFile, code: result && result.code, dbClassInfo, markerIds };
    },

    /**
     * Compiles a fixture class and returns the names of its unresolved symbols.
     * @param {String} className the fixture class name (also its filename stem)
     * @returns {String[]}
     */
    __unresolvedSymbolsFor(className) {
      let unresolved = this.__compileFixture(className).dbClassInfo.unresolved || [];
      return unresolved.map(item => item.name);
    },

    /**
     * Compiles a method for each destructuring pattern and asserts that the pattern declares
     * all of its bindings (`a`, `b` and `c`).  The patterns are source code strings, because this
     * class is itself compiled by the compiler under test.
     * @param {Function} getBody called with the pattern and an expression which uses all of
     *  its bindings, returns the body of a method which has the parameter `src`
     */
    __assertPatternsResolve(getBody) {
      const PATTERNS = [
        // not nested
        "[a, b]",
        "[, a]",
        "[a, , b]",
        "[a = 1, ...b]",
        "{ a, x: b }",
        "{ a = 1, ...b }",
        // array in array
        "[[a], b]",
        "[[, a], [b, [c]]]",
        "[[a] = [], b]",
        "[a, ...[b, c]]",
        // object in array
        "[{ a }, b]",
        "[{ a = 1, x: b }]",
        "[{ a, ...b }]",
        "[{ a } = {}]",
        // array and object in object
        "{ x: { a, y: { b } } }",
        "{ x: [a, [b]] }",
        "{ x: [a] = [], y: { b } = {} }"
      ];

      let bodies = PATTERNS.map(pattern => {
        let bindings = ["a", "b", "c"].filter(name => new RegExp("\\b" + name + "\\b").test(pattern));
        return getBody(pattern, "[" + bindings.map(name => name + ".foo").join(", ") + "]");
      });
      this.__assertBodiesResolve(bodies);
    },

    /**
     * Compiles a method for each body and asserts that there are no unresolved symbols and no markers.
     * @param {String[]} bodies source code of the method bodies, the method has the parameter `src`
     * @param {String} [manglePrivates] "off" (the default), "readable" or "unreadable"
     */
    __assertBodiesResolve(bodies, manglePrivates) {
      let failures = [];
      for (let body of bodies) {
        try {
          let { unresolved, markerIds } = this.__compileBody(body, manglePrivates);
          if (unresolved.length || markerIds.length) {
            failures.push(body + " => unresolved: " + JSON.stringify(unresolved) + ", markers: " + JSON.stringify(markerIds));
          }
        } catch (ex) {
          failures.push(body + " => " + ex.message);
        }
      }
      this.assertEquals(0, failures.length, "not handled:\n" + failures.join("\n"));
    },

    /**
     * Compiles a class with a single method.
     * @param {String} body source code of the method body, the method has the parameter `src`
     * @param {String} [manglePrivates] "off" (the default), "readable" or "unreadable"
     * @returns {{code: String, dbClassInfo: Object, unresolved: String[], markerIds: String[]}} `unresolved` has
     *  the names of the unresolved symbols
     */
    __compileBody(body, manglePrivates) {
      let src = 'qx.Class.define("singleMethod", { members: { __priv() {}, main(src) { ' + body + " } } });";
      let { code, dbClassInfo, markerIds } = this.__compileSource("singleMethod", src, "singleMethod.js", manglePrivates);
      return { code, dbClassInfo, unresolved: (dbClassInfo.unresolved || []).map(item => item.name), markerIds };
    },

    /**
     * Compiles a mixin with a method `foo(a)`, includes it in a class whose super class also has a method
     * `foo`, and asserts that calling `foo("x")` calls the super class with the right object and arguments.
     * The generated code uses the real class system.
     * @param {String} body source code of the method body of the mixin; has to return the result of `this.base()`
     * @param {String} manglePrivates "off", "readable" or "unreadable"
     */
    __assertMixinCallsBase(body, manglePrivates) {
      let src = 'qx.Mixin.define("thisalias.MFoo", { members: { foo(a) { ' + body + " } } });";
      let { code } = this.__compileSource("thisalias.MFoo", src, "MFoo.js", manglePrivates);
      new Function("qx", code)(qx);
      let Base = qx.Class.define(null, {
        extend: qx.core.Object,
        members: {
          foo(...args) {
            return { self: this, args };
          }
        }
      });
      let Foo = qx.Class.define(null, { extend: Base, include: qx.Mixin.getByName("thisalias.MFoo") });
      let obj = new Foo();
      let msg = manglePrivates + ": " + body;
      let result;
      try {
        result = obj.foo("x");
      } catch (ex) {
        this.fail(msg + " => " + ex.message);
      }
      this.assertTrue(result.self === obj, msg + " => wrong `this`");
      this.assertArrayEquals(["x"], result.args, msg);
      obj.dispose();
    },

    /**
     * Finds the calls which were generated for `this.base()`, `super.foo()` etc
     * @param {String} code the generated code
     * @returns {String[]} the calls in the order of the code
     */
    __getBaseCalls(code) {
      const BASE_CALL = /(qx\.Mixin\.baseClassMethod\([^)]*\)|[\w.]+\.superclass\.prototype\.\w+|[\w.]+\.constructor)\.call\([^)]*\)/g;
      return code.match(BASE_CALL) || [];
    },

    /**
     * Returns the message ids which were found for the translation
     * @param {Object} dbClassInfo
     * @returns {String[]}
     */
    __getMsgIds(dbClassInfo) {
      return (dbClassInfo.translations || []).map(entry => entry.msgid);
    },

    /**
     * Runs the generated code of a class from `__compileBody`.
     * @param {String} code the generated code
     * @param {Object} src the argument for the method
     * @returns {Object} the return value of the method
     */
    __runBody(code, src) {
      let members;
      let fakeQx = {
        Bootstrap: { executePendingDefers() {} },
        Class: { define: (className, def) => (members = def.members) }
      };
      new Function("qx", "singleMethod", code)(fakeQx, {});
      return members.main(src);
    },

    /**
     * Asserts that a marker was added
     * @param {String[]} markerIds the marker ids of a compiled fixture
     * @param {String} msgId the marker id, without the `qx.tool.compiler.` prefix
     */
    __assertMarker(markerIds, msgId) {
      this.assertTrue(markerIds.includes("qx.tool.compiler." + msgId), "missing marker " + msgId + ", got: " + JSON.stringify(markerIds));
    },

    /**
     * Asserts that the given fixture compiles without any unresolved symbols.
     * @param {String} className
     */
    __assertNoUnresolved(className) {
      let names = this.__unresolvedSymbolsFor(className);
      this.assertEquals(0, names.length, className + " should have no unresolved symbols, but got: " + JSON.stringify(names));
    },

    // ES6 shorthand methods in a `delegate` object (e.g. `get(property) {}`) must not
    // leave their parameters unresolved - GitHub issue #10591.
    "test delegate shorthand method parameters resolve (#10591)"() {
      this.__assertNoUnresolved("delegateShorthandMethods");
    },

    // Extending an external / unknown super class must not be flagged as unresolved -
    // GitHub issue #633.
    "test external super class resolves (#633)"() {
      this.__assertNoUnresolved("externalSuperClass");
    },

    // A labelled `for` loop with `continue label` must not treat the label as an
    // unresolved symbol - GitHub issue #519.
    "test labelled for loop resolves (#519)"() {
      this.__assertNoUnresolved("labelledForLoop");
    },

    // Labels used with `break`/`continue` across `for` and `while` loops (including a
    // `$`-prefixed label) must not be flagged as unresolved - GitHub issue #10727.
    "test labelled break/continue resolve (#10727)"() {
      this.__assertNoUnresolved("labelledBreakContinue");
    },

    // A call to an undeclared function must not crash the analyser - GitHub issue #524.
    "test call to undeclared function (#524)"() {
      this.__assertNoUnresolved("callToUndeclaredFunction");
    },

    // Array destructuring (`let [a, b] = ...`) must declare its bindings so they are not
    // unresolved - GitHub issue #726.
    "test array destructuring resolves (#726)"() {
      this.__assertNoUnresolved("arrayDestructuring");
    },

    // Object rest destructuring (`{ a, ...rest }`) in parameters and variable
    // declarations must declare its bindings - GitHub issue #10623.
    "test object rest destructuring resolves (#10623)"() {
      this.__assertNoUnresolved("objectRestDestructuring");
    },

    // Holes in array-destructuring parameters (`([, b]) => b`) are `null` elements in
    // the AST and used to crash the scope analysis.
    "test array destructuring parameter with holes"() {
      this.__assertNoUnresolved("arrayDestructuringHole");
    },

    // Nested patterns used to crash the scope analysis with "Cannot read properties of
    // undefined (reading 'replace')", depending on where the pattern was used.
    "test destructuring in a variable declaration"() {
      this.__assertPatternsResolve((pattern, use) => "const " + pattern + " = src; return " + use + ";");
    },

    "test destructuring in a for-of loop"() {
      this.__assertPatternsResolve((pattern, use) => "for (const " + pattern + " of src) { this.log(" + use + "); }");
    },

    "test destructuring in function parameters"() {
      this.__assertPatternsResolve((pattern, use) => "return src.map((" + pattern + ") => " + use + ");");
    },

    "test destructuring in a catch clause"() {
      this.__assertPatternsResolve((pattern, use) => "try { src(); } catch (" + pattern + ") { this.log(" + use + "); }");
    },

    // The name of a method in an ES6 class is not a variable.  Declaring it crashed with "Cannot read
    // properties of undefined (reading 'replace')" for keys which are not a plain identifier.
    "test ES6 class methods with string, number and computed keys"() {
      this.__assertBodiesResolve([
        "class A { 'foo'(p) { return p.x; } } return A;",
        "class A { static 'foo-bar'(p) { return p.x; } } return A;",
        "class A { 1(p) { return p.x; } } return A;",
        "class A { *[Symbol.iterator]() { yield 1; } } return A;",
        "class A { [src.name]([[p]]) { return p.x; } } return A;",
        "return class { get [Symbol.toStringTag]() { return this.x; } set 'y'(p) { this.x = p.x; } };",
        "class A { constructor(p) { this.x = p.x; } foo(p) { return p.x; } } return A;"
      ]);
    },

    "test ES6 class method names are not variables"() {
      this.assertArrayEquals(["foo.x"], this.__compileBody("class A { foo() {} } return foo.x;").unresolved);
      this.assertArrayEquals(["foo.x"], this.__compileBody("class A { [foo.x]() {} } return foo.x;").unresolved);
    },

    // Names which are declared before the compiler has renamed them were reported as unresolved,
    // because the references to them use the mangled name.
    "test private names are declared when privates are mangled"() {
      const BODIES = [
        "return src.map(__a => __a.x);",
        "return src.map(function (__a, ...__b) { return __a.x + __b.x; });",
        "return src.map(([{ __a, x: [__b = 1] }]) => __a.x + __b.x);",
        "return src.map((__a = this.__priv, __b) => __a.x + __b.x);",
        "try { src(); } catch (__e) { this.log(__e.x); }",
        "try { src(); } catch ({ x: [__e] }) { this.log(__e.x); }",
        "function __f(p) { return p.x; } return __f(src) + __f.x;",
        "return __f(src); function __f(p) { return p.x; }",
        "return function __f(p) { return p ? __f(p.x) : 0; };",
        "class __A {} return new __A().x;",
        "class A { foo(__a) { return __a.x; } } return A;",
        "const __a = src, [[__b], { __c }] = src; return __a.x + __b.x + __c.x;"
      ];
      for (let manglePrivates of ["off", "readable", "unreadable"]) {
        this.__assertBodiesResolve(BODIES, manglePrivates);
      }
    },

    // A string which comes before the first use of the name blocks the mangling of that name.  Declaring
    // the name must not change that, otherwise the string is mangled as well and the generated code
    // reads another property.  The arguments are JSON, because the compiler would mangle names in this class.
    "test declaring a private name does not mangle strings"() {
      const CASES = [
        ["return src.map(({ '__typename': __typename, id }) => __typename + id);", '[{"__typename":"a","id":1}]', ["a1"]],
        ["return src.map(function ({ ['__typename']: __typename }) { return __typename; });", '[{"__typename":"a"}]', ["a"]],
        ["return ((a = '__b', __b) => a + __b)(undefined, src);", "0", "__b0"],
        ["try { throw src; } catch ({ '__code': __code }) { return __code; }", '{"__code":7}', 7],
        ["const { '__typename': __typename } = src; return __typename;", '{"__typename":"a"}', "a"]
      ];
      for (let [body, json, expected] of CASES) {
        for (let manglePrivates of ["off", "readable", "unreadable"]) {
          let { code, unresolved, markerIds } = this.__compileBody(body, manglePrivates);
          this.assertJsonEquals(expected, this.__runBody(code, JSON.parse(json)), manglePrivates + ": " + body);
          this.assertArrayEquals([], unresolved);
          this.assertArrayEquals(manglePrivates == "off" ? [] : ["qx.tool.compiler.class.blockedMangle"], markerIds);
        }
      }
    },

    // The compiler follows `var that = this` to find calls to `this.base()`, `this.tr()` etc.  A parameter,
    // function or `catch` variable of the same name must not hide the alias
    "test alias of this is followed when privates are mangled"() {
      const BODIES = [
        "var that = this; return () => that.tr('hello');",
        "return function (__a) { var __a = this; var b = __a; return b.tr('hello'); };",
        "function __a() {} var __a = this; var b = __a; return b.tr('hello');",
        "try { src(); } catch (__a) { var __a = this; var b = __a; return b.tr('hello'); }"
      ];
      for (let body of BODIES) {
        for (let manglePrivates of ["readable", "unreadable"]) {
          let { dbClassInfo } = this.__compileBody(body, manglePrivates);
          let msgids = (dbClassInfo.translations || []).map(entry => entry.msgid);
          this.assertArrayEquals(["hello"], msgids, manglePrivates + ": " + body);
        }
      }
    },

    // A call to a private method without `this.` must still be reported
    "test unknown private names are reported when privates are mangled"() {
      for (let body of ["__priv();", "src.map(__a => __priv(__a));", "try { src(); } catch (__e) { } __e.x();"]) {
        for (let manglePrivates of ["off", "readable", "unreadable"]) {
          let { unresolved, markerIds } = this.__compileBody(body, manglePrivates);
          this.assertEquals(1, unresolved.length, manglePrivates + ": " + body + " => " + JSON.stringify(unresolved));
          this.__assertMarker(markerIds, "symbol.unresolved");
        }
      }
    },

    // Following the aliases of `this` used to loop forever on a cycle, so this test hangs if it fails
    "test cyclic variable assignments do not hang the compiler"() {
      for (let manglePrivates of ["off", "readable", "unreadable"]) {
        for (let body of ["var a = b; var b = a; a.tr('hello');", "var a = a; a.tr('hello');", "var a = b, b = c, c = b; a.tr('hello');"]) {
          let { dbClassInfo, unresolved } = this.__compileBody(body, manglePrivates);
          this.assertArrayEquals([], this.__getMsgIds(dbClassInfo), body);
          this.assertArrayEquals([], unresolved, body);
        }

        // Not a cycle: the inner and the outer `a` are different variables
        let body = "var a = this; return function () { var b = a; return function () { var a = b; a.tr('hello'); }; };";
        let { dbClassInfo } = this.__compileBody(body, manglePrivates);
        this.assertArrayEquals(["hello"], this.__getMsgIds(dbClassInfo), body);
      }
    },

    // The generated call looks up the base method with `this.constructor`, which has to be the `this` of the
    // method and not the `this` of the function which contains the call.  Without Babel options the compiler
    // generates ES5, so arrow functions become ordinary functions.
    "test base call of a mixin in an inner function"() {
      const BODIES = [
        "return this.base(arguments, a);",
        "var that = this, args = arguments; return (function () { return that.base(args, a); })();",
        "var that = this, me = that; return [a].map(function (b) { return me.base(arguments, b); })[0];",
        "return [a].map(b => this.base(arguments, b))[0];",
        "return [a].map(b => super.foo(b))[0];",
        "return [a].map(b => this.base.apply(this, [b]))[0];"
      ];
      for (let body of BODIES) {
        for (let manglePrivates of ["off", "readable", "unreadable"]) {
          this.assertFalse(this.__compileBody(body, manglePrivates).code.includes("=>"), "arrow functions should be compiled to ES5");
          this.__assertMixinCallsBase(body, manglePrivates);
        }
      }
    },

    // A class definition in a method must not change how the calls after it are compiled
    "test base call after a nested class definition"() {
      const define = (type, name, body) =>
        `qx.${type}.define('${name}', { extend: qx.core.Object, members: { foo(a) { ${body} return this.base(arguments, a); } } });`;
      const CLASS_CALL = "thisalias.Outer.superclass.prototype.foo.call(this, a)";
      const MIXIN_CALL = 'qx.Mixin.baseClassMethod(this.constructor, thisalias.Outer, "foo").call(this, a)';
      const INNER_CLASS_CALL = CLASS_CALL.replace("Outer", "Inner");
      const INNER_MIXIN_CALL = MIXIN_CALL.replace("Outer", "Inner");
      const CASES = [
        ["Mixin", define("Class", "thisalias.Inner", ""), [INNER_CLASS_CALL, MIXIN_CALL]],
        ["Mixin", define("Bootstrap", "thisalias.Inner", ""), [INNER_CLASS_CALL, MIXIN_CALL]],
        ["Class", define("Mixin", "thisalias.Inner", ""), [INNER_MIXIN_CALL, CLASS_CALL]],
        // the compiler does not look into a configuration which is not an object literal
        ["Mixin", "qx.Class.define('thisalias.Inner', a);", [MIXIN_CALL]],
        ["Class", "qx.Mixin.define('thisalias.Inner', a);", [CLASS_CALL]]
      ];
      for (let [outerType, body, expected] of CASES) {
        for (let manglePrivates of ["off", "readable", "unreadable"]) {
          let { code } = this.__compileSource("thisalias.Outer", define(outerType, "thisalias.Outer", body), "Outer.js", manglePrivates);
          this.assertArrayEquals(expected, this.__getBaseCalls(code), manglePrivates + ", in a " + outerType + ": " + body);
        }
      }

      const MIXIN_BODIES = [
        "qx.Class.define(null, { extend: qx.core.Object, members: { bar() { this.base(arguments); } } }); return this.base(arguments, a);",
        "var config = { extend: qx.core.Object }; qx.Class.define(null, config); return this.base(arguments, a);"
      ];
      for (let body of MIXIN_BODIES) {
        for (let manglePrivates of ["off", "readable", "unreadable"]) {
          this.__assertMixinCallsBase(body, manglePrivates);
        }
      }
    },

    // `that` is the object of the outer class, wherever it is used in the inner class
    "test alias of this in a nested class belongs to the outer class"() {
      const BODY = "that.base(arguments, 1); that.tr('hello'); this.base(arguments, 2); return that.self(arguments);";
      const OUTER_CALL = "thisalias.Outer.superclass.prototype.foo.call(that, 1)";
      const CASES = [
        ["members: { bar() { " + BODY + " } }", "thisalias.Inner.superclass.prototype.bar.call(this, 2)"],
        ["members: { bar: function () { " + BODY + " } }", "thisalias.Inner.superclass.prototype.bar.call(this, 2)"],
        ["statics: { bar() { " + BODY + " } }", "thisalias.Inner.superclass.prototype.bar.call(this, 2)"],
        ["statics: { bar: function () { " + BODY + " } }", "thisalias.Inner.superclass.prototype.bar.call(this, 2)"],
        ["construct() { " + BODY + " }", "thisalias.Base.constructor.call(this, 2)"],
        ["construct: function () { " + BODY + " }", "thisalias.Base.constructor.call(this, 2)"]
      ];
      for (let [entry, innerCall] of CASES) {
        let src =
          "qx.Class.define('thisalias.Outer', { members: { foo() { var that = this; " +
          `qx.Class.define('thisalias.Inner', { extend: thisalias.Base, ${entry} }); } } });`;
        for (let manglePrivates of ["off", "readable", "unreadable"]) {
          let { code, dbClassInfo } = this.__compileSource("thisalias.Outer", src, "Outer.js", manglePrivates);
          let msg = manglePrivates + ": " + entry;
          this.assertArrayEquals([OUTER_CALL, innerCall], this.__getBaseCalls(code), msg);
          this.assertTrue(code.includes("return thisalias.Outer;"), msg + " => wrong class for that.self()");
          this.assertArrayEquals(["hello"], this.__getMsgIds(dbClassInfo), msg);
        }
      }

      const inner = entry => "var that = this; var Inner = qx.Class.define(null, { extend: qx.core.Object, " + entry + " });";
      const MIXIN_BODIES = [
        inner("members: { bar(b) { return that.base(arguments, b); } }") + " return new Inner().bar(a);",
        inner("members: { bar: function (b) { return that.base(arguments, b); } }") + " return new Inner().bar(a);",
        inner("statics: { bar(b) { return that.base(arguments, b); } }") + " return Inner.bar(a);",
        "var result; " + inner("construct(b) { this.base(arguments); result = that.base(arguments, b); }") + " new Inner(a); return result;"
      ];
      for (let body of MIXIN_BODIES) {
        for (let manglePrivates of ["off", "readable", "unreadable"]) {
          this.__assertMixinCallsBase(body, manglePrivates);
        }
      }
    },

    // Neither a parameter of the inner class nor a variable outside of all classes is known to be the object
    // of a class, so there is no base method which could be called
    "test unknown object in a nested class is not taken for an alias of this"() {
      const BODY = "that.base(arguments, 1); return that.self(arguments);";
      const outer = body => "qx.Class.define('thisalias.Outer', { extend: thisalias.Base, members: { foo() { " + body + " } } });";
      const inner = entry =>
        outer(`var that = this; qx.Class.define('thisalias.Inner', { extend: thisalias.Base, members: { ${entry} } });`);
      const SOURCES = [
        inner("bar(that) { " + BODY + " }"),
        inner("bar: function (that) { " + BODY + " }"),
        inner("bar(x) { var that = x.y; return function () { " + BODY + " }; }"),
        "var that = this; " + outer(BODY),
        "var that = this; " + outer("").replace("foo() {", "foo: function () { " + BODY)
      ];
      for (let src of SOURCES) {
        for (let manglePrivates of ["off", "readable", "unreadable"]) {
          let { code } = this.__compileSource("thisalias.Outer", src, "Outer.js", manglePrivates);
          this.assertArrayEquals([], this.__getBaseCalls(code), manglePrivates + ": " + src);
          this.assertTrue(code.includes("that.base(arguments, 1);"), manglePrivates + ": " + src + " => " + code);
          this.assertTrue(code.includes("return that.self(arguments);"), manglePrivates + ": " + src + " => " + code);
        }
      }
    },

    // The compiler replaces `this.self()` with the name of the class.  It crashed when the class has no name or
    // no package, and also on `this.base()` outside of a class
    "test self and base without a class name"() {
      const CASES = [
        ["qx.Class.define(null, { members: { foo() { return this.self(arguments); } } });", "return this.self(arguments);"],
        ["qx.Class.define('thisalias', { members: { foo() { return this.self(arguments); } } });", "return thisalias;"],
        ["this.base(arguments); qx.Class.define('thisalias', {});", "this.base(arguments);"]
      ];
      for (let [src, expected] of CASES) {
        for (let manglePrivates of ["off", "readable", "unreadable"]) {
          let { code } = this.__compileSource("thisalias", src, "thisalias.js", manglePrivates);
          this.assertTrue(code.includes(expected), manglePrivates + ": " + src + " => " + code);
        }
      }
    },

    // Within one class a parameter of the same name usually has the same value, eg `(function (that) { ... })(this)`
    "test alias of this which is passed to an inner function"() {
      let body = "var that = this, args = arguments; return (function (that) { return that.base(args, a); })(this);";
      for (let manglePrivates of ["off", "readable", "unreadable"]) {
        this.__assertMixinCallsBase(body, manglePrivates);
      }
    },

    // A spread in theme `aliases` / `meta` cannot be evaluated at compile time; it used to
    // crash the compiler, now it is skipped with a marker and the literal entries are kept.
    "test spread in theme aliases and meta"() {
      let { dbClassInfo, markerIds } = this.__compileFixture("themeSpread");
      this.assertJsonEquals({ icon: "my/icon" }, dbClassInfo.aliases);
      this.assertJsonEquals({ color: "some.Class" }, dbClassInfo.themeMeta);
      this.__assertMarker(markerIds, "class.invalidAliases");
      this.__assertMarker(markerIds, "class.invalidThemeMeta");
    },

    // A spread in class `properties` / `events` used to crash the compiler; it is skipped with
    // a marker, the literal entries are still recorded and the spread source is still a dependency.
    "test spread in class properties and events"() {
      let { classFile, dbClassInfo, markerIds } = this.__compileFixture("propertiesEventsSpread");
      let meta = classFile.getOuterClassMeta();
      this.assertArrayEquals(["foo"], Object.keys(meta.properties));
      this.assertEquals("String", meta.properties.foo.check);
      this.assertArrayEquals(["changeFoo"], Object.keys(meta.events));
      this.__assertMarker(markerIds, "class.unsupportedPropertiesEntry");
      this.__assertMarker(markerIds, "class.unsupportedEventsEntry");
      this.assertTrue(!!dbClassInfo.dependsOn["some.Class"], "spread source should still be a dependency");
    },

    // The meta database reads `properties` / `events` with its own parser, which crashed on
    // a spread in the same way.
    async "test spread in class properties and events (meta data)"() {
      const path = require("path");
      let dir = path.join("unittest", "compiler");
      let metaData = await new qx.tool.compiler.meta.StdClassParser().parse(".", dir, path.join(dir, "propertiesEventsSpread.js"));
      this.assertArrayEquals(["foo"], Object.keys(metaData.properties));
      this.assertEquals("String", metaData.properties.foo.check);
      this.assertArrayEquals(["changeFoo"], Object.keys(metaData.events));
    },

    /**
     * Guards the test harness itself: a class referencing a genuinely unknown symbol
     * must be reported as unresolved - otherwise the assertions above would be
     * meaningless.
     */
    "test genuinely unknown symbol is reported unresolved"() {
      let src = 'qx.Class.define("badClass", { members: { main() { return new foo.bar.DoesNotExist(); } } });';
      let classFile = new qx.tool.compiler.ClassFile(this.__createMetaDb(), this.__createConfig(), "badClass", "");
      let result = classFile.compile(src, "badClass.js");
      let names = ((result.dbClassInfo && result.dbClassInfo.unresolved) || []).map(item => item.name);
      this.assert(names.indexOf("foo.bar.DoesNotExist") >= 0, "expected foo.bar.DoesNotExist to be unresolved, got: " + JSON.stringify(names));
    }
  }
});
