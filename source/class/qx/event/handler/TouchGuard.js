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
 * Tracks touch gestures so that compatibility mouse events dispatched by the
 * browser after the touch can be detected.
 *
 * Browsers dispatch compatibility mouse events after the touch has ended. If a
 * touch handler already changed the UI, those events can target another element
 * than the touched one, for example a widget that appeared under the finger.
 */
qx.Class.define("qx.event.handler.TouchGuard", {
  extend: qx.core.Object,

  /**
   * @param win {Window} window whose touch events should be tracked
   */
  construct(win) {
    super();
    this.__window = win;
    this.__document = win.document;
    this.__initObserver();
  },

  statics: {
    /**
     * Maximum time in milliseconds after a touch ends during which the
     * compatibility mouse events are still considered to belong to that touch.
     */
    TOUCH_MOUSE_DELAY: 700,

    /**
     * Maximum distance in pixels a touch may move and still be treated as a tap.
     */
    TOUCH_MOVE_THRESHOLD: 10
  },

  members: {
    __window: null,
    __document: null,
    __touchTarget: null,
    __touchStartX: 0,
    __touchStartY: 0,
    __touchSequenceActive: false,
    __touchEndTime: 0,
    __touchCleanupTimer: null,
    __onNativeTouchStartWrapper: null,
    __onNativeTouchMoveWrapper: null,
    __onNativeTouchEndWrapper: null,
    __onNativeTouchCancelWrapper: null,

    /**
     * Initializes native touch event listeners.
     */
    __initObserver() {
      this.__onNativeTouchStartWrapper = qx.lang.Function.listener(
        this.__onNativeTouchStart,
        this
      );
      this.__onNativeTouchMoveWrapper = qx.lang.Function.listener(
        this.__onNativeTouchMove,
        this
      );
      this.__onNativeTouchEndWrapper = qx.lang.Function.listener(
        this.__onNativeTouchEnd,
        this
      );
      this.__onNativeTouchCancelWrapper = qx.lang.Function.listener(
        this.__onNativeTouchCancel,
        this
      );

      qx.bom.Event.addNativeListener(
        this.__document,
        "touchstart",
        this.__onNativeTouchStartWrapper,
        true,
        true
      );
      qx.bom.Event.addNativeListener(
        this.__document,
        "touchmove",
        this.__onNativeTouchMoveWrapper,
        true,
        true
      );
      qx.bom.Event.addNativeListener(
        this.__document,
        "touchend",
        this.__onNativeTouchEndWrapper,
        true,
        true
      );
      qx.bom.Event.addNativeListener(
        this.__document,
        "touchcancel",
        this.__onNativeTouchCancelWrapper,
        true,
        true
      );
    },

    /**
     * Disconnects native touch event listeners.
     */
    __stopObserver() {
      this.reset();
      qx.bom.Event.removeNativeListener(
        this.__document,
        "touchstart",
        this.__onNativeTouchStartWrapper,
        true
      );
      qx.bom.Event.removeNativeListener(
        this.__document,
        "touchmove",
        this.__onNativeTouchMoveWrapper,
        true
      );
      qx.bom.Event.removeNativeListener(
        this.__document,
        "touchend",
        this.__onNativeTouchEndWrapper,
        true
      );
      qx.bom.Event.removeNativeListener(
        this.__document,
        "touchcancel",
        this.__onNativeTouchCancelWrapper,
        true
      );
    },

    /**
     * Remembers the element where a single-touch gesture started.
     *
     * @param domEvent {TouchEvent} native touch event
     */
    __onNativeTouchStart(domEvent) {
      this.reset();
      var touches = domEvent.touches;
      if (!touches || touches.length !== 1) {
        return;
      }
      var target = domEvent.target;
      if (target && target.nodeType !== 1) {
        target = target.parentElement;
      }
      if (!target) {
        return;
      }
      this.__touchTarget = target;
      this.__touchStartX = touches[0].clientX || 0;
      this.__touchStartY = touches[0].clientY || 0;
      this.__touchSequenceActive = true;
      this.__touchEndTime = 0;
    },

    /**
     * Cancels touch tracking when the touch moves too far to be a tap.
     *
     * @param domEvent {TouchEvent} native touch event
     */
    __onNativeTouchMove(domEvent) {
      if (!this.__touchSequenceActive) {
        return;
      }
      var touches = domEvent.touches;
      if (!touches || touches.length !== 1) {
        this.reset();
        return;
      }
      var dx = (touches[0].clientX || 0) - this.__touchStartX;
      var dy = (touches[0].clientY || 0) - this.__touchStartY;
      var limit = qx.event.handler.TouchGuard.TOUCH_MOVE_THRESHOLD;
      if (Math.abs(dx) > limit || Math.abs(dy) > limit) {
        this.reset();
      }
    },

    /**
     * Keeps the touch target for the compatibility mouse events that follow
     * the touch, and schedules the state cleanup.
     *
     * @param domEvent {TouchEvent} native touch event
     */
    __onNativeTouchEnd(domEvent) {
      if (!this.__touchSequenceActive) {
        return;
      }
      this.__touchSequenceActive = false;
      if (
        !this.__touchTarget ||
        (domEvent.touches && domEvent.touches.length > 0)
      ) {
        this.reset();
        return;
      }
      this.__touchEndTime = Date.now();
      this.__touchCleanupTimer = this.__window.setTimeout(
        this.reset.bind(this),
        qx.event.handler.TouchGuard.TOUCH_MOUSE_DELAY
      );
    },

    /**
     * Forgets the current touch sequence.
     */
    __onNativeTouchCancel() {
      this.reset();
    },

    /**
     * Clears the remembered touch target and any pending cleanup timer.
     */
    reset() {
      if (this.__touchCleanupTimer) {
        this.__window.clearTimeout(this.__touchCleanupTimer);
        this.__touchCleanupTimer = null;
      }
      this.__touchTarget = null;
      this.__touchSequenceActive = false;
      this.__touchEndTime = 0;
    },

    /**
     * Checks whether a native mouse event is a compatibility event from the
     * touch that just ended and now targets a different element than the one
     * that was touched. Browsers dispatch those mouse events after the touch
     * handlers have already changed the UI, so a click or focus would otherwise
     * reach whatever widget happens to be under the finger now.
     *
     * @param domEvent {Event} native mouse event
     * @return {Boolean} whether the event targets a different element
     */
    isTouchGeneratedMouseEvent(domEvent) {
      var touchTarget = this.__touchTarget;
      if (!touchTarget || !this.__touchEndTime) {
        return false;
      }
      if (
        Date.now() - this.__touchEndTime >
        qx.event.handler.TouchGuard.TOUCH_MOUSE_DELAY
      ) {
        this.reset();
        return false;
      }
      if (
        domEvent.sourceCapabilities &&
        domEvent.sourceCapabilities.firesTouchEvents === false
      ) {
        this.reset();
        return false;
      }

      var target = qx.bom.Event.getTarget(domEvent);
      var isBodyLike =
        touchTarget === this.__document.body ||
        touchTarget === this.__document ||
        touchTarget === this.__document.documentElement;
      var sameTarget;
      if (isBodyLike) {
        sameTarget =
          target === this.__document.body ||
          target === this.__document ||
          target === this.__document.documentElement;
      } else {
        sameTarget =
          target === touchTarget ||
          (touchTarget.contains && touchTarget.contains(target));
      }
      return !sameTarget;
    }
  },

  /*
  *****************************************************************************
     DESTRUCTOR
  *****************************************************************************
  */

  destruct() {
    this.__stopObserver();
    this.__window = this.__document = null;
    this.__onNativeTouchStartWrapper =
      this.__onNativeTouchMoveWrapper =
      this.__onNativeTouchEndWrapper =
      this.__onNativeTouchCancelWrapper =
        null;
  }
});
