/* ************************************************************************

   qooxdoo - the new era of web development

   http://qooxdoo.org

   Copyright:
     2026 qooxdoo developers

   License:
     MIT: https://opensource.org/licenses/MIT

   Authors:

************************************************************************ */

/**
 * Tests the touch handling of the native focus event handler.
 */
qx.Class.define("qx.test.event.handler.Focus", {
  extend: qx.dev.unit.TestCase,

  members: {
    __handler: null,
    __container: null,
    __oldFocus: null,
    __oldActive: null,

    setUp() {
      this.__handler = qx.event.Registration.getManager(window).getHandler(
        qx.event.handler.Focus
      );
      this.__oldFocus = this.__handler.getFocus();
      this.__oldActive = this.__handler.getActive();
      this.__container = qx.dom.Element.create("div", {}, window);
      document.body.appendChild(this.__container);
    },

    tearDown() {
      if (this.__handler) {
        if (this.__oldFocus) {
          this.__handler.setFocus(this.__oldFocus);
        } else {
          this.__handler.resetFocus();
        }
        if (this.__oldActive) {
          this.__handler.setActive(this.__oldActive);
        } else {
          this.__handler.resetActive();
        }
      }
      if (this.__container) {
        this.__container.parentNode.removeChild(this.__container);
        this.__container = null;
      }
      this.__handler = null;
    },

    __createInput() {
      var input = qx.dom.Element.create("input", { type: "text" }, window);
      this.__container.appendChild(input);
      return input;
    },

    __dispatchTouch(type, target, touch) {
      var event = new window.Event(type, {
        bubbles: true,
        cancelable: true
      });
      var touches =
        type === "touchend" || type === "touchcancel"
          ? []
          : touch
            ? [touch]
            : [];
      Object.defineProperty(event, "touches", { value: touches });
      Object.defineProperty(event, "changedTouches", {
        value: touch ? [touch] : []
      });
      target.dispatchEvent(event);
    },

    __dispatchMouseDown(target) {
      var event = new window.MouseEvent("mousedown", {
        bubbles: true,
        cancelable: true,
        view: window
      });
      target.dispatchEvent(event);
      return event;
    },

    testFocusMovesToUnchangedTouchTarget() {
      var input = this.__createInput();
      this.__handler.resetFocus();

      this.__dispatchTouch("touchstart", input, {
        clientX: 10,
        clientY: 10,
        identifier: 1
      });
      this.__dispatchTouch("touchend", input, {
        clientX: 10,
        clientY: 10,
        identifier: 1
      });
      var event = this.__dispatchMouseDown(input);

      this.assertFalse(event.defaultPrevented);
      this.assertEquals(input, this.__handler.getFocus());
    },

    testFocusMovesWhenTouchTargetContainsMouseDownTarget() {
      var wrapper = qx.dom.Element.create("div", {}, window);
      var input = this.__createInput();
      wrapper.appendChild(input);
      this.__container.appendChild(wrapper);
      this.__handler.resetFocus();

      this.__dispatchTouch("touchstart", wrapper, {
        clientX: 10,
        clientY: 10,
        identifier: 1
      });
      this.__dispatchTouch("touchend", wrapper, {
        clientX: 10,
        clientY: 10,
        identifier: 1
      });
      var event = this.__dispatchMouseDown(input);

      this.assertFalse(event.defaultPrevented);
      this.assertEquals(input, this.__handler.getFocus());
    },

    testFocusDoesNotMoveToElementAppearingUnderTouch() {
      var touchTarget = qx.dom.Element.create("div", {}, window);
      this.__container.appendChild(touchTarget);
      var input = this.__createInput();
      this.__handler.resetFocus();

      this.__dispatchTouch("touchstart", touchTarget, {
        clientX: 10,
        clientY: 10,
        identifier: 1
      });
      // The tap handler hides or replaces the touched element.
      this.__container.removeChild(touchTarget);
      this.__dispatchTouch("touchend", this.__container, {
        clientX: 10,
        clientY: 10,
        identifier: 1
      });
      var event = this.__dispatchMouseDown(input);

      this.assertTrue(event.defaultPrevented);
      this.assertNotEquals(input, this.__handler.getFocus());
    },

    testTouchStartedOnBodyDoesNotFocusNewElement() {
      var input = this.__createInput();
      this.__handler.resetFocus();

      this.__dispatchTouch("touchstart", document.body, {
        clientX: 10,
        clientY: 10,
        identifier: 1
      });
      this.__dispatchTouch("touchend", document.body, {
        clientX: 10,
        clientY: 10,
        identifier: 1
      });
      var event = this.__dispatchMouseDown(input);

      this.assertTrue(event.defaultPrevented);
      this.assertNotEquals(input, this.__handler.getFocus());
    },

    testTouchMoveCancelsFocusSuppression() {
      var touchTarget = qx.dom.Element.create("div", {}, window);
      this.__container.appendChild(touchTarget);
      var input = this.__createInput();
      this.__handler.resetFocus();

      this.__dispatchTouch("touchstart", touchTarget, {
        clientX: 10,
        clientY: 10,
        identifier: 1
      });
      this.__dispatchTouch("touchmove", touchTarget, {
        clientX: 50,
        clientY: 10,
        identifier: 1
      });
      this.__dispatchTouch("touchend", touchTarget, {
        clientX: 50,
        clientY: 10,
        identifier: 1
      });
      var event = this.__dispatchMouseDown(input);

      this.assertFalse(event.defaultPrevented);
      this.assertEquals(input, this.__handler.getFocus());
    }
  }
});
