# ES6 classes

A Qooxdoo class can be written as an ES6 class. The language covers the superclass, the
constructor, the members and the statics; everything else is added by
[decorators](https://github.com/tc39/proposal-decorators). The compiler translates decorators, so
they work in all browsers.

```javascript
// source/class/myapp/FolderPanel.js
@qx.define.Class({
  include: [qx.locale.MTranslation],
  events: { saved: "qx.event.type.Data" }
})
class FolderPanel extends qx.ui.container.Composite {
  static LIMIT = 10;

  #saveCount = 0;

  @qx.define.Property({ check: "String", init: "", event: "changeHeading", apply: "_applyHeading" })
  accessor heading;

  constructor() {
    super(new qx.ui.layout.VBox(5));
    this.add(this.getQxObject("title"));
    this.add(this.getQxObject("save"));
  }

  @qx.define.Object()
  title() {
    return new qx.ui.basic.Label();
  }

  @qx.define.Object()
  save() {
    const button = new qx.ui.form.Button(this.tr("Save"));
    button.addListener("execute", () => this.fireDataEvent("saved", ++this.#saveCount));
    return button;
  }

  _applyHeading(value) {
    this.getQxObject("title").setValue(value);
  }

  destruct() {
    // the destructor
  }
}
```

The result is a normal Qooxdoo class. It is used by its full name (`new myapp.FolderPanel()`), and
properties, events, bindings, mixins, interfaces and object IDs work as in classes defined with
`qx.Class.define`. Both kinds can be mixed in one application.

## Decorators

| Decorator | Used on | Replaces in `qx.Class.define` |
| --- | --- | --- |
| `@qx.define.Class({ name or namespace, type, include, implement, events, environment })` | class | the name and the keys of the same names |
| `@qx.define.Property({ ... })` | `accessor` | an entry in `properties` |
| `@qx.define.Object(id)` | method | an entry in `objects`; the ID is the name of the method by default |
| `@qx.define.Anno(...)` | class, accessor, method | the `@` keys, see [Annotations](annotations.md) |

The compiler recognizes the decorators only by their full names.

## Name of the class

The full name of the class follows from the path of the file: the class `FolderPanel` in
`source/class/myapp/FolderPanel.js` is `myapp.FolderPanel`. The ES6 class has to have the same name as
the file. A class without other settings only needs `@qx.define.Class()`.

You can also write the full `name`, a string which matches the path of the file, like the first argument
of `qx.Class.define`. This is necessary if the ES6 class has another name than the file, and for classes
which are defined inside of a function.

Instead of `name`, you can give the `namespace`. The name of the ES6 class is added to it, so this
defines `myapp.FolderPanel` too:

```javascript
@qx.define.Class({ namespace: "myapp" })
class FolderPanel extends qx.ui.container.Composite {}
```

Write `namespace` directly in the decorator, not in a variable that is passed to it, because the
compiler replaces it with the full name.

`@qx.define.Class` is the topmost decorator of the class; annotations of the class are written
below it.

## Differences to `qx.Class.define`

- Every class that is extended by a class with `@qx.define.Class` has to have this decorator too. An ES6 class
  can extend a class defined with `qx.Class.define`, but not the other way round.
- `this.base(arguments)` does not work, use `super`.
- JavaScript sets up the fields of a class after `super()` has returned. If the constructor of the
  superclass calls a method which you override, that method can not use the private fields yet.
- A field must not have the same name as a property, because it would hide the property. In debug mode,
  this is an error when the first object of the class is created. To change the initial value of an
  inherited property, declare it again with `refine: true`.
- Classes without the decorator can be used for small helpers, but they are not registered and have no
  class name of their own. Fields which hide properties are not reported there.
- There is no `defer`. Use a static block (`static { ... }`) for code that needs only the class
  itself; it runs after the class has been defined, `this` is the class.
- Constructors can not be annotated, because JavaScript has no decorators for them.
- Mixins, interfaces and themes are still defined with `qx.Mixin.define` etc.
