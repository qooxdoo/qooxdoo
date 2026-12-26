# Native Window

A `qx.ui.window.NativeWindow` is a separate browser window which is a part of the
application, for example to use a second screen. It does not load the application
again: the code, the theme and all objects stay in the main window, and only the
DOM elements of the child widgets are in the document of the native window.

> This is a prototype. It has been tested with Chromium and Firefox, but not with
> Safari. In Firefox, listeners for `keypress` do not get keys such as arrows and
> Escape. This is so in all windows of qooxdoo applications, not only in native ones.

## Example

```javascript
const win = new qx.ui.window.NativeWindow("Details").set({ width: 500, height: 400 });
win.add(new qx.ui.form.TextArea(), { edge: 10 });
button.addListener("execute", () => win.open());
```

The application in `demo/nativewindow` shows data binding between windows, a panel
which moves to its own window and back, a detachable window, and a window with many
kinds of widgets.

## Features

- It is a root widget with a `Canvas` layout, like `qx.ui.root.Application`.
- Children can be bound to the same models as widgets in the main window.
- A widget moves to another window if it is added to a parent there. It keeps its
  state, its listeners and its bindings.
- Popups, menus and tooltips appear in the window of the widget they belong to.
  A `qx.ui.window.Window` must be added to the native window explicitly.
- With the mixin `qx.ui.window.MDetachable`, the user can move the content of a
  `qx.ui.window.Window` to a native window and back, see
  [Detachable Window](detachablewindow.md).
- Commands with keyboard shortcuts work in all windows.
- A closed window can be opened again with the same children.
- All native windows are closed with the main window.

## Limits

- Browsers only open windows as a reaction to a user action. `open()` returns
  `false` if the window was blocked.
- The user can always close the window. `beforeClose` is only fired for `close()`.
- Drag & drop works within a native window, but not from one window to another.
- Iframes reload when they move to another window. This is how browsers work.
- Reloading a native window closes it.
- Stylesheets are copied to the native window. Later changes are copied only if
  they are made with `qx.bom.Stylesheet`. Those that the page may not read, such as
  the ones of browser extensions in Firefox, are left out.
- Code which uses the global `document` or `window` itself always gets those of the
  main window. Use `qx.dom.Node.getDocument(element)` for the document of an
  element, and `qx.bom.WindowRegistry.observe()` to do something for every window.

## How it works

qooxdoo already has one `qx.event.Manager` per window, so most events of elements
in another document worked before. These parts were tied to the main document:

| Part | Before | Now |
| --- | --- | --- |
| Gestures (`tap`, and with it `execute`) | the handler was created for the main document only | created for each window |
| Stylesheets | only in the main document, so there were no borders, gradients or web fonts | `qx.bom.Stylesheet` keeps copies in all documents |
| Popups, menus, tooltips | always added to the application's root | added to the root of the widget to which they belong |
| Closing popups and menus by a click elsewhere, keys in menus, shortcuts | listeners on the main document | listeners on each document |
| Focus and mouse capture of elements which are removed | main window only | all windows |
| Drag & drop | drag events looked up the handler of the main window | handler of the window of the widget |
| Moving a rendered element between documents | listeners stayed registered with the old window, whose event manager ends when it is closed | `qx.html.Node` moves them |
| Timers and animation frames | slowed down or stopped while the main window is hidden | run in a visible window |

`qx.bom.WindowRegistry` knows all windows. In `demo/nativewindow/test/hidden.js`,
six timers of 20 ms in a row take almost 6 seconds with `window.setTimeout` while
the main window is hidden, and about 0.1 seconds with the registry. `qx.event.Timer`,
the layout queues and `qx.bom.AnimationFrame` use it.
