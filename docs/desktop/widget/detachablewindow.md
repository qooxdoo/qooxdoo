# Detachable Window

The mixin `qx.ui.window.MDetachable` gives a [Window](window.md) an additional
button in the caption bar, which opens the content in a
[Native Window](nativewindow.md). The window itself is hidden meanwhile.

> This is a prototype. It has been tested with Chromium and Firefox, but not with
> Safari. In Firefox, listeners for `keypress` do not get keys such as arrows and
> Escape. This is so in all windows of qooxdoo applications, not only in native ones.

## Example

```javascript
qx.Class.define("myapp.NotesWindow", {
  extend: qx.ui.window.Window,
  include: qx.ui.window.MDetachable
});

const win = new myapp.NotesWindow("Notes").set({ width: 400, height: 300 });
win.setLayout(new qx.ui.layout.Grow());
win.add(new qx.ui.form.TextArea());
win.open();
```

The application in `demo/nativewindow` contains such a window.

## Features

- The content is the pane, with its layout and children, and the status bar. It
  keeps its state, its listeners and its bindings.
- The native window opens where the content was, with the same size, caption and
  icon.
- When the user closes the native window, the content returns to the window. So
  nothing is lost, and `beforeClose` can still prevent closing.
- Children can be added and removed in both states. `open()` brings the native
  window to the front if the content is there, and `close()` closes both.
- A modal window stays modal: while it is detached, it blocks the window from which
  it came, but not the other windows in it.
- Listeners for keys on the window work in both states.
- `detach()` and `attach()` do the same as the user, with the events
  `beforeDetach`, `detach` and `attach`.
- `showDetach` hides the button, and `allowDetach` disables it, like
  `showMaximize` and `allowMaximize`.

## Where to include it

Include the mixin in a subclass of `qx.ui.window.Window`. It changes methods such as
`open()` and `close()`. The class can override them again, and call the version of
the mixin with `super`.

Including it in `qx.ui.window.Window` itself does not work, because the methods of a
class take precedence over those of its mixins.

## Limits

- The limits of the native window apply. `detach()` returns `false` if the browser
  has blocked it, and the content stays in the window.
- While it is detached, `isVisible()` returns `false` and `getMode()` returns
  `"detached"`.
- Events of the content, except for keys, do not bubble to the window while it is
  detached. Add listeners for them to `getChildrenContainer()`.
- A theme of your own needs an entry for `window/detach-button`, unless it extends
  the appearance of one of qooxdoo's themes.
