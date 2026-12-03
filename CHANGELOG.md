# Upcoming

## Breaking changes
- The environment setting `qx.io.jsonrpc.forwardTransportPromiseRejectionToRequest` has been removed,
  as announced for 8.0. `qx.io.jsonrpc.Client#send()` now always resolves, and a transport error
  rejects the requests of the failed message instead; setting it to `false` in `compile.json` no
  longer brings back the v7 behaviour.
- The protected method `_throwTransportException()` of `qx.io.jsonrpc.Client` has been removed,
  as announced in its documentation. Nothing in the client called it any more, so a subclass which
  overrode it to see transport errors should listen to the client's `error` event instead.
- Subclasses now inherit static methods and properties from their superclass via
  the constructor prototype chain, matching native JavaScript `class extends`
  semantics: reading `Sub.STATIC` resolves to the superclass value, assigning
  `Sub.STATIC = ...` shadows it on the subclass, and mutations stay isolated.
  Previously statics were strictly per-class and not visible on subclasses.
- A table now disposes its row renderer (`dataRowRenderer`) when you replace it
  with another one, not only when the table itself is disposed. A renderer that
  was replaced cannot be set again later, and one renderer cannot be shared
  between tables: give each table its own new renderer. (#10884)
- A `Date` in the params of a JSON-RPC request is now sent as an ISO 8601 string such as
  `"2024-01-02T03:04:05.678Z"`, where it used to be sent as `Date#toString()`
  (`"Tue Jan 02 2024 03:04:05 GMT+0000 (…)"`, without milliseconds). A server which parsed
  the old format has to accept the ISO format. (#10900)

## Fixes
- `qx.util.Serializer.toJson` wrote invalid JSON for a string with a control character other than
  `\b`, `\t`, `\n`, `\f` and `\r` (for example U+001C), and for an object key or a regular
  expression containing `"` or `\`, so a strict JSON parser rejected the result. These characters
  are now escaped.
- `qx serve` with a qooxdoo that was not installed from npm, for example one built from a git
  checkout, stopped at `>>> Building startpage...` with `ENOENT: no such file or directory, scandir
  '.../qx/tool/website/qx/tool/website/src'`. (#10738)
- A listener added with `addListenerOnce()` without a context could not be removed with
  `removeListener()` without a context: the call returned `false` and the listener still fired
  once. This also applies to listeners on a `qx.html.Element`.
- One bad message from a JSON-RPC server, such as data that is not JSON or a response with an
  unknown `id`, made `qx.io.jsonrpc.Client` reject every request still waiting for its answer, even
  requests answered later in the same batch response. Now it fires the `error` event once and fails
  only the request it belongs to: over HTTP the request it answers, over a WebSocket or postMessage
  connection none, where it shows as an uncaught error in the browser console.
- `pop()` on a `qx.data.Array` fired its `change` event with `start` and `end` one below the item it
  removed: popping from `["a", "b", "c"]` reported `start: 1` instead of `2`. The event now names
  the index of the removed item.
- `pop()` on an empty `qx.data.Array` fired `change` and `changeBubble` events that removed an
  `undefined` item. It now fires nothing, as `shift()` already did.
- `splice()` on a `qx.data.Array` with an amount larger than the items behind the start, such as
  `splice(2, 100)` on five items, named its `changeBubble` event `2-101` instead of `2-4`. With a
  start at the end, such as `splice(3, 5)` on three items, it fired `change` and `changeBubble`
  although nothing was removed; it now fires neither.
- `splice()` on a `qx.data.Array` without an amount, such as `splice(2)`, removed all items from
  that position on but fired no `change` and no `changeBubble` event. Bindings to an index such
  as `items[2]`, tree controllers and selections that listen to the array kept the removed items.
  Both events are now fired.
- `splice()` on a `qx.data.Array` with a negative start, such as `splice(-1, 1, "y")`, fired a
  `change` event with `start: -1` and a `changeBubble` event named `-1`; a start beyond the end
  was also passed on unchanged. An item inserted at such a start reported its own changes under
  the wrong index, for example `list[10].name` instead of `list[1].name`. Both events now carry
  the real position, as the native array `splice()` computes it.
- When a theme change turned an icon alias from an image into a font icon, the
  repaint stopped with `el.setValue is not a function` and the widgets restyled
  after it kept the old look. In the other direction the font icon element
  stayed in place and the image was drawn wrongly. (#10971)
- A `require()` call with a literal argument that is not a string, such as `require(42)`, gave the
  unrelated warning `Wrong class name or filename - expected to find at least 42 but only found [%2]`.
  It now says `Only literal string arguments to require() are supported, found 42`.

- Saving a table cell with `flushEditor()` while the edit goes on moved the
  focus from the cell editor to the table. With `cellEditorBlurAction` set to
  `save` this ended the edit and fired `dataEdited` a second time, with `cancel`
  it closed the editor, and with `nothing` the editor stayed open without focus.

- Pressing Enter in a table cell that is edited with a checkbox now ends the
  edit and saves the value, as Enter does in every other table cell editor.
  Before, Enter only toggled the checkbox and the edit stayed open. Space still
  toggles the checkbox, and checkboxes outside tables are not affected.

- With the Simple and Indigo themes, opening a date chooser or the popup of a
  date field logged `Invalid value for property qx.ui.core.Widget.textColor:
  datechooser-background`, and the calendar and other widgets shown at the same
  time stayed unstyled. Both themes show the date chooser as before again;
  IndigoDark keeps its readable week day header and week numbers.

- Disposing a table model right after `destroy()` of its table could throw
  `TypeError: Cannot read properties of null (reading '0')` a moment later
  (Firefox: `can't access property 0, ... is null`). The table now ignores the
  late column update when its model is already disposed.

- Unit tests that return a promise, such as `async` test methods compiled for
  older browsers, were reported as passed at once: a failed assertion after an
  `await` or a rejected promise did not show up. The test runner now waits for
  the promise of a test, `setUp` and `tearDown` (at most as long as `wait()`),
  and reports a rejection or a timeout as a failed test.

- After a test's `wait()` had timed out, a late `resume()` was reported as a
  second failure, "resume() called before wait()", and a late
  `resumeHandler()` could end the next test early. Such late calls are now
  ignored with a warning.

- `qx serve` and `qx test` ignored `serve.listenPort` in `compile.json` and
  always reported `Web server started, please browse to http://localhost:8080`.
  They now listen on that port. `--listen-port` (`-p`) on the command line still
  takes precedence, and 8080 stays the default when neither is set.

- When `qx compile` could not write an application because it found no library for the
  application class, `--feedback` showed this as `Warning: Cannot find the application library
  for myapp`. It is now shown as `ERROR: Cannot find library required to create application for myapp`;
  without `--feedback` only the wording changes.

- After the warning `Cannot find font with name NoSuchFont` (an unknown name in `@usefont`),
  `qx compile` also left out every font from `provides.fonts` that came after the unknown one,
  so the application started without them. Now only the unknown font is skipped.

- The compiler showed no messages from the qooxdoo logger, so errors such as
  `Unhandled promise rejection: ...` went unseen. They are printed again, in color unless `--colorize=false` is given.

- `polyfill.js` in the source target referred to `minified.js.map`, a file the compiler never wrote.
  Browser developer tools could not load it, and `--coverage` runs of the test runner reported
  `An error occurred while trying to read the map file at minified.js.map`. The source target now writes
  `polyfill.js.map` next to it, so developer tools show the original core-js code.

- With `qx test --coverage` (qxl.testtapper 4.1.6 or later), coverage reports listed a file
  `compiled/source/<app>/core-js-bundle/index.js` that does not exist, and its 29,000 core-js statements
  lowered the totals. `polyfill.js.map` now names the real core-js file in `node_modules`, which nyc
  leaves out of its reports by default.

- When a `runTests` listener or `beforeTests()` in compile.js failed while `qx test` ran its web
  server, `qx test` printed `Running unit tests` and then kept running without showing the error. It now prints `Error while running tests: ...` and exits with an error.

- A failing `afterStart` listener in compile.js went unreported: `qx test` exited with 0 and `qx serve`
  showed nothing. `qx test` now prints `Error while running tests: ...` and exits with an error; `qx serve`
  prints `Error in an afterStart listener: ...` and keeps serving.

- `qx test` exited as soon as its tests had finished, even when another `afterStart` listener in
  compile.js was still running, so an error of that listener never showed up. `qx test` now waits for all
  `afterStart` listeners before it exits.

- In the build target, browser developer tools placed code at the start of a source line, such as
  `qx.Class.define` at the top of a class file, one column too far to the right. Source maps now keep
  the first column of a line.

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

# 8.0.0-beta.2

## Breaking changes
- Removed `async: true` key from property definition because now all properties have `setAsync` methods,
which can be used to await the apply function's return value and the event handlers when a property is set. 
The meaning of this setting wasn't very clear, also given that we now have async property storage.
- Only properties with storages that support `getAsync` will support `getPropertyAsync` on the object,
because there is no point calling `getAsync` if the storage is synchronous.
If the user calls `getAsync` in this case, a warning will be shown and the value will be fetched synchronously.
- Changed the behaviour of `MBinding.bindAsync`.
Previously, the only different between `bind` and `bindAsync` was that `bindAsync` always returned a promise,
whereas `bind` only returned a promise if it had to do something asynchronously.
Now, `bindAsync` will call `setAsync` when setting the target path's property while `bind` always calls `set`.
If we call `bind` and have to get a property asynchronously,
a warning will be shown telling the user to use `bindAsync`.
- If a property with a storage that supports `getAsync` has an `init` value or an `initFunction`,
a warning will be shown because if an object with that property has no user value for the property yet,
calling `getAsync` will return the init value but it's supposed to return the result of `storage.getAsync()`.
- `qx.Class.getProperties` now requires a Qooxdoo class, whereas before it could sometimes work on any class.

# v8.0.0_beta

## Fixes
- Restored `clone()` method in `qx.core.Object` that was accidentally removed. The method has been adapted to work with the new v8 property system.
- Improved `assertInterface()` to detect and report when parameters are in wrong order. If you accidentally swap the object and interface parameters, you now get a helpful error message explaining the correct usage.

- Fixed an issue where if an event handler is added using addListenerOnce returns a promise then that promise is ignored.

## Known Issues
- **qxWeb constructor warning:** You may see a console warning: "The constructor of class 'qxWeb' returned a different instance than 'this'". This is expected behavior due to qxWeb's factory pattern (similar to jQuery) and does not affect functionality. This warning will be addressed in a future release.

## New Features

- **Apply method initialization (opt-in):** v8 introduces the ability to automatically call property `apply` methods during object construction when properties have `init` values. This is **disabled by default** to maintain backward compatibility with v7 behavior.

  **Default behavior (v7 compatible):**
  - `apply` methods are NOT called during initialization (same as v7)

  **How to enable new behavior (opt-in):** If you want apply methods to execute during construction, set this environment variable in your `compile.json`:
  ```json
  "environment": {
    "qx.core.property.Property.applyDuringConstruct": true
  }
  ```

  **Note:** When enabled, qooxdoo framework classes (starting with `qx.`) are excluded by default. This primarily affects user-defined classes.
  This can be customized by changing the environment setting `qx.core.property.Property.excludeAutoApply`. It takes a regex that matches fully qualified class names which are excluded from this behavior.

  **Note:** Properties with defined with modern features (i.e. initFunc, autoApply) will always be automatically applied, regardless of environment settings, unless `autoApply` is explicitly set to `false`.

- Added class `qx.dev.LeakDetector`, which allows us to track the construction/destruction of qooxdoo objects.

- **Bindings:** The implementation of the bindings system has been overhauled, which added the following features:
  - **Asynchronous bindings:** It is now possible to bind asynchronous properties, i.e. if a property on a binding's source or target chain needs to be `get` (gotten) asynchronously,
  the value continues propagating along the chain only after the value has been resolved. 
  The method `bindAsync` resolves when the intial value has been set on the target object.
  - **Bindings are first-class objects** The class `qx.data.SingleValueBinding` is now instantiable and is instantiated under the hood when calling `object.bind()`.
  The return value of `qx.core.Object.prototype.bind` or `SingleValueBinding.bind` is the `SingleValueBinding` object itself.
  Disposing of the object will dispose of the binding and all the associated listeners.
  This makes things easier because you don't have to keep track of the binding's object and the binding ID.
  This also makes debugging with bindings easier because the objects representing the path segments of either the source or target (`AbstractSegment`)
  store a reference to the binding object, and `SingleValueBinding` has a specialized method `toString` which shows the binding's objects and source/target paths.

- **Properties** The implementation of properties has been overhauled, which brought the following changes:
  - **Properties are first-class objects** They are now implemented using the class `qx.core.property.Property` (each Qooxdoo class has an instance of `qx.core.property.Property` for each of its properties).
  This system no longer uses dynamic code generation for setters and getters which was there for performance reasons,
  which makes things much easier to debug and maintain.
  It is possible to obtain the property object by calling `qx.Class.getByProperty(clazz, name)`.
  The user can then interrogate those objects to obtain information about the properties.
  Qooxdoo can also 'sniff' out pseudo properties (i.e. manually-defined properties by get/set/reset methods and an event)
  and create property objects for those as well,
  making it easier to find out about properties using reflection.

  - **Custom property storages** The old property system only supported storing the property values in the program's memory. However, it is now possible for the user to define a custom property storage, which supports asynchronous getting and setting. This can be useful for ORMs where properties are persisted in the database and we may wish to load them on demand, or in browser situtations where getting a property will require a server round-trip, meaning the getter has to be asynchronous.

  - **Init functions** Until now, if the user wanted to `init` a property to a complex object (e.g. array) as opposed to a primitive datatype (like string), they've had to set `deferredInit: true` in the definition and call `init` in the constructor. Now however, they can now define an `initFunction` in the property which returns the `init` value, thus making code simpler. 

  - **Native property access** - It is now possible to set and get a property value natively, by doing `object.myProperty` and `object.myProperty = value` instead of `object.getMyProperty()` and `object.setMyProperty(value)` respectively.

  - **Templated checks** - It is now possible to include template types in property checks using chevrons, for example `check: "Array<string>`. The text in the chevrons is purely for documentation purposes only and it not used by the runtime type checker.
## Breaking changes

- **Constructor calls:** In v8, classes that extend `qx.core.Object` (or any subclass) MUST call `super()` in their constructor before accessing properties or setting property values. If `super()` is not called, you will see warnings like `"No $$propertyValues on [ClassName]: possibly missing call to super() in the constructor"`. Make sure all your constructors include a `super()` call at the beginning.

  Example:
  ```javascript
  construct() {
    super();  // Required in v8!
    this.setMyProperty("value");
  }
  ```

- **Property setters must be called AFTER parent constructor:** In v8, any property setters called BEFORE `super()` or `this.base(arguments)` will be reset when the parent constructor executes. You must move all property setter calls to occur after the parent constructor invocation.

  **v7 (worked but now broken in v8):**
  ```javascript
  construct(svg, width, height) {
    this.setWidth(width);   // These values will be lost!
    this.setHeight(height);
    this.base(arguments);
  }
  ```

  **v8 (correct approach):**
  ```javascript
  construct(svg, width, height) {
    this.base(arguments);   // Call parent first!
    this.setWidth(width);   // Now set properties
    this.setHeight(height);
  }
  ```

- **Form.add() name parameter must be lowercase:** In v8, the third parameter (name) of `qx.ui.form.Form.add()` must be lowercase to avoid property binding errors. Mixed case or uppercase names will cause issues.

  **Example:**
  ```javascript
  // Wrong - will cause binding errors
  form.add(widget, "My Label", null, "MyField");

  // Correct - name must be lowercase
  form.add(widget, "My Label", null, "myfield");
  ```

- Moves from yArgs to own cli classes. If you use compile.js to add commands to existing commands syntax changed:
Old:
```
async load() {
    let yargs = qx.tool.cli.commands.Test.getYargsCommand;
    qx.tool.cli.commands.Test.getYargsCommand = () => {
    let args = yargs();
    args.builder.diag = {
        describe: "show diagnostic output",
        type: "boolean",
        default: false
    };
    }
}  
```
New:
```
async load() {
    let originalCreateCliCommand = qx.tool.compiler.cli.commands.Test.createCliCommand;
    qx.tool.compiler.cli.commands.Test.createCliCommand = async function(clazz) {
    let cmd = await originalCreateCliCommand.call(this, clazz);
    
    cmd.addFlag(
        new qx.tool.cli.Flag("diag").set({
        description: "show diagnostic output",
        type: "boolean",
        value: false
        })
    );
    }
}        

```
   

- Setting model data for a `qx.ui.table.Table` when the table is still editing will
now raise an error as this could have lead to an invalid edit. To prevent any errors, ensure
that the table edits are completed or cancelled before refreshing table model data.

- Properties and members are now in the same namespace. Formerly, a class could have a member variable and a property with the same name, and there was no conflict. Now, since properties are native and can be manipulated as normal members, the properties and members use the same namespace, so a single name can not be defined in both.

- Property `show` of `qx.ui.basic.Atom` has been renamed to `showFeatures`.

- Refining a property in a subclass used to modify it in place. It now adds it to the subclass' prototype, so it ends up in the prototype chain twice.

- The predefined instance.name variable is no longer predefined because, with native properties, it conflicts with the commonly used property name "name". Use `instance.classname` instead.

- Defining a property check pseudo-function as a string is no longer supported. Doing so will now generate an error at class load time.

- It was formerly technically possible to define the same class twice, and have the configurations merged. That could only be done by defining classes within classes, since otherwise, it is required that the path name match the class name. Merging of configurations is no longer supported. Each class must be defined only once. A class can be redefined by undefining it and then redefining it.

- Fixed an inconsistency where setting an appearance and then setting a font color, in some cases, would continue to use the appearance's font color. Now, setting a font after setting an appearance uses the specified font's color.

- Because the entire class and property system was rewritten, there may be other obscure backward-compatibility changes that pop up. Those listed above are the only ones that reared their heads while confirming that the entire qooxdoo test suite successfully runs to completion.

- in `qx.util.PropertyUtil`, it was previously possible to get and set theme and user values, independently of the proper property mechanism; this is no longer
  allowed, although there are ways to detect if a user or theme value is set.  The methods in this class now return instances of `qx.core.property.Property` (or maps etc) and not the POJOs used in previous versions of Qooxdoo. 

- in `qx.ui.core.MExecutable`, bindings are setup to copy between the command and the widget, which are then overwritten by theme values; why this happens is not
  explaiuned, and IMHO changes the property values in unexpected ways (and will be overwritten by subsequent property changes anyway). This no longer happens, and ordinary bindings are used instead

- migration from ESLint 8 → ESLint 9.<br>
    This requires **Node.js >= 20.00.0** for the compiler.<br>
    Plugin resolution changes, plugin names must be complete<br>
    - Old: `@qooxdoo/qx`
    - New: `@qooxdoo/eslint-plugin-qx` or full import

    Main features of Flat Config
    1. Array structure: eslintConfig is now an array of config objects instead of a single object
    2. ignores: Replaces ignorePatterns, as a separate config object
    3. languageOptions: Combines parserOptions, globals and env
    4. files: Specifies which files the config affects
    5. plugins: Plugin configuration directly in the config object
    6. Multiple config objects: Allows different rules for different file patterns

     Old (ESLint < 9):
    ```
  "eslintConfig": {
    "extends": [...],
    "rules": {...}
  }
    ```
  New (ESLint >= 9 Flat Config):
    ```
  "eslintConfig": [
    { "ignores": [...] },
    { "files": [...], "rules": {...} }
  ]
    ```
    ✅ Old `eslintConfig` in `compile.json` is automatically converted<br/>
    ✅ All existing Qooxdoo-specific rules are retained<br/>
    ✅ No changes to existing projects required (except Node.js version)

- `qx.locale` classes implemented with [Internationalization API](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Intl) instead of [Common Locale Data Repository](http://cldr.unicode.org) npm package which is installed with a lot of CLDR xml files. This change reduces a installed qooxdoo package size significantly. There may be some differences for some locales. For example, `getDateTimeFormat` method for `de_DE` and `yM` format gives `M/y` instead of `MM/y` of the CLDR implementation.

- **Async event handlers now execute in parallel** When an event is fired, event handlers, whether synchronous or asynchronous will begin executing in the same tick of the event loop as when `fireEvent` or `fireDataEvent` was called. This means async event handlers will be executed in parallel. Previously, they we executed in series, i.e. if one event handler returned a promise then the next handler was called only after that promise resolved. This was changed to prevent a situation when an event handler is forced to execute asynchronously because another asynchronous event handler was added elsewhere, which could break atomicity. This could lead to bugs which are difficult to track down e.g. in two-way bindings. This has another benefit of perfomance improvement.

- Settings a property to a promise will now literally set the property value to that promise. Previously, it waited for the promise to resolve and then set the property value to the promise result. A warning will be shown if a property was set to a promise but its check wasn't a promise.

- Removed "changePropertyAsync" events. This means that, if a class has an async property named "foo" then it will only fire event "changeFoo" and not "changeFooAsync".

- **Async apply methods** If a property is set synchronously i.e. not via `setAsync` and the apply method returns a promise, the apply method **will not be awaited** before the change event is fired. It will only be awaited if the property is set using `setPropertyAsync`. Previously, regardless whether the property was set synchronously or asynchronously, the event was fired only after the apply method had resolved.

- It is no longer possible to call object.bind("propertyAsync", ...). For example, given class `Foo` with property `Bar`, we cannot do `new Foo().bind("barAsync", ...)`;

## Bugfixes

- `qx.ui.core.MPlacement#placeToWidget` with `liveupdate` no longer throws on every
`qx.event.Idle` tick when the target widget is disposed before the placing widget
disappears (e.g. a popup left open while its target's window is closed). The
live-update loop now stops and releases its idle listener when the target is disposed.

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
