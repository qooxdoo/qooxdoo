/* ************************************************************************

   qooxdoo - the new era of web development

   http://qooxdoo.org

   License:
     MIT: https://opensource.org/licenses/MIT
     See the LICENSE file in the project's top-level directory for details.

************************************************************************ */

/**
 * Knows all browser windows which show a part of the application: the main
 * window, in which the application was loaded, and secondary windows, which
 * are opened by {@link qx.ui.window.NativeWindow}. All of them share the
 * JavaScript context of the main window, but each has its own document.
 *
 * Code which has to do something once per document (such as listening on the
 * `document` for events) passes a callback to {@link #observe}, instead of using
 * the global `document` directly.
 *
 * The class also provides timers. Browsers slow down the timers of a hidden
 * page. When the main window is hidden, but a secondary window is not, these
 * timers run in the visible window, so that the visible part of the application
 * stays responsive.
 */
qx.Bootstrap.define("qx.bom.WindowRegistry", {
  statics: {
    /** @type {Window[]} the secondary windows */
    __secondary: [],

    /** @type {Map<Integer, {attach: Function, detach: Function?, context: Object?}>} */
    __observers: new Map(),

    /**
     * @type {Map<Integer, {win: Window, nativeId: Integer, callback: Function, delay: Integer, repeat: Boolean, start: Integer}>}
     */
    __timers: new Map(),

    /** @type {Integer} last ID which was given to an observer or a timer */
    __lastId: 0,

    /** @type {Function?} listener for native `visibilitychange` events */
    __onVisibilityChange: null,

    /**
     * Returns all windows of the application. The first one is the main window.
     *
     * @return {Window[]} the windows
     */
    getWindows() {
      return [window, ...this.__secondary];
    },

    /**
     * Whether there is any window besides the main window
     *
     * @return {Boolean} `true` if there are secondary windows
     */
    hasSecondaryWindows() {
      return this.__secondary.length > 0;
    },

    /**
     * Adds a secondary window. Its document must be complete, and must be
     * accessible from the main window (same origin).
     *
     * @param win {Window} the window
     */
    add(win) {
      if (win === window || this.__secondary.includes(win)) {
        return;
      }
      if (!this.__onVisibilityChange) {
        this.__onVisibilityChange = () => this.__moveTimers();
      }
      if (!this.hasSecondaryWindows()) {
        window.document.addEventListener("visibilitychange", this.__onVisibilityChange);
      }
      win.document.addEventListener("visibilitychange", this.__onVisibilityChange);
      this.__secondary.push(win);

      for (const observer of [...this.__observers.values()]) {
        observer.attach.call(observer.context, win);
      }
      this.__moveTimers();
    },

    /**
     * Removes a secondary window. Must be called while its document still
     * exists.
     *
     * @param win {Window} the window
     */
    remove(win) {
      const index = this.__secondary.indexOf(win);
      if (index < 0) {
        return;
      }
      for (const observer of [...this.__observers.values()]) {
        if (observer.detach) {
          observer.detach.call(observer.context, win);
        }
      }
      this.__secondary.splice(index, 1);

      win.document.removeEventListener("visibilitychange", this.__onVisibilityChange);
      if (!this.hasSecondaryWindows()) {
        window.document.removeEventListener("visibilitychange", this.__onVisibilityChange);
      }
      this.__moveTimers();
    },

    /**
     * Calls a function for the main window and for every secondary window which
     * exists now or is added later.
     *
     * @param attach {Function} called with a window
     * @param detach {Function?} called with a window which is removed, or with
     *   each window if {@link #unobserve} is called
     * @param context {Object?} context of both functions
     * @return {Integer} ID for {@link #unobserve}
     */
    observe(attach, detach, context) {
      const id = ++this.__lastId;
      this.__observers.set(id, { attach, detach, context });
      for (const win of this.getWindows()) {
        attach.call(context, win);
      }
      return id;
    },

    /**
     * Ends an observation and calls its `detach` function for all windows.
     *
     * @param id {Integer} the value which {@link #observe} returned
     */
    unobserve(id) {
      const observer = this.__observers.get(id);
      if (!observer) {
        return;
      }
      this.__observers.delete(id);
      if (observer.detach) {
        for (const win of this.getWindows()) {
          observer.detach.call(observer.context, win);
        }
      }
    },

    /**
     * Returns the window whose timers and animation frames run at full speed:
     * the main window, unless it is hidden and a secondary window is visible.
     *
     * @return {Window} the window
     */
    getTimerWindow() {
      if (this.hasSecondaryWindows() && window.document.hidden) {
        return this.__secondary.find(win => !win.closed && !win.document.hidden) || window;
      }
      return window;
    },

    /**
     * Like `window.setTimeout`, but runs in the window {@link #getTimerWindow}.
     *
     * @param callback {Function} function to call
     * @param delay {Integer} time in milliseconds
     * @return {Integer} ID for {@link #clearTimer}
     */
    setTimeout(callback, delay) {
      return this.__addTimer(callback, delay, false);
    },

    /**
     * Like `window.setInterval`, but runs in the window {@link #getTimerWindow}.
     *
     * @param callback {Function} function to call
     * @param delay {Integer} time in milliseconds
     * @return {Integer} ID for {@link #clearTimer}
     */
    setInterval(callback, delay) {
      return this.__addTimer(callback, delay, true);
    },

    /**
     * Stops a timer started by {@link #setTimeout} or {@link #setInterval}.
     *
     * @param id {Integer} ID of the timer
     */
    clearTimer(id) {
      const timer = this.__timers.get(id);
      if (timer) {
        this.__timers.delete(id);
        this.__stopTimer(timer);
      }
    },

    /**
     * @param callback {Function} function to call
     * @param delay {Integer} time in milliseconds
     * @param repeat {Boolean} whether to call the function repeatedly
     * @return {Integer} ID of the timer
     */
    __addTimer(callback, delay, repeat) {
      const id = ++this.__lastId;
      const timer = { win: null, nativeId: null, delay, repeat, start: 0, callback };
      if (!repeat) {
        timer.callback = () => {
          this.__timers.delete(id);
          callback();
        };
      }
      this.__timers.set(id, timer);
      this.__startTimer(timer, delay);
      return id;
    },

    /**
     * @param timer {Map} entry of `__timers`
     * @param delay {Integer} time in milliseconds
     */
    __startTimer(timer, delay) {
      timer.win = this.getTimerWindow();
      timer.start = Date.now();
      timer.nativeId = timer.repeat
        ? timer.win.setInterval(timer.callback, delay)
        : timer.win.setTimeout(timer.callback, delay);
    },

    /**
     * @param timer {Map} entry of `__timers`
     */
    __stopTimer(timer) {
      if (timer.repeat) {
        timer.win.clearInterval(timer.nativeId);
      } else {
        timer.win.clearTimeout(timer.nativeId);
      }
    },

    /**
     * Moves the running timers to the current timer window. The timers of a
     * window end when it is closed, so this also keeps them alive.
     */
    __moveTimers() {
      const target = this.getTimerWindow();
      for (const timer of this.__timers.values()) {
        if (timer.win !== target) {
          this.__stopTimer(timer);
          this.__startTimer(
            timer,
            timer.repeat ? timer.delay : Math.max(0, timer.start + timer.delay - Date.now())
          );
        }
      }
    }
  }
});
