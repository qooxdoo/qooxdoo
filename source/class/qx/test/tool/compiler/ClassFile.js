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
      const knownClasses = ["qx.Class", "qx.core.Object", "qx.data.Array", "qx.application.Standalone", "qx.ui.container.Composite", "my.application.control.EditableList", "some.Class", "qx.define", "my.MMixin"];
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
     * @param {String?} fullName the full name of the class, if it differs from `className`
     * @returns {{classFile: qx.tool.compiler.ClassFile, dbClassInfo: Object, markerIds: String[], code: String}}
     */
    __compileFixture(className, fullName = className) {
      const fs = require("fs");
      const path = require("path");
      let filename = path.join("unittest", "compiler", className + ".js");
      return this.__compileSource(fullName, fs.readFileSync(filename, "utf8"), filename);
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

    // ES6 classes with the decorator `@qx.define.Class` are Qooxdoo classes
    "test ES6 class with decorators"() {
      this.__assertNoUnresolved("decoratedClass");
      let { classFile, dbClassInfo, markerIds } = this.__compileFixture("decoratedClass");
      this.assertJsonEquals([], markerIds);
      this.assertEquals("qx.core.Object", dbClassInfo.extends);
      this.assertArrayEquals(["my.MMixin"], dbClassInfo.include);
      this.assertTrue(dbClassInfo.dependsOn["qx.core.Object"].load);
      this.assertTrue(dbClassInfo.dependsOn["qx.define"].load);
      this.assertTrue(dbClassInfo.dependsOn["my.MMixin"].load);
      // Used in the arguments of a decorator, which are evaluated when the class is loaded
      this.assertTrue(dbClassInfo.dependsOn["some.Class"].load);
      this.assertTrue(!dbClassInfo.dependsOn["qx.data.Array"].load);

      let meta = classFile.getOuterClassMeta();
      this.assertEquals("decoratedClass", meta.className);
      this.assertArrayEquals(["heading", "item"], Object.keys(meta.properties));
      this.assertEquals("String", meta.properties.heading.check);
      this.assertEquals("none", meta.properties.heading.defaultValue);
      this.assertTrue(meta.properties.item.allowNull);
    },

    // `this.base` relies on `qx.Class.define`
    "test this.base in an ES6 class"() {
      this.__assertMarker(this.__compileFixture("decoratedClassBase").markerIds, "compiler.baseInNativeClass");
    },

    "test ES6 class without a name that differs from the file"() {
      let { dbClassInfo, markerIds } = this.__compileFixture("decoratedClassNoName");
      this.__assertMarker(markerIds, "compiler.missingNativeClassName");
      this.assertTrue(dbClassInfo.fatalCompileError);
    },

    "test ES6 class with the name of the file"() {
      ["DecoratedClassFromFile", "DecoratedClassFromFileEmpty"].forEach(name => {
        let { classFile, dbClassInfo, markerIds } = this.__compileFixture(name, "deco.names." + name);
        this.assertJsonEquals([], markerIds);
        this.assertTrue(!dbClassInfo.fatalCompileError);
        this.assertEquals("deco.names." + name, classFile.getOuterClassMeta().className);
      });
    },

    // Only a class at the top level can take its name from the file
    "test ES6 class inside of a function without a name"() {
      let { dbClassInfo, markerIds } = this.__compileFixture("DecoratedClassInner");
      this.__assertMarker(markerIds, "compiler.missingNativeClassName");
      this.assertTrue(dbClassInfo.fatalCompileError);
    },

    // `super` works in ES6 classes natively, but has to be translated in a definition inside of one
    "test super in definitions inside of ES6 classes"() {
      ["DecoratedClassWithDefinitions", "plainClassWithDefinition"].forEach(name => {
        let { code, markerIds } = this.__compileFixture(name);
        this.assertJsonEquals([], markerIds);
        // Babel has replaced the native `super`, because the test compiles for old browsers
        this.assertTrue(/_superPropGet\(\w+, "own"/.test(code), "`super` of the ES6 class should be kept in " + name);
        this.assertFalse(/super\(\);|_superPropGet\(\w+, "hello"/.test(code), "`super` should be translated in " + name);
        this.assertTrue(code.includes("my.Inner.superclass.prototype.hello.call(this)"));
      });
    },

    async "test ES6 class with the name of the file (meta data)"() {
      const path = require("path");
      let dir = path.join("unittest", "compiler");
      for (let name of ["DecoratedClassFromFile", "DecoratedClassFromFileEmpty"]) {
        let metaData = await new qx.tool.compiler.meta.StdClassParser().parse(".", "unittest", path.join(dir, name + ".js"));
        this.assertEquals("compiler." + name, metaData.className);
        this.assertEquals("qx.core.Object", metaData.superClass);
      }
    },

    "test ES6 class with a namespace"() {
      let { classFile, dbClassInfo, markerIds } = this.__compileFixture(
        "decoratedClassNamespace",
        "deco.names.DecoratedClassNamespace"
      );
      this.assertJsonEquals([], markerIds);
      this.assertTrue(!dbClassInfo.fatalCompileError);
      this.assertEquals("deco.names.DecoratedClassNamespace", classFile.getOuterClassMeta().className);
      this.__assertNoUnresolved("decoratedClassNamespace");
    },

    "test ES6 class with both a name and a namespace"() {
      let { dbClassInfo, markerIds } = this.__compileFixture("decoratedClassNameAndNamespace");
      this.__assertMarker(markerIds, "compiler.missingNativeClassName");
      this.assertTrue(dbClassInfo.fatalCompileError);
    },

    async "test ES6 class with a namespace (meta data)"() {
      const path = require("path");
      let dir = path.join("unittest", "compiler");
      let metaData = await new qx.tool.compiler.meta.StdClassParser().parse(".", dir, path.join(dir, "decoratedClassNamespace.js"));
      this.assertEquals("deco.names.DecoratedClassNamespace", metaData.className);
    },

    async "test ES6 class with decorators (meta data)"() {
      const path = require("path");
      let dir = path.join("unittest", "compiler");
      let metaData = await new qx.tool.compiler.meta.StdClassParser().parse(".", dir, path.join(dir, "decoratedClass.js"));
      this.assertEquals("class", metaData.type);
      this.assertEquals("decoratedClass", metaData.className);
      this.assertEquals("qx.core.Object", metaData.superClass);
      this.assertArrayEquals(["my.MMixin"], metaData.mixins);
      this.assertArrayEquals(["saved"], Object.keys(metaData.events));
      this.assertArrayEquals(["heading", "item"], Object.keys(metaData.properties));
      this.assertEquals("String", metaData.properties.heading.check);
      this.assertEquals('"none"', metaData.properties.heading.init);
      this.assertTrue(metaData.properties.item.nullable);
      this.assertArrayEquals(["heading", "items"], metaData.construct.params.map(param => param.name.replace(/^\.\.\./, "")));
      this.assertArrayEquals(["getCount", "_applyHeading"], Object.keys(metaData.members));
      this.assertEquals("protected", metaData.members._applyHeading.access);
      this.assertArrayEquals(["new some.Class()"], metaData.members.getCount.annotation);
      this.assertArrayEquals(["LIMIT", "getCreated"], Object.keys(metaData.statics));
      this.assertEquals("10", metaData.statics.LIMIT.init);
      this.assertTrue(!!metaData.destruct);
      this.assertTrue(metaData.uses.includes("qx.data.Array"));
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
