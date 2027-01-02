/**
 * A guided demo of native browser windows which belong to one application. Each
 * section on the left is a class in `nativewindow.section`.
 *
 * @asset(qx/icon/Tango/16/apps/*)
 * @asset(qx/icon/Tango/16/actions/*)
 */
qx.Class.define("nativewindow.Application", {
  extend: qx.application.Standalone,

  members: {
    /** @type {qx.ui.form.List} log of the events from all windows */
    __log: null,

    /** @type {qx.ui.command.Command} works in every window */
    __saveCommand: null,

    /** @type {Map<String, qx.ui.form.ListItem>} the entries of the section list */
    __entries: null,

    /** @type {qx.ui.form.List} the section list */
    __menu: null,

    // overridden
    main() {
      super.main();

      this.__saveCommand = new qx.ui.command.Command("Ctrl+S");
      this.__saveCommand.addListener("execute", () => this.log("command: save"));

      this.__log = new qx.ui.form.List().set({ height: 110 });
      this.own(this.__log, "log");

      this.__menu = new qx.ui.form.List().set({ width: 170 });
      this.__entries = new Map();
      const stack = new qx.ui.container.Stack();
      const sections = [
        ["introduction", "Introduction", new nativewindow.section.Introduction(this)],
        ["basics", "Basics", new nativewindow.section.Basics(this)],
        ["data", "Shared data", new nativewindow.section.SharedData(this)],
        ["moving", "Moving widgets", new nativewindow.section.MovingWidgets(this)],
        ["detachable", "Detachable window", new nativewindow.section.Detachable(this)],
        ["widgets", "Widgets", new nativewindow.section.Widgets(this)]
      ];
      const pages = new Map();
      const names = new Map();
      sections.forEach(section => {
        const name = section[0];
        const page = new qx.ui.container.Scroll(section[2]);
        stack.add(page);
        const entry = new qx.ui.form.ListItem(section[1]);
        this.__menu.add(entry);
        this.__entries.set(name, entry);
        pages.set(entry, page);
        names.set(entry, name);
        this.own(entry, `section-${name}`);
      });
      this.__menu.addListener("changeSelection", e => {
        const entry = e.getData()[0];
        stack.setSelection([pages.get(entry)]);
        // so that a link can point to a section
        window.history.replaceState(null, "", `#${names.get(entry)}`);
      });
      const fromUrl = this.__entries.get(window.location.hash.slice(1));
      if (fromUrl) {
        this.__menu.setSelection([fromUrl]);
      }

      const layout = new qx.ui.layout.Grid(10, 10);
      layout.setColumnFlex(1, 1);
      layout.setRowFlex(0, 1);
      const page = new qx.ui.container.Composite(layout).set({ padding: 10 });
      page.add(this.__menu, { row: 0, column: 0 });
      page.add(stack, { row: 0, column: 1 });
      page.add(this.__log, { row: 1, column: 0, colSpan: 2 });
      this.getRoot().add(page, { edge: 0 });
    },

    /**
     * Gives an object an ID, e.g. `application/open`.
     *
     * @param object {qx.core.Object} the object
     * @param id {String} its ID
     */
    own(object, id) {
      object.setQxObjectId(id);
      this.addOwnedQxObject(object);
    },

    /**
     * Adds a line to the log in the main window.
     *
     * @param text {String} the text
     */
    log(text) {
      this.__log.add(new qx.ui.form.ListItem(text));
      this.__log.scrollChildIntoView(this.__log.getChildren().at(-1));
    },

    /**
     * @return {qx.ui.command.Command} the command for Ctrl+S
     */
    getSaveCommand() {
      return this.__saveCommand;
    }
  }
});
