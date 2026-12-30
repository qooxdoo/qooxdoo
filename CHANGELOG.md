# Upcoming

## Breaking changes

- The compiler now needs Node.js 20.11 or newer.
- qx lint accepts only @qooxdoo/qx, @qooxdoo/qx/browser, and @qooxdoo/jsdoc-disable
in eslintConfig.extends, and --use-eslintrc is gone

- (>=v8.0.0) Setting model data for a `qx.ui.table.Table` when the table is still editing will
now raise an error as this could have lead to an invalid edit. To prevent any errors, ensure
that the table edits are completed or cancelled before refreshing table model data.

- A `Date` in the params of a JSON-RPC request is now sent as an ISO 8601 string such as
`"2024-01-02T03:04:05.678Z"`, where it used to be sent as `Date#toString()`
(`"Tue Jan 02 2024 03:04:05 GMT+0000 (…)"`, without milliseconds). A server which parsed
the old format has to accept the ISO format. (#10900)

## Bugfixes

- A font icon in `qx.ui.basic.Image` no longer moves out of place when its padding changes
after it was rendered, for example when switching between a light and a dark theme.

- `qx.util.Serializer.toJson` wrote invalid JSON for a string with a control character other than
  `\b`, `\t`, `\n`, `\f` and `\r` (for example U+001C), and for an object key or a regular
  expression containing `"` or `\`, so a strict JSON parser rejected the result. These characters
  are now escaped.

- With the Simple and Indigo themes, opening a date chooser or the popup of a
date field logged `Error in the 'Appearance' queue: ... Error in property
textColor of class qx.ui.basic.Label in method setThemedTextColor with incoming
value 'datechooser-background': Is invalid!`, and the calendar and other widgets
shown at the same time stayed unstyled. Both themes show the date chooser as before again;
IndigoDark keeps its readable week day header and week numbers.

- `qx.ui.core.MPlacement#placeToWidget` with `liveupdate` no longer throws on every
`qx.event.Idle` tick when the target widget is disposed before the placing widget
disappears (e.g. a popup left open while its target's window is closed). The
live-update loop now stops and releases its idle listener when the target is disposed.

- Disposing a table model right after `destroy()` of its table could throw
`TypeError: Cannot read properties of null (reading '0')` a moment later
(Firefox: `can't access property 0, ... is null`). The table now ignores the
late column update when its model is already disposed.
- Pressing Enter in a table cell that is edited with a checkbox now ends the
edit and saves the value, as Enter does in every other table cell editor.
Before, Enter only toggled the checkbox and the edit stayed open. Space still
toggles the checkbox, and checkboxes outside tables are not affected.
- JSON-RPC requests are now serialized with `JSON.stringify`, so a request body which used
to be invalid JSON is now valid: strings containing control characters and object keys
containing `"` or `\` are escaped, and `NaN` and `Infinity` are sent as `null` rather than
as bare tokens a server cannot parse. Other payloads are sent exactly as before. (#10900)
- A transport failure of a `qx.io.jsonrpc.Client` with
`qx.io.jsonrpc.forwardTransportPromiseRejectionToRequest` on used to reject every request the
client still had in flight rather than those of the message which failed, and the next failure
then never settled its own request at all. A failure now rejects the requests of the failed
message, each of them exactly once. (#10890)
- `qx.io.jsonrpc.Client` no longer keeps itself alive through its transport: the "message"
listener it registers there is removed when the client is disposed, so a client created per
request is collected instead of leaking for the life of the page. Disposing a client now also
rejects the requests it still has in flight with `qx.io.exception.Cancel`, whose callers used
to await a response which could no longer be delivered, and a request which failed at the
transport is released from the pending map, so a late response to it is reported as a
`DUPLICATE_ID` transport error rather than resolving it. (#10889)
- Unit tests that return a promise, such as `async` test methods compiled for
older browsers, were reported as passed at once: a failed assertion after an
`await` or a rejected promise did not show up. The test runner now waits for
the promise of a test, `setUp` and `tearDown` (at most as long as `wait()`),
and reports a rejection or a timeout as a failed test.

- After a test's `wait()` had timed out, a late `resume()` was reported as a
second failure, "resume() called before wait()", and a late
`resumeHandler()` could end the next test early. Such late calls are now
ignored with a warning.
- When `compile.json` sets `serve.listenPort`, `qx serve` and `qx test` ignored
`-p 9000`, `-p9000` and `--listen-port=9000` and still reported
`Web server started, please browse to http://localhost:<port from compile.json>`.
Only `--listen-port 9000` worked. Every spelling of the option now takes precedence
over `compile.json`.
- `qx lint` linted nothing when the compiler was installed outside the project, for
example globally, and failed with `All files matched by '…/source/class/**/*.js'
are ignored`. `--format=checkstyle` failed with `The checkstyle formatter is no longer
part of core ESLint`. Both work again. (#10989)
- `qx lint --format=unix` failed with `The unix formatter is no longer part of core
ESLint`, and so did `compact`, `junit`, `tap`, `visualstudio` and `jslint-xml`.
These formats work again.
- With more than 150 problems and no `--format`, `qx lint` announced `switching to
"compact" style report` but kept the slow default report; it now writes the compact report.

# v7.0.0

## Breaking changes

- The `qx.library` config setting is no longer used by the
compiler. If you want to override the path to the framework
source, add the path to `compile.json`'s `libraries` array.

- `qx.ui.form.Slider` now works correctly in vertical orientation.
The maximum value is at the top of the slider and the minimal value
at the bottom. Before that, the 2 values were reversed 

- all flash supporting classes are removed - flash is dead since January 2020.

- `qx.ui.command.Group` fixed a bug where new `qx.ui.command.Command` added was
not set the `active` status of the group, thus staying active even if the group
was inactive.

- `qx.theme.tangible` fixed typo `focussed` -> `focused`. If inheriting from 
the theme make sure to update colors to `primary-focused` or `error-focused`.

## Deprecations:

- `qx package migrate` has been deprecated in favor of `qx migrate` 

# v6.0.0

## New Compiler

- New Javascript-based compiler: Previous versions of Qooxdoo used
a Python v2 based tool called the Generator (./generate.py); the
generator is still supported in Qooxdoo v6 but is deprecated and
will be removed completely for Qooxdoo v7. Legacy documentation can
be found here: https://archive.qooxdoo.org/5.0.2/ . To migrate, see
https://qooxdoo.org/documentation/#/development/compiler/migration .

## Breaking changes

- `qx.ui.core.scroll.AbstractScrollArea`: The width and height are now fixed. 
    To reenable dynamic growing, the width or height can be set to null. 

- `qx.bom.Cookie`: Previous versions of qooxoo use `escape()` and `unescape()`
functions. Since those functions are deprecated, then now qooxdoo use
`encodeURIComponent()` and `decodeURIComponent()` functions. This may
break some cookies. There are no issues with special characters like
`~!@#$%^&*(){}[]=:/,;?+\'"\\` but some unicode characters like `äëíöü`
(etc) are encoded different by `escape()` and `encodeURIComponent()`,
so you must take care of this change if you use unicode characters.
Also, by default cookies are created with `SameSite=Strict`, whereas
previously they were created without `SameSite` unless you specified
it explicitly; recent browsers block cookies without `SameSite`, so
in most cases this will save you from having to make changes to your
code.

- `qx.bom.client.Css`: Removed obsolete IE-Feature check
methods `getFilterGradient` and `getFilterTextShadow`. If used
in production code, consider them as being a `false` value.

- `qx.core.Environment`: Removed obsolete IE-Feature keys
`"css.gradient.filter"` and `"css.textShadow.filter"`. If used
in production code, consider them as being a `false` value.

- `qx.ui.splitpane.Splitter`: New Property `knobVisible` toggles

visibility of the splitter's button. Property `visible` toggles
visibility of the whole splitte widget (no change from v5.0.x).

- `qx.ui.table.cellrenderer.AbstractImage`: change vertical alignment from top to middle.

- `qx.ui.basic.Image` adds a new scaling feature to preserve the size ratio of the image (ie scaling without stretching); if you enable scaling, the ratio is now preserved by default - if you actually want to stretch an image, you will have to set the image's `forceRatio` setting to `disabled`

- `qxWeb` is now build through the compiler with `qx deploy`. The old bootstrap code 
```
    q.ready(function() {
    });
```
will not work any longer. The q.ready function is not called. You need to change your bootstrap code to listen to the `qx.$$loader` ready event:
```
    qx.$$loader.on("ready", function() {
    });
```
