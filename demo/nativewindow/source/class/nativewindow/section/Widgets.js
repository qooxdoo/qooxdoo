/**
 * A window with all kinds of widgets which open popups or need input.
 */
qx.Class.define("nativewindow.section.Widgets", {
  extend: nativewindow.Section,

  members: {
    // overridden
    _getTitle() {
      return "Widgets";
    },

    // overridden
    _getDescription() {
      return "Popups, menus and tooltips open by themselves in the window of the widget to which they belong. Focus, keyboard shortcuts, drag &amp; drop and the table work there too.";
    },

    // overridden
    _getHint() {
      return "Open the window, then try the select box, the menu and Ctrl+S, the modal window, dragging an item from one list to the other, and editing a table cell.";
    },

    // overridden
    _getCode() {
      return [
        'const win = new qx.ui.window.NativeWindow("Widgets").set({ width: 640, height: 480 });',
        "win.add(selectBox, { left: 15, top: 15 });   // its popup opens in this window",
        "",
        "// a qooxdoo window has to be added to the native window explicitly",
        "const dialog = new qx.ui.window.Window(\"Modal window\").set({ modal: true });",
        "win.add(dialog);"
      ];
    },

    // overridden
    _createBody(app) {
      const win = this.__createWidgetsWindow(app);
      const open = new qx.ui.form.Button("Open a window with many widgets").set({ alignX: "left" });
      open.addListener("execute", () => {
        if (!win.open()) {
          app.log("the browser has blocked the window");
        }
      });
      app.own(open, "openWidgets");
      app.own(win, "widgets");
      return open;
    },

    /**
     * Creates a window with widgets which need popups, menus, focus, drag & drop
     * and so on.
     *
     * @param app {nativewindow.Application} the application
     * @return {qx.ui.window.NativeWindow} the window
     */
    __createWidgetsWindow(app) {
      const win = new qx.ui.window.NativeWindow("Widgets").set({ width: 640, height: 480 });
      const add = (id, widget) => {
        widget.setQxObjectId(id);
        win.addOwnedQxObject(widget);
        return widget;
      };

      const selectBox = add("selectBox", new qx.ui.form.SelectBox());
      ["Book", "Article", "Thesis"].forEach(label => selectBox.add(new qx.ui.form.ListItem(label)));
      selectBox.addListener("changeSelection", e => app.log(`select box: ${e.getData()[0].getLabel()}`));

      const comboBox = add("comboBox", new qx.ui.form.ComboBox());
      ["English", "German", "French"].forEach(label => comboBox.add(new qx.ui.form.ListItem(label)));
      comboBox.addListener("changeValue", e => app.log(`combo box: ${e.getData()}`));

      const dateField = add("dateField", new qx.ui.form.DateField());

      const menu = add("menu", new qx.ui.menu.Menu());
      const saveButton = add("menuSave", new qx.ui.menu.Button("Save", null, app.getSaveCommand()));
      const subMenu = new qx.ui.menu.Menu();
      const subButton = add("menuSub", new qx.ui.menu.Button("As PDF"));
      subButton.addListener("execute", () => app.log("menu: PDF"));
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
        app.log("dropped");
      });

      const tableModel = new qx.ui.table.model.Simple();
      tableModel.setColumns(["Title", "Year"]);
      tableModel.setData(Array.from({ length: 200 }, (_, i) => [`Row ${i + 1}`, 1800 + i]));
      tableModel.setColumnEditable(0, true);
      const table = add("table", new qx.ui.table.Table(tableModel));
      table.addListener("cellTap", e => app.log(`table: row ${e.getRow() + 1}`));
      table.addListener("dataEdited", e => app.log(`table: edited ${e.getData().value}`));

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
