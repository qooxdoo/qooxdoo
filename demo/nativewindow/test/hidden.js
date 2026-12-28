/**
 * Measures timers and reaction times in a native window while the main window is
 * hidden, because another tab is in front of it. Browsers slow down hidden pages.
 *
 *     ../../bin/source/qx compile && node test/hidden.js
 *
 * Needs a display (e.g. `xvfb-run`), because headless windows are never hidden. This
 * is not part of `run.js`, because Playwright keeps all pages visible. It talks to the browser directly instead.
 */
const assert = require("assert");
const { spawn } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { setTimeout: sleep } = require("timers/promises");
const { chromium } = require("playwright");
const { startServer } = require("./server");

/** Calls a function until it returns a true value. */
async function until(fn) {
  for (let i = 0; i < 100; i++) {
    const result = await (async () => fn())().catch(() => null);
    if (result) {
      return result;
    }
    await sleep(100);
  }
  throw new Error(`Timeout: ${fn}`);
}

(async () => {
  const { server, url } = await startServer();
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "nativewindow-"));
  const browser = spawn(
    chromium.executablePath(),
    [
      "--no-sandbox",
      "--no-first-run",
      // With this feature, some installations of Chrome do not slow down a hidden window which has a visible native window
      "--disable-features=NoThrottlingVisibleAgent",
      "--remote-debugging-port=0",
      `--user-data-dir=${profile}`,
      url
    ],
    { stdio: "ignore" }
  );
  try {
    const port = await until(() => fs.readFileSync(path.join(profile, "DevToolsActivePort"), "utf8").split("\n")[0]);
    const target = await until(async () =>
      (await (await fetch(`http://localhost:${port}/json`)).json()).find(entry => entry.url === url)
    );
    const socket = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise(resolve => socket.addEventListener("open", resolve));
    let lastId = 0;
    const evaluate = fn =>
      new Promise((resolve, reject) => {
        const id = ++lastId;
        socket.addEventListener("message", function listener({ data }) {
          const message = JSON.parse(data);
          if (message.id === id) {
            socket.removeEventListener("message", listener);
            const { exceptionDetails, result } = message.result;
            exceptionDetails ? reject(new Error(JSON.stringify(exceptionDetails))) : resolve(result.value);
          }
        });
        const params = { expression: `(${fn})()`, awaitPromise: true, returnByValue: true, userGesture: true };
        socket.send(JSON.stringify({ id, method: "Runtime.evaluate", params }));
      });

    await until(() => evaluate(() => !!window.qx?.core?.Init?.getApplication?.()?.getQxObject("log")?.getBounds()));
    assert(await evaluate(() => qx.core.Init.getApplication().getQxObject("widgets").open()));
    // a new tab hides the main window
    await evaluate(() => {
      window.open("about:blank");
    });
    await until(() => evaluate(() => document.hidden));
    assert.strictEqual(
      await evaluate(() => qx.core.Init.getApplication().getQxObject("widgets").getNativeWindow().document.hidden),
      false
    );

    const result = await evaluate(async () => {
      const measure = async start => {
        const begin = performance.now();
        for (let i = 0; i < 6; i++) {
          await new Promise(resolve => start(resolve));
        }
        return Math.round(performance.now() - begin);
      };
      return {
        native: await measure(resolve => window.setTimeout(resolve, 20)),
        registry: await measure(resolve => qx.bom.WindowRegistry.setTimeout(resolve, 20)),
        qxTimer: await measure(resolve => qx.event.Timer.once(resolve, null, 20)),
        animationFrame: await measure(resolve => qx.bom.AnimationFrame.request(resolve))
      };
    });
    console.log("Milliseconds for six timers of 20 ms (or six animation frames) in a row:", result);
    assert(result.native > 1000, "The browser does not slow down the main window, so this test shows nothing");
    assert(result.registry < 600 && result.qxTimer < 600 && result.animationFrame < 600);
  } finally {
    browser.kill();
    server.close();
  }
})().catch(error => {
  console.error(error);
  process.exit(1);
});
