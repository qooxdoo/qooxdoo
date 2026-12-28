/* ************************************************************************

   qooxdoo - the new era of web development

   http://qooxdoo.org

   License:
     MIT: https://opensource.org/licenses/MIT
     See the LICENSE file in the project's top-level directory for details.

************************************************************************ */

/**
 * Lets the content of a window move to a native browser window and back. It is
 * meant for subclasses of {@link qx.ui.window.Window}.
 *
 * This feature is EXPERIMENTAL. Its interface may yet change.
 *
 * The caption bar gets an additional button which opens the content in a
 * {@link qx.ui.window.NativeWindow}. This window is hidden meanwhile. When the
 * user closes the native window, the content returns to this window, so nothing
 * is lost, and `beforeClose` can still prevent closing.
 *
 * ```javascript
 * qx.Class.define("myapp.NotesWindow", {
 *   extend: qx.ui.window.Window,
 *   include: qx.ui.window.MDetachable
 * });
 *
 * const win = new myapp.NotesWindow("Notes").set({ width: 400, height: 300 });
 * win.setLayout(new qx.ui.layout.Grow());
 * win.add(new qx.ui.form.TextArea());
 * win.open();
 * ```
 *
 * The mixin changes methods of the window, such as `open` and `close`. A class
 * which includes it can override them again, and call the mixin's version with
 * `super`. Including it in {@link qx.ui.window.Window} itself does not work,
 * because the methods of a class take precedence over those of its mixins.
 *
 * The content consists of the pane, with its layout and its children, and the
 * status bar. The API of this window works in both states: children can be added
 * and removed, `open` brings the native window to the front if the content is
 * there, and `close` closes both windows.
 *
 * A modal window stays modal while it is detached: it blocks the window from
 * which it came, but not the other windows in it.
 *
 * Events of the content bubble to the native window while it is detached. Key
 * events are passed on to this window, so that a listener for Escape, for
 * instance, works in both states. For other events, listen on the container
 * returned by {@link #getChildrenContainer}.
 *
 * @childControl detach-button {qx.ui.form.Button} button to open the content in a native window
 */
