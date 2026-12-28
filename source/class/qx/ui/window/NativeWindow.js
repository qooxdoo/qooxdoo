/* ************************************************************************

   qooxdoo - the new era of web development

   http://qooxdoo.org

   License:
     MIT: https://opensource.org/licenses/MIT
     See the LICENSE file in the project's top-level directory for details.

************************************************************************ */

/**
 * A native browser window which is a part of the application, for example to
 * use a second screen.
 *
 * This feature is EXPERIMENTAL. Its interface may yet change.
 *
 * The new window does not load the application again. The code, the theme and
 * all objects stay in the main window, and only the DOM elements of the child
 * widgets are in the document of the new window. So the children can use the
 * application's data, events and bindings like any other widget. They can also
 * be moved between windows by adding them to another parent, and keep their
 * state.
 *
 * ```javascript
 * const win = new qx.ui.window.NativeWindow("Details").set({ width: 500, height: 400 });
 * win.add(new qx.ui.form.TextArea(), { edge: 10 });
 * button.addListener("execute", () => win.open());
 * ```
 *
 * Like {@link qx.ui.root.Application}, this is a root widget with a
 * {@link qx.ui.layout.Canvas} layout, which cannot be changed. It is not added to
 * a parent. Popups, menus and tooltips of the children open in the native window
 * by themselves. A {@link qx.ui.window.Window} has to be added to the native
 * window to be shown there.
 *
 * Children can be added at any time. After the window has been closed, it can be
 * opened again with the same children. Call `destroy` to dispose of it.
 *
 * All native windows are closed when the main window is closed or reloaded.
 *
 * @ignore(qx.ui.popup)
 * @ignore(qx.ui.popup.Manager.*)
 * @ignore(qx.ui.menu)
 * @ignore(qx.ui.menu.Manager.*)
 * @ignore(qx.ui.tooltip)
 * @ignore(qx.ui.tooltip.Manager.*)
 */
