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
 * Tests touch handling of the native mouse event handler.
 */
qx.Class.define("qx.test.event.handler.Mouse", {
  extend: qx.dev.unit.TestCase,

  members: {
    __container: null,
    __listened: null,

    setUp() {
      this.__container = qx.dom.Element.create("div", {}, window);
      document.body.appendChild(this.__container);
      this.__listened = [];
    },

    tearDown() {
      this.__dispatchTouch("touchcancel", document.body, null);
      for (var i = 0; i < this.__listened.length; i++) {
        qx.event.Registration.removeAllListeners(this.__listened[i]);
      }
      this.__listened = [];
      if (this.__container) {
        this.__container.parentNode.removeChild(this.__container);
        this.__container = null;
      }
    },

    __createElement() {
      var element = qx.dom.Element.create("div", {}, window);
      this.__container.appendChild(element);
      return element;
    },

    __listenClick(element, callback) {
      qx.event.Registration.addListener(element, "click", callback, this);
      this.__listened.push(element);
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

    __dispatchMouseEvent(type, target) {
      var event = new window.MouseEvent(type, {
        bubbles: true,
        cancelable: true,
        view: window
      });
      target.dispatchEvent(event);
    },

    testClickDoesNotBleedToElementAppearingUnderTouch() {
      var touchTarget = this.__createElement();
      var underlyingElement = this.__createElement();
      var clickCount = 0;
      this.__listenClick(underlyingElement, function () {
        clickCount++;
      });

      this.__dispatchTouch("touchstart", touchTarget, {
        clientX: 10,
        clientY: 10,
        identifier: 1
      });
      // The touch handler closes a popup or replaces the touched element.
      this.__container.removeChild(touchTarget);
      this.__dispatchTouch("touchend", this.__container, {
        clientX: 10,
        clientY: 10,
        identifier: 1
      });

      this.__dispatchMouseEvent("mousedown", underlyingElement);
      this.__dispatchMouseEvent("mouseup", underlyingElement);
      this.__dispatchMouseEvent("click", underlyingElement);

      this.assertEquals(0, clickCount);
    },

    testClickOnUnchangedTouchTargetStillFires() {
      var element = this.__createElement();
      var clickCount = 0;
      this.__listenClick(element, function () {
        clickCount++;
      });

      this.__dispatchTouch("touchstart", element, {
        clientX: 10,
        clientY: 10,
        identifier: 1
      });
      this.__dispatchTouch("touchend", element, {
        clientX: 10,
        clientY: 10,
        identifier: 1
      });

      this.__dispatchMouseEvent("mousedown", element);
      this.__dispatchMouseEvent("mouseup", element);
      this.__dispatchMouseEvent("click", element);

      this.assertEquals(1, clickCount);
    },

    testTouchStartedOnBodyDoesNotClickNewElement() {
      var underlyingElement = this.__createElement();
      var clickCount = 0;
      this.__listenClick(underlyingElement, function () {
        clickCount++;
      });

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

      this.__dispatchMouseEvent("click", underlyingElement);

      this.assertEquals(0, clickCount);
    }
  }
});