qx.Mixin.define("qx.ui.window.MDetachable", {
  events: {
    /**
     * Fired before the content moves to a native window. This can be prevented
     * with `preventDefault`.
     */
    beforeDetach: "qx.event.type.Event",

    /** Fired after the content has moved to a native window */
    detach: "qx.event.type.Event",

    /**
     * Fired after the content has returned to this window. This window may stay
     * hidden, for instance if it is being closed.
     */
    attach: "qx.event.type.Event"
  },

  properties: {
    /** Should the button to open the content in a native window be shown */
    showDetach: {
      check: "Boolean",
      init: true,
      apply: "_applyCaptionBarChange",
      themeable: true
    },

    /** Should the user have the ability to open the content in a native window */
    allowDetach: {
      check: "Boolean",
      init: true,
      apply: "_applyCaptionBarChange"
    }
  },

  members: {
    /** @type {qx.ui.window.NativeWindow?} created when it is needed for the first time */
    __nativeWindow: null,

    /** @type {qx.ui.container.Composite?} contains the pane and the status bar in the native window */
    __nativeContainer: null,

    /** @type {qx.ui.core.Blocker?} blocks the parent while a modal window is detached */
    __parentBlocker: null,

    /** @type {Boolean} whether the content is in the native window */
    __detached: false,

    /** @type {Boolean} whether to show this window when the content returns */
    __showOnAttach: true,

    /*
    ---------------------------------------------------------------------------
      USER API
    ---------------------------------------------------------------------------
    */

    /**
     * Whether the content is in a native window
     *
     * @return {Boolean} `true` if it is
     */
    isDetached() {
      return this.__detached;
    },

    /**
     * Returns the native window which contains the content.
     *
     * @return {qx.ui.window.NativeWindow?} the window, or `null` if the content is
     *   in this window
     */
    getDetachedWindow() {
      return this.__detached ? this.__nativeWindow : null;
    },

    /**
     * Opens the content in a native window and hides this window.
     *
     * Browsers only allow this as a reaction to a user action, for instance in a
     * listener for the event `execute` of a button.
     *
     * @return {Boolean} whether the content is in a native window now. It is
     *   `false` if a listener for `beforeDetach` has prevented it, or if the
     *   browser has blocked the native window. Then nothing changes.
     */
    detach() {
      if (this.__detached) {
        this.__nativeWindow.toFront();
        return true;
      }
      if (!this.fireNonBubblingEvent("beforeDetach", qx.event.type.Event, [false, true])) {
        return false;
      }

      const native = this.__getNativeWindow();
      native.set(this.__getNativeBounds());
      if (!native.open()) {
        return false;
      }

      this.__detached = true;
      this.__showOnAttach = true;
      this.__nativeContainer.add(this.getChildControl("pane"), { flex: 1 });
      const statusbar = this.getChildControl("statusbar", true);
      if (statusbar) {
        this.__nativeContainer.add(statusbar);
      }
      this.setVisibility("hidden");
      this.__updateParentBlocker();
      this.fireEvent("detach");
      return true;
    },

    /**
     * Closes the native window, and shows the content in this window again.
     */
    attach() {
      this.__attach(true);
    },

    // overridden
    open() {
      if (this.__detached) {
        this.__nativeWindow.toFront();
      } else {
        super.open();
      }
    },

    // overridden
    show() {
      if (this.__detached) {
        this.__nativeWindow.toFront();
      } else {
        super.show();
      }
    },

    // overridden
    hide() {
      this.__attach(false);
      super.hide();
    },

    // overridden
    exclude() {
      this.__attach(false);
      super.exclude();
    },

    // overridden
    close() {
      if (!this.__detached) {
        super.close();
        return;
      }
      if (!this.fireNonBubblingEvent("beforeClose", qx.event.type.Event, [false, true])) {
        return;
      }
      this.hide();
      this.fireEvent("close");
      if (this.getAutoDestroy()) {
        this.dispose();
      }
    },

    // overridden
    maximize() {
      if (!this.__detached) {
        super.maximize();
      }
    },

    // overridden
    restore() {
      if (this.__detached) {
        this.attach();
      } else {
        super.restore();
      }
    },

    /**
     * Return the current mode of the window
     *
     * @return {String} "minimized", "normal", "maximized", or "detached" if the
     *   content is in a native window
     */
    getMode() {
      return this.__detached ? "detached" : super.getMode();
    },

    /*
    ---------------------------------------------------------------------------
      INTERNALS
    ---------------------------------------------------------------------------
    */

    // overridden
    _createChildControlImpl(id, hash) {
      let control;

      switch (id) {
        case "detach-button":
          control = new qx.ui.form.Button();
          control.setFocusable(false);
          control.addListener("execute", this._onDetachButtonTap, this);
          this.getChildControl("captionbar").add(control, { row: 0, column: 5 });
          break;

        case "statusbar":
          control = super._createChildControlImpl(id, hash);
          if (this.__detached) {
            this.__nativeContainer.add(control);
          }
          break;
      }

      return control || super._createChildControlImpl(id, hash);
    },

    // overridden
    _updateCaptionBar() {
      super._updateCaptionBar();

      if (this.getShowDetach()) {
        this._showChildControl("detach-button");
        const button = this.getChildControl("detach-button");
        this.getAllowDetach() ? button.resetEnabled() : button.setEnabled(false);
      } else {
        this._excludeChildControl("detach-button");
      }
    },

    // overridden
    _applyModal(value, old) {
      super._applyModal(value, old);
      this.__updateParentBlocker();
    },

    /**
     * Blocks the content of the parent if this window is modal and detached. The
     * window manager does this only for visible windows.
     */
    __updateParentBlocker() {
      const parent = this.getLayoutParent();
      if (!this.__detached || !this.isModal() || !parent) {
        this.__parentBlocker?.forceUnblock();
        this._disposeObjects("__parentBlocker");
        return;
      }
      if (this.__parentBlocker) {
        return;
      }
      const { color, opacity } = parent.getBlocker();
      const blocker = (this.__parentBlocker = new qx.ui.core.Blocker(parent).set({ color, opacity }));
      // Just below the z-index at which the window manager starts
      blocker.blockContent(1e5 - 1);
      const element = blocker.getBlockerElement();
      // Otherwise the tab key would reach the content
      element.activate();
      element.addListener("pointerdown", () => this.__nativeWindow.toFront());
    },

    /**
     * Passes key events of the native window on to the listeners of this window
     *
     * @param e {qx.event.type.KeySequence|qx.event.type.KeyInput} the event
     */
    __onNativeKeyEvent(e) {
      if (!this.__detached) {
        return;
      }
      const clone = e.clone();
      clone.setBubbles(false);
      if (this.dispatchEvent(clone) === false) {
        e.preventDefault();
      }
    },

    /**
     * Listener for the button which opens the content in a native window
     *
     * @param e {qx.event.type.Event} the event
     */
    _onDetachButtonTap(e) {
      this.detach();
      // The button disappears under the pointer
      const button = this.getChildControl("detach-button");
      button.reset();
      button.removeState("hovered");
    },

    /**
     * Creates the native window. Override this to configure it.
     *
     * @return {qx.ui.window.NativeWindow} the native window
     */
    _createNativeWindow() {
      return new qx.ui.window.NativeWindow();
    },

    /**
     * @return {qx.ui.window.NativeWindow} the native window, with a container for
     *   the content
     */
    __getNativeWindow() {
      if (!this.__nativeWindow) {
        const native = (this.__nativeWindow = this._createNativeWindow());
        this.bind("caption", native, "caption", { converter: caption => (caption ? caption.toString() : "") });
        this.bind("icon", native, "icon");
        this.bind("enabled", native, "enabled");
        native.addListener("close", this.__onNativeClose, this);
        for (const type of ["keydown", "keypress", "keyinput", "keyup"]) {
          native.addListener(type, this.__onNativeKeyEvent, this);
        }
        this.__nativeContainer = new qx.ui.container.Composite(new qx.ui.layout.VBox());
        native.add(this.__nativeContainer, { edge: 0 });
      }
      return this.__nativeWindow;
    },

    /**
     * Returns the place of the content on the screen, so that the native window
     * can open there.
     *
     * @return {Map} values for the properties `width`, `height`, `screenLeft` and
     *   `screenTop` of the native window
     */
    __getNativeBounds() {
      const pane = this.getChildControl("pane");
      const bounds = pane.getBounds();
      const element = pane.getContentElement().getDomElement();
      if (!bounds || !element || !this.isSeeable()) {
        const hint = this.getSizeHint();
        return { width: hint.width, height: hint.height, screenLeft: null, screenTop: null };
      }

      let height = bounds.height;
      if (this.getShowStatusbar()) {
        height += this.getChildControl("statusbar").getBounds()?.height ?? 0;
      }
      const rect = element.getBoundingClientRect();
      const win = element.ownerDocument.defaultView;
      // The browser's tabs and toolbars are above the page
      const border = (win.outerWidth - win.innerWidth) / 2;
      return {
        width: bounds.width,
        height,
        screenLeft: Math.round(win.screenX + border + rect.left),
        screenTop: Math.round(win.screenY + win.outerHeight - win.innerHeight - border + rect.top)
      };
    },

    /**
     * Closes the native window, if it is open.
     *
     * @param show {Boolean} whether to show this window then
     */
    __attach(show) {
      if (this.__detached) {
        this.__showOnAttach = show;
        this.__nativeWindow.close();
      }
    },

    /**
     * Takes the content back when the native window has been closed, by the user
     * or by this class.
     */
    __onNativeClose() {
      if (!this.__detached) {
        return;
      }
      this.__detached = false;
      this.__updateParentBlocker();
      this._add(this.getChildControl("pane"), { flex: 1 });
      const statusbar = this.getChildControl("statusbar", true);
      if (statusbar) {
        this._add(statusbar);
      }
      if (this.__showOnAttach) {
        this.open();
      }
      this.fireEvent("attach");
    }
  },

  destruct() {
    const native = this.__nativeWindow;
    if (native && !qx.core.ObjectRegistry.inShutDown) {
      this.__showOnAttach = false;
      native.destroy();
    }
    this._disposeObjects("__parentBlocker");
    this.__nativeWindow = this.__nativeContainer = null;
  }
});
