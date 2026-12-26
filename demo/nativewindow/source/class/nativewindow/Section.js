/**
 * One page of the demo: what it shows, what to try, the widgets to try it with,
 * and the essential code.
 */
qx.Class.define("nativewindow.Section", {
  type: "abstract",
  extend: qx.ui.container.Composite,

  /**
   * @param app {nativewindow.Application} the application
   */
  construct(app) {
    super(new qx.ui.layout.VBox(12));
    this.setPadding([5, 15]);

    const heading = new qx.ui.basic.Label(this._getTitle()).set({
      font: new qx.bom.Font(20, ["Source Sans Pro", "Helvetica", "Arial", "sans-serif"]).set({ bold: true })
    });
    this.add(heading);
    this.add(this.__createText(this._getDescription()));
    const hint = this._getHint();
    if (hint) {
      this.add(this.__createText(`<b>Try it:</b> ${hint}`));
    }
    const body = this._createBody(app);
    if (body) {
      this.add(body);
    }

    const code = this._getCode();
    if (code) {
      const text = new qx.ui.form.TextArea(code.join("\n")).set({
        readOnly: true,
        wrap: false,
        font: new qx.bom.Font(12, ["Menlo", "Consolas", "monospace"]),
        minHeight: 130
      });
      this.add(text, { flex: 1 });
    }

    const source = new qx.ui.form.Button("View the source of this section").set({ alignX: "left", allowGrowX: false });
    const file = this.classname.replaceAll(".", "/");
    source.addListener("execute", () => window.open(`${nativewindow.Section.SOURCE_URL}${file}.js`, "_blank"));
    this.add(source);
  },

  statics: {
    /** @type {String} where the source of the demo can be read */
    SOURCE_URL: "https://github.com/cboulanger/qooxdoo/blob/topic/native-windows-demo/demo/nativewindow/source/class/"
  },

  members: {
    /**
     * @return {String} the heading
     */
    _getTitle() {
      throw new Error("Abstract method");
    },

    /**
     * @return {String} what the section shows, as HTML
     */
    _getDescription() {
      throw new Error("Abstract method");
    },

    /**
     * @return {String?} what the reader can try, as HTML
     */
    _getHint() {
      return null;
    },

    /**
     * @return {String[]?} lines of the essential code
     */
    _getCode() {
      return null;
    },

    /**
     * Creates the widgets of the section.
     *
     * @param app {nativewindow.Application} the application
     * @return {qx.ui.core.Widget?} the widgets
     */
    _createBody(app) {
      return null;
    },

    /**
     * @param html {String} the text
     * @return {qx.ui.basic.Label} a label which wraps its lines
     */
    __createText(html) {
      return new qx.ui.basic.Label(html).set({ rich: true, wrap: true, allowGrowX: true, maxWidth: 720 });
    }
  }
});
