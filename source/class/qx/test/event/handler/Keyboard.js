/* ************************************************************************

   qooxdoo - the new era of web development

   http://qooxdoo.org

   License:
     MIT: https://opensource.org/licenses/MIT
     See the LICENSE file in the project's top-level directory for details.

************************************************************************ */

qx.Class.define("qx.test.event.handler.Keyboard", {
  extend: qx.dev.unit.TestCase,

  members: {
    /** @type {String[]} the qooxdoo events that were fired */
    __log: null,

    /** @type {Boolean} whether to prevent the default action of "keydown" */
    __prevent: false,

    setUp() {
      this.__log = [];
      this.__prevent = false;
      for (const type of ["keydown", "keypress", "keyup"]) {
        qx.event.Registration.addListener(document.body, type, this.__onKey, this);
      }
    },

    tearDown() {
      for (const type of ["keydown", "keypress", "keyup"]) {
        qx.event.Registration.removeListener(document.body, type, this.__onKey, this);
      }
    },

    /**
     * @param e {qx.event.type.KeySequence} the event
     */
    __onKey(e) {
      this.__log.push(`${e.getType()} ${e.getKeyIdentifier()}`);
      if (this.__prevent && e.getType() === "keydown") {
        e.preventDefault();
      }
    },

    /**
     * Fires the native events "keydown" and "keyup". Browsers add no "keypress"
     * to events from a script.
     *
     * @param key {String} the name of the key
     * @param keyCode {Integer} its code
     */
    __press(key, keyCode) {
      for (const type of ["keydown", "keyup"]) {
        document.body.dispatchEvent(new KeyboardEvent(type, { key, keyCode, bubbles: true, cancelable: true }));
      }
    },

    /** Browsers fire no native "keypress" for these keys */
    testKeyPressOfNonPrintableKeys() {
      const keys = [
        { key: "ArrowUp", keyCode: 38, identifier: "Up" },
        { key: "ArrowDown", keyCode: 40, identifier: "Down" },
        { key: "PageDown", keyCode: 34, identifier: "PageDown" },
        { key: "F2", keyCode: 113, identifier: "F2" },
        { key: "Escape", keyCode: 27, identifier: "Escape" },
        { key: "Tab", keyCode: 9, identifier: "Tab" },
        { key: "Backspace", keyCode: 8, identifier: "Backspace" }
      ];
      for (const prevent of [false, true]) {
        this.__prevent = prevent;
        for (const { key, keyCode, identifier } of keys) {
          this.__log = [];
          this.__press(key, keyCode);
          this.assertArrayEquals([`keydown ${identifier}`, `keypress ${identifier}`, `keyup ${identifier}`], this.__log);
        }
      }
    },

    /** Browsers fire a native "keypress" for these keys, so it must not be doubled */
    testNoAdditionalKeyPressOfOtherKeys() {
      this.__press("a", 65);
      this.__press("Enter", 13);
      this.assertArrayEquals(["keydown A", "keyup A", "keydown Enter", "keyup Enter"], this.__log);
    }
  }
});