qx.Class.define("qx.ui.window.NativeWindow", {
  extend: qx.ui.root.Abstract,

  /**
   * @param caption {String?} title of the window
   * @param icon {String?} resource ID or URL of the window's icon
   */
  construct(caption, icon) {
    super();

    this._setLayout(new qx.ui.layout.Canvas());
    qx.ui.core.queue.Layout.add(this);
    qx.ui.core.FocusHandler.getInstance().connectTo(this);
    this.getContentElement().disableScrolling();

    this.__onPageHideBound = () => this.__onPageHide();
    this.__onMainPageHideBound = () => this.__closeNative();

    // not visible until the native window is open
    this.exclude();

    if (caption != null) {
      this.setCaption(caption);
    }
    if (icon != null) {
      this.setIcon(icon);
    }
  },

  events: {
    /** Fired after the native window has been opened */
    open: "qx.event.type.Event",

    /**
     * Fired before {@link #close} closes the window. This can be prevented with
     * `preventDefault`. It is not fired if the user closes the native window,
     * because an application cannot prevent this.
     */
    beforeClose: "qx.event.type.Event",

    /**
     * Fired after the window has been closed by {@link #close} or by the user
     */
    close: "qx.event.type.Event"
  },

  properties: {
    /** Title of the native window */
    caption: {
      check: "String",
      init: "",
      event: "changeCaption",
      apply: "_applyCaption"
    },

    /** Resource ID or URL of the native window's icon */
    icon: {
      check: "String",
      init: null,
      nullable: true,
      event: "changeIcon",
      apply: "_applyIcon"
    },

    /**
     * Distance from the left edge of the screen in pixels, when the window is
     * opened. The browser chooses the position if this is `null`.
     */
    screenLeft: {
      check: "Integer",
      init: null,
      nullable: true
    },

    /**
     * Distance from the top edge of the screen in pixels, when the window is
     * opened. The browser chooses the position if this is `null`.
     */
    screenTop: {
      check: "Integer",
      init: null,
      nullable: true
    }
  },

  statics: {
    /** @type {Integer} width of the content if the property `width` is not set */
    DEFAULT_WIDTH: 640,

    /** @type {Integer} height of the content if the property `height` is not set */
    DEFAULT_HEIGHT: 480
  },

  members: {
    /** @type {Window?} the native window while it is open */
    __window: null,

    /** @type {Function?} */
    __onPageHideBound: null,

    /** @type {Function?} */
    __onMainPageHideBound: null,

    // overridden
    isNativeWindow() {
      return true;
    },

    /**
     * Returns the native window.
     *
     * @return {Window?} the window, or `null` if it is not open
     */
    getNativeWindow() {
      return this.__window;
    },

    /**
     * Whether the native window is open
     *
     * @return {Boolean} `true` if it is open
     */
    isOpen() {
      return !!this.__window;
    },

    /**
     * Opens the native window, or brings it to the front if it is open.
     *
     * Browsers only allow this as a reaction to a user action, for instance in a
     * listener for the event `execute` of a button.
     *
     * @return {Boolean} `false` if the browser has blocked the window
     */
    open() {
      if (this.isOpen()) {
        this.toFront();
        return true;
      }

      const win = window.open("", "", this.__getFeatures());
      if (!win) {
        this.warn("The browser has blocked the native window.");
        return false;
      }

      // Without a doctype, the document would be in quirks mode
      const doc = win.document;
      doc.open();
      doc.write("<!DOCTYPE html><html><head><meta charset='utf-8'></head><body></body></html>");
      doc.close();
      doc.documentElement.lang = document.documentElement.lang;
      for (const elem of [doc.documentElement, doc.body]) {
        Object.assign(elem.style, { overflow: "hidden", margin: "0", padding: "0", width: "100%", height: "100%" });
      }

      this.__window = win;
      this._applyCaption(this.getCaption());
      this._applyIcon(this.getIcon());

      qx.bom.Stylesheet.addDocument(doc);
      qx.bom.WindowRegistry.add(win);
      qx.event.Registration.addListener(win, "resize", this._onResize, this);
      win.addEventListener("pagehide", this.__onPageHideBound);
      window.addEventListener("pagehide", this.__onMainPageHideBound);

      const contentElement = this.getContentElement();
      contentElement._adoptInto(doc);
      doc.body.appendChild(contentElement.getDomElement());

      this.show();
      qx.ui.core.queue.Layout.add(this);
      qx.ui.core.queue.Manager.flush();
      this.activate();
      this.fireEvent("open");
      return true;
    },

    /**
     * Closes the native window, unless a listener for `beforeClose` prevents it.
     */
    close() {
      if (this.isOpen() && this.fireNonBubblingEvent("beforeClose", qx.event.type.Event, [false, true])) {
        this.__closeNative();
      }
    },

    /**
     * Brings the native window to the front. Browsers may ignore this.
     */
    toFront() {
      if (this.isOpen()) {
        this.__window.focus();
      }
    },

    /**
     * @return {String} the third parameter of `window.open`
     */
    __getFeatures() {
      const features = [
        "popup",
        `width=${this.getWidth() ?? this.constructor.DEFAULT_WIDTH}`,
        `height=${this.getHeight() ?? this.constructor.DEFAULT_HEIGHT}`
      ];
      if (this.getScreenLeft() !== null) {
        features.push(`left=${this.getScreenLeft()}`);
      }
      if (this.getScreenTop() !== null) {
        features.push(`top=${this.getScreenTop()}`);
      }
      return features.join(",");
    },

    /**
     * Closes the native window without asking.
     */
    __closeNative() {
      const win = this.__window;
      if (win) {
        this.__release();
        win.close();
      }
    },

    /**
     * Called when the document of the native window goes away. The user has
     * closed or reloaded it. A reload would leave an empty window, so that is
     * treated like closing.
     */
    __onPageHide() {
      this.__closeNative();
    },

    /**
     * Takes the widgets out of the native window, while its document still
     * exists.
     */
    __release() {
      const win = this.__window;

      if (qx.ui.popup && qx.ui.popup.Manager) {
        qx.ui.popup.Manager.getInstance().hideAll();
      }
      if (qx.ui.menu && qx.ui.menu.Manager) {
        qx.ui.menu.Manager.getInstance().hideAll();
      }

      const contentElement = this.getContentElement();
      contentElement._adoptInto(document);
      contentElement.getDomElement().remove();

      // Popups and menus belong to the application, and may be needed in another
      // window next time
      for (const child of [...this.getChildren()]) {
        const moved = child.moveToHomeWindow && child.moveToHomeWindow();
        if (moved && qx.ui.popup && qx.ui.popup.Popup && child instanceof qx.ui.popup.Popup) {
          child.exclude();
        }
      }

      window.removeEventListener("pagehide", this.__onMainPageHideBound);
      win.removeEventListener("pagehide", this.__onPageHideBound);
      qx.event.Registration.removeListener(win, "resize", this._onResize, this);
      qx.bom.WindowRegistry.remove(win);
      qx.bom.Stylesheet.removeDocument(win.document);
      // Not now, because an event of this window may be the reason for closing it
      const manager = qx.event.Registration.getManager(win);
      window.setTimeout(() => manager.dispose(), 0);

      this.__window = null;
      this.exclude();
      this.fireEvent("close");
    },

    // overridden
    _createContentElement() {
      const root = new qx.html.Root(document.createElement("div"));
      root.setStyles({
        position: "absolute",
        overflowX: "hidden",
        overflowY: "hidden"
      });
      root.connectObject(this);
      return root;
    },

    /**
     * Listener for the `resize` event of the native window
     */
    _onResize() {
      qx.ui.core.queue.Layout.add(this);
      if (qx.ui.popup && qx.ui.popup.Manager) {
        qx.ui.popup.Manager.getInstance().hideAll();
      }
      if (qx.ui.menu && qx.ui.menu.Manager) {
        qx.ui.menu.Manager.getInstance().hideAll();
      }
    },

    // overridden
    _computeSizeHint() {
      const width = this.isOpen()
        ? qx.bom.Viewport.getWidth(this.__window)
        : this.getWidth() ?? this.constructor.DEFAULT_WIDTH;
      const height = this.isOpen()
        ? qx.bom.Viewport.getHeight(this.__window)
        : this.getHeight() ?? this.constructor.DEFAULT_HEIGHT;
      return { minWidth: width, width, maxWidth: width, minHeight: height, height, maxHeight: height };
    },

    // overridden
    _applyDimension(value, old, name) {
      super._applyDimension(value, old, name);
      if (this.isOpen() && value !== null && (name === "width" || name === "height")) {
        const win = this.__window;
        win.resizeBy(
          name === "width" ? value - win.innerWidth : 0,
          name === "height" ? value - win.innerHeight : 0
        );
      }
    },

    // property apply
    _applyCaption(value) {
      if (this.isOpen()) {
        this.__window.document.title = value;
      }
    },

    // property apply
    _applyIcon(value) {
      if (!this.isOpen()) {
        return;
      }
      const doc = this.__window.document;
      doc.head.querySelector("link[rel=icon]")?.remove();
      if (value) {
        const link = doc.createElement("link");
        link.rel = "icon";
        link.href = new URL(
          qx.util.ResourceManager.getInstance().toUri(qx.util.AliasManager.getInstance().resolve(value)),
          document.baseURI
        ).href;
        doc.head.appendChild(link);
      }
    },

    // overridden
    destroy() {
      if (this.$$disposed) {
        return;
      }
      this.__closeNative();
      super.destroy();
    }
  },

  destruct() {
    this.__closeNative();
    qx.ui.core.FocusHandler.getInstance().removeRoot(this);
    this.__onPageHideBound = this.__onMainPageHideBound = null;
  }
});
