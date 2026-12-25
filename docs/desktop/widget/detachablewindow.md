# Detachable Window

A `qx.ui.window.DetachableWindow` is a [Window](window.md) with an additional
button in the caption bar, which opens the content in a
[Native Window](nativewindow.md). The window itself is hidden meanwhile.

> This is a prototype. It has been tested with Chromium only.

## Example

```javascript
const win = new qx.ui.window.DetachableWindow("Notes").set({ width: 400, height: 300 });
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

## Limits

- The limits of the native window apply. `detach()` returns `false` if the browser
  has blocked it, and the content stays in the window.
- While it is detached, `isVisible()` returns `false` and `getMode()` returns
  `"detached"`.
- Events of the content, except for keys, do not bubble to the window while it is
  detached. Add listeners for them to `getChildrenContainer()`.
- A theme of your own needs an entry for `window/detach-button`, unless it extends
  the appearance of one of qooxdoo's themes.
