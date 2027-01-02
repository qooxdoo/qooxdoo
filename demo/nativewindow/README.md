# Native windows

A guided demo of native browser windows, one section for each feature, see
[Native Window](../../docs/desktop/widget/nativewindow.md) and
[Detachable Window](../../docs/desktop/widget/detachablewindow.md).

```bash
cd ../.. && npm ci && ./bootstrap-compiler   # once
cd demo/nativewindow
../../bin/source/qx serve                    # then open http://localhost:8080/nativewindow/
```

Tests with real windows, which CI runs too. They need the npm package `playwright` and its browsers:

```bash
../../bin/source/qx compile
node test/run.js      # mouse and keyboard input, in Firefox with --browser=firefox
node test/hidden.js   # timers while the main window is hidden, needs a display
```
