/**
 * Shows native browser windows which belong to one application: they share the
 * model with the main window, contain any kind of widget, and exchange widgets
 * with the main window.
 *
 * @asset(qx/icon/Tango/16/apps/*)
 * @asset(qx/icon/Tango/16/actions/*)
 */
qx.Class.define("nativewindow.Application", {
  extend: qx.application.Standalone,

  members: {
    /** @type {qx.ui.form.List} log of the events from all windows */
    __log: null,

    /** @type {qx.data.Array} the items which both windows show */
    __items: null,

    /** @type {qx.ui.command.Command} works in every window */
    __saveCommand: null,

    // overridden
    main() {
      super.main();

      this.__items = qx.data.marshal.Json.createModel([
        { title: "The Structure of Scientific Revolutions", author: "Kuhn", year: 1962 },
        { title: "The Name of the Rose", author: "Eco", year: 1980 },
        { title: "Orientalism", author: "Said", year: 1978 }
      ]);

      this.__saveCommand = new qx.ui.command.Command("Ctrl+S");
      this.__saveCommand.addListener("execute", () => this.log("command: save"));

      const layout = new qx.ui.layout.Grid(20, 10);
      layout.setColumnFlex(0, 1);
      layout.setColumnFlex(1, 1);
      layout.setRowFlex(2, 1);
      const page = new qx.ui.container.Composite(layout).set({ padding: 20 });
      this.getRoot().add(page, { edge: 0 });

      const list = new qx.ui.form.List().set({ height: 100 });
      this._own(list, "list");
      page.add(list, { row: 1, column: 0 });
      const listController = new qx.data.controller.List(this.__items, list, "title");

      const details = this.__createDetailsWindow(listController);
      const open = new qx.ui.form.Button("Open the details in a window");
      open.addListener("execute", () => {
        if (!details.open()) {
          this.log("the browser has blocked the window");
        }
      });
      this._own(open, "open");
      this._own(details, "details");

      const widgets = this.__createWidgetsWindow();
      const openWidgets = new qx.ui.form.Button("Open a window with many widgets");
      openWidgets.addListener("execute", () => widgets.open());
      this._own(openWidgets, "openWidgets");
      this._own(widgets, "widgets");

      const buttons = new qx.ui.container.Composite(new qx.ui.layout.HBox(10));
      buttons.add(open);
      buttons.add(openWidgets);
      buttons.add(this.__createDetachableWindow());
      page.add(buttons, { row: 0, column: 0, colSpan: 2 });

      page.add(this.__createDetachablePanel(), { row: 1, column: 1 });

      this.__log = new qx.ui.form.List();
      this._own(this.__log, "log");
      page.add(this.__log, { row: 2, column: 0, colSpan: 2 });
    },

    /**
     * Gives an object an ID, e.g. `application/open`.
     *
     * @param object {qx.core.Object} the object
     * @param id {String} its ID
     */
    _own(object, id) {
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
     * Creates a window with a form for the item selected in the main window.
     *
     * @param listController {qx.data.controller.List} controller of the list
     * @return {qx.ui.window.NativeWindow} the window
     */
    __createDetailsWindow(listController) {
      const win = new qx.ui.window.NativeWindow("Details", "icon/16/apps/utilities-text-editor.png").set({
        width: 420,
        height: 260
      });
      win.addListener("open", () => this.log("details: opened"));
      win.addListener("close", () => this.log("details: closed"));

      const form = new qx.ui.form.Form();
      const fields = {
        title: new qx.ui.form.TextField(),
        author: new qx.ui.form.TextField(),
        year: new qx.ui.form.Spinner(0, 0, 3000)
      };
      for (const name in fields) {
        form.add(fields[name], name[0].toUpperCase() + name.slice(1), null, name);
        fields[name].setQxObjectId(name);
        win.addOwnedQxObject(fields[name]);
      }
      fields.title.set({ liveUpdate: true, minWidth: 260 });

      const formController = new qx.data.controller.Object();
      formController.addTarget(fields.title, "value", "title", true);
      formController.addTarget(fields.author, "value", "author", true);
      formController.addTarget(fields.year, "value", "year", true);
      listController.getSelection().addListener("change", () => {
        formController.setModel(listController.getSelection().getItem(0) || null);
      });
      listController.getSelection().push(this.__items.getItem(0));

      const close = new qx.ui.form.Button("Close");
      close.addListener("execute", () => win.close());
      close.setQxObjectId("close");
      win.addOwnedQxObject(close);
      form.addButton(close);

      win.add(new qx.ui.form.renderer.Single(form), { edge: 20 });
      return win;
    },

    /**
     * Creates a panel which can move to its own window and back.
     *
     * @return {qx.ui.container.Composite} the place of the panel
     */
    __createDetachablePanel() {
      const place = new qx.ui.container.Composite(new qx.ui.layout.Grow());
      const panel = new qx.ui.container.Composite(new qx.ui.layout.VBox(5));
      const win = new qx.ui.window.NativeWindow("Notes").set({ width: 360, height: 220 });

      const text = new qx.ui.form.TextArea("These notes can move to their own window and back.");
      const toggle = new qx.ui.form.ToggleButton("Detach");
      panel.add(text, { flex: 1 });
      panel.add(toggle);
      place.add(panel);

      toggle.addListener("changeValue", e => {
        if (!e.getData()) {
          win.close();
        } else if (win.open()) {
          win.add(panel, { edge: 10 });
          toggle.setLabel("Attach");
        } else {
          toggle.setValue(false);
        }
      });
      win.addListener("close", () => {
        place.add(panel);
        toggle.set({ label: "Detach", value: false });
      });

      this._own(win, "notes");
      this._own(text, "notesText");
      this._own(toggle, "notesToggle");
      return place;
    },

    /**
     * Creates a qooxdoo window with a button which opens its content in a native
     * window.
     *
     * @return {qx.ui.form.Button} the button which opens the window
     */
    __createDetachableWindow() {
      const win = new qx.ui.window.DetachableWindow("Letter", "icon/16/apps/utilities-text-editor.png").set({
        width: 380,
        height: 260,
        showStatusbar: true,
        status: "Not saved"
      });
      win.setLayout(new qx.ui.layout.VBox(10));
      for (const type of ["detach", "attach", "close"]) {
        win.addListener(type, () => this.log(`letter: ${type}`));
      }
      win.addListener("beforeClose", e => {
        if (win.getStatus() === "Not saved") {
          this.log("letter: save it first");
          e.preventDefault();
        }
      });

      const text = new qx.ui.form.TextArea("Dear reader,");
      const language = new qx.ui.form.SelectBox();
      ["English", "German"].forEach(label => language.add(new qx.ui.form.ListItem(label)));
      const save = new qx.ui.form.Button("Save");
      save.addListener("execute", () => win.setStatus("Saved"));
      const close = new qx.ui.form.Button("Close");
      close.addListener("execute", () => win.close());
      const buttons = new qx.ui.container.Composite(new qx.ui.layout.HBox(10));
      buttons.add(language, { flex: 1 });
      buttons.add(save);
      buttons.add(close);
      win.add(text, { flex: 1 });
      win.add(buttons);

      const open = new qx.ui.form.Button("Open a detachable window");
      open.addListener("execute", () => {
        if (!win.isDetached() && !win.isVisible()) {
          win.moveTo(60, 120);
        }
        win.open();
      });
      this._own(open, "openLetter");
      this._own(win, "letter");
      for (const [id, widget] of Object.entries({ text, language, save, close })) {
        widget.setQxObjectId(id);
        win.addOwnedQxObject(widget);
      }
      return open;
    },

    /**
     * Creates a window with widgets which need popups, menus, focus, drag & drop
     * and so on.
     *
     * @return {qx.ui.window.NativeWindow} the window
     */
    __createWidgetsWindow() {
      const win = new qx.ui.window.NativeWindow("Widgets").set({ width: 640, height: 480 });
      const add = (id, widget) => {
        widget.setQxObjectId(id);
        win.addOwnedQxObject(widget);
        return widget;
      };

      const selectBox = add("selectBox", new qx.ui.form.SelectBox());
      ["Book", "Article", "Thesis"].forEach(label => selectBox.add(new qx.ui.form.ListItem(label)));
      selectBox.addListener("changeSelection", e => this.log(`select box: ${e.getData()[0].getLabel()}`));

      const comboBox = add("comboBox", new qx.ui.form.ComboBox());
      ["English", "German", "French"].forEach(label => comboBox.add(new qx.ui.form.ListItem(label)));
      comboBox.addListener("changeValue", e => this.log(`combo box: ${e.getData()}`));

      const dateField = add("dateField", new qx.ui.form.DateField());

      const menu = add("menu", new qx.ui.menu.Menu());
      const saveButton = add("menuSave", new qx.ui.menu.Button("Save", null, this.__saveCommand));
      const subMenu = new qx.ui.menu.Menu();
      const subButton = add("menuSub", new qx.ui.menu.Button("As PDF"));
      subButton.addListener("execute", () => this.log("menu: PDF"));
      subMenu.add(subButton);
      menu.add(saveButton);
      menu.add(add("menuExport", new qx.ui.menu.Button("Export", null, null, subMenu)));
      const menuButton = add("menuButton", new qx.ui.form.MenuButton("Menu", null, menu));

      const tooltip = add("tooltip", new qx.ui.form.Button("Tooltip"));
      tooltip.setToolTipText("This tooltip is in the native window.");

      const dialog = add("dialog", new qx.ui.window.Window("Modal window"));
      dialog.set({ modal: true, width: 220, height: 120, showMinimize: false, showMaximize: false, showClose: false });
      dialog.setLayout(new qx.ui.layout.Canvas());
      const ok = add("dialogOk", new qx.ui.form.Button("OK"));
      ok.addListener("execute", () => dialog.close());
      dialog.add(ok, { right: 10, bottom: 10 });
      win.add(dialog);
      const openDialog = add("openDialog", new qx.ui.form.Button("Modal window"));
      openDialog.addListener("execute", () => {
        dialog.center();
        dialog.open();
      });

      const source = add("dragSource", new qx.ui.form.List());
      ["One", "Two", "Three"].forEach(label => source.add(new qx.ui.form.ListItem(label)));
      source.set({ draggable: true, height: 90 });
      source.addListener("dragstart", e => {
        if (source.isSelectionEmpty()) {
          e.preventDefault();
          return;
        }
        e.addAction("move");
        e.addType("items");
      });
      source.addListener("droprequest", e => e.addData("items", source.getSelection()));
      const target = add("dropTarget", new qx.ui.form.List().set({ droppable: true, height: 90 }));
      target.addListener("drop", e => {
        e.getData("items").forEach(item => target.add(item));
        this.log("dropped");
      });

      const tableModel = new qx.ui.table.model.Simple();
      tableModel.setColumns(["Title", "Year"]);
      tableModel.setData(Array.from({ length: 200 }, (_, i) => [`Row ${i + 1}`, 1800 + i]));
      tableModel.setColumnEditable(0, true);
      const table = add("table", new qx.ui.table.Table(tableModel));
      table.addListener("cellTap", e => this.log(`table: row ${e.getRow() + 1}`));
      table.addListener("dataEdited", e => this.log(`table: edited ${e.getData().value}`));

      const row = (...widgets) => {
        const box = new qx.ui.container.Composite(new qx.ui.layout.HBox(10));
        widgets.forEach(widget => box.add(widget, { flex: 1 }));
        return box;
      };
      const page = new qx.ui.container.Composite(new qx.ui.layout.VBox(10));
      page.add(row(selectBox, comboBox, dateField));
      page.add(row(menuButton, tooltip, openDialog));
      page.add(row(source, target));
      page.add(table, { flex: 1 });
      win.add(page, { edge: 15 });
      return win;
    }
  }
});
