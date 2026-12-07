/* ************************************************************************

   qooxdoo - the new era of web development

   http://qooxdoo.org

   License:
     MIT: https://opensource.org/licenses/MIT
     See the LICENSE file in the project's top-level directory for details.

************************************************************************ */

/**
 * Tests for qx.tool.compiler.Analyzer
 */
qx.Class.define("qx.test.tool.compiler.Analyzer", {
  extend: qx.dev.unit.TestCase,

  members: {
    /**
     * Runs `getInitialDependentClasses` against a stubbed meta database
     *
     * @param {String} startClassname the class to start scanning from
     * @param {Object<String, Object>} metaByClassname class meta data, keyed by class name
     * @return {{classes: String[], lookups: String[]}} the classes found, and every name looked up in the meta database
     */
    __scan(startClassname, metaByClassname) {
      let lookups = [];
      let metaDb = {
        getClassMeta(classname) {
          lookups.push(classname);
          let meta = metaByClassname[classname];
          return meta ? { getMetaData: () => meta } : null;
        }
      };

      let analyzer = new qx.tool.compiler.Analyzer();
      analyzer.setCompiler({ getMetaDb: () => metaDb });
      analyzer.addClass(startClassname);
      let classes = analyzer.getInitialDependentClasses();
      analyzer.dispose();
      return { classes, lookups };
    },

    /**
     * Asserts that no name looked up in the meta database is a fragment of a type expression
     *
     * @param {String[]} lookups
     */
    __assertOnlyNamesLookedUp(lookups) {
      for (let name of lookups) {
        this.assertTrue(
          /^[A-Za-z_$][\w$]*(\.[A-Za-z_$][\w$]*)*$/.test(name),
          "Looked up a type fragment instead of a name: " + JSON.stringify(name)
        );
      }
    },

    /**
     * A record type with two generic fields inside a generic used to make `addType` recurse
     * on the same string until it gave up with "Maximum stack depth exceeded"
     */
    testGenericRecordReturnType() {
      let { classes, lookups } = this.__scan("test.Staged", {
        "test.Staged": {
          members: {
            stagedNet: {
              returnType: { type: "Promise<{net: Map<Number, Object>, nodes: Array<Number>}>" }
            }
          }
        }
      });

      this.assertArrayEquals(["test.Staged"], classes);
      this.__assertOnlyNamesLookedUp(lookups);
      this.assertTrue(lookups.includes("Map"));
      this.assertTrue(lookups.includes("Number"));
      this.assertFalse(lookups.includes("net"), "record keys are not types");
      this.assertFalse(lookups.includes("nodes"), "record keys are not types");
    },

    testGenericRecordParamType() {
      let { classes, lookups } = this.__scan("test.Staged", {
        "test.Staged": {
          statics: {
            load: {
              params: [{ name: "staged", type: "Promise<{a: test.A<test.B>, b: Array<test.C>}>" }]
            }
          }
        },
        "test.A": {},
        "test.B": {},
        "test.C": {}
      });

      this.assertArrayEquals(["test.Staged", "test.A", "test.B", "test.C"], classes);
      this.__assertOnlyNamesLookedUp(lookups);
    },

    testNestedGenericsUnionsAndFunctions() {
      let { classes, lookups } = this.__scan("test.Staged", {
        "test.Staged": {
          members: {
            run: {
              params: [
                { name: "a", type: "Map<String, test.A>|test.B[]" },
                { name: "b", type: ["test.C", "Array.<test.D>"] },
                { name: "c", type: "function(this:test.E, Array<test.F>): Promise<test.G>" }
              ],

              returnType: { type: "Promise<{x: Map<String, test.H>, y?: Array<{z: test.I}>}>|null" }
            }
          }
        },
        "test.A": {},
        "test.B": {},
        "test.C": {},
        "test.D": {},
        "test.E": {},
        "test.F": {},
        "test.G": {},
        "test.H": {},
        "test.I": {}
      });

      this.assertArrayEquals(
        ["test.Staged", "test.A", "test.B", "test.C", "test.D", "test.E", "test.F", "test.G", "test.H", "test.I"],
        classes
      );
      this.__assertOnlyNamesLookedUp(lookups);
      this.assertFalse(lookups.includes("this"), "`this:` in a function type is not a type");
      this.assertFalse(lookups.includes("y"), "optional record keys are not types");
    }
  }
});
