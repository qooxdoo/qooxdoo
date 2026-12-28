/* ************************************************************************

   qooxdoo - the new era of web development

   http://qooxdoo.org

   Copyright:
     2026 The qooxdoo project

   License:
     MIT: https://opensource.org/licenses/MIT
     See the LICENSE file in the project's top-level directory for details.

************************************************************************ */

/**
 * Decorators to write qooxdoo classes as ES6 classes.
 *
 * The syntax of ES6 classes covers the superclass, the constructor, the members and the statics;
 * everything else that {@link qx.Class#define} offers is added by a decorator:
 *
 * <pre class='javascript'>
 * &#64;qx.define.Class({
 *   include: [qx.locale.MTranslation],
 *   events: { saved: "qx.event.type.Data" }
 * })
 * class FolderPanel extends qx.ui.container.Composite {
 *   #saveCount = 0;
 *
 *   &#64;qx.define.Property({ check: "String", init: "", event: "changeHeading", apply: "_applyHeading" })
 *   accessor heading;
 *
 *   constructor() {
 *     super(new qx.ui.layout.VBox(5));
 *     this.add(this.getQxObject("title"));
 *     this.add(this.getQxObject("save"));
 *   }
 *
 *   &#64;qx.define.Object()
 *   title() {
 *     return new qx.ui.basic.Label();
 *   }
 *
 *   &#64;qx.define.Object()
 *   save() {
 *     const button = new qx.ui.form.Button(this.tr("Save"));
 *     button.addListener("execute", () => this.fireDataEvent("saved", ++this.#saveCount));
 *     return button;
 *   }
 *
 *   _applyHeading(value) {
 *     this.getQxObject("title").setValue(value);
 *   }
 * }
 * </pre>
 *
 * The compiler recognises such a class only if the decorator is written with its full name, as
 * `@qx.define.Class({ ... })`. The name of the class follows from the path of the file, so `name` is
 * only needed for classes inside of functions, or if the class declaration has another name than the file.
 * Instead of the full `name`, you can give the `namespace`: `@qx.define.Class({ namespace: "myapp" })
 * class FolderPanel` defines `myapp.FolderPanel`.
 *
 * Things to know:
 *
 * * Every class in the inheritance chain has to have the decorator `Class`.
 * * JavaScript sets up the fields of a class only after `super()` has returned. An apply method which
 *   is called during the constructor of the superclass can not access the private fields yet.
 * * A field must not have the name of a property, because it would hide it. This is an error in debug mode.
 *   Use `refine` to change the initial value of an inherited property.
 * * A class defined with {@link qx.Class#define} cannot extend an ES6 class.
 */
qx.Class.define("qx.define", {
  type: "static",

  statics: {
    /**
     * Class decorator that makes the ES6 class a qooxdoo class. It has to be the first (topmost) decorator
     * of the class.
     *
     * @param config {Map} the class definition, with the entries
     *  - `name` {String?}: full name of the class, which has to match the path of the file. The compiler
     *    adds it if it is missing and the ES6 class has the name of the file
     *  - `namespace` {String?}: instead of `name`, the namespace to which the name of the ES6 class is added.
     *    The compiler replaces it with `name`, so it has to be written in the decorator itself
     *  - `type` {String?}: `"abstract"`, `"singleton"` or `"static"`
     *  - `include` {Mixin|Mixin[]?}
     *  - `implement` {Interface|Interface[]?}
     *  - `events` {Map?}
     *  - `environment` {Map?}
     * @return {Function} the decorator
     */
    Class(config) {
      const ALLOWED = ["name", "type", "include", "implement", "events", "environment"];
      if (config && config.namespace !== undefined) {
        throw new Error(
          "@qx.define.Class: write `namespace` directly in the decorator, the compiler can not find it in a variable"
        );
      }
      if (!config || typeof config.name != "string") {
        throw new Error("@qx.define.Class: the name of the class is missing");
      }
      Object.keys(config).forEach(key => {
        if (!ALLOWED.includes(key)) {
          throw new Error(`${config.name}: unexpected key "${key}" in @qx.define.Class`);
        }
      });

      return (nativeClass, context) => {
        qx.define.__checkKind(context, "Class", "class");
        const name = config.name;
        const definition = Object.assign({}, config);
        delete definition.name;
        const data = qx.define.__getData(context);
        data.adopted = true;

        const proto = nativeClass.prototype;
        Object.keys(data.properties).forEach(key => {
          // Replaced by the property
          delete proto[key];
          if (data.propertyAnnotations[key]) {
            data.properties[key] = { ...data.properties[key], "@": data.propertyAnnotations[key] };
          }
        });
        Object.keys(data.propertyAnnotations).forEach(key => {
          if (!data.properties[key]) {
            throw new Error(`${name}: @qx.define.Anno on "${key}" needs @qx.define.Property`);
          }
        });
        data.objectMethods.forEach(key => delete proto[key]);

        const has = map => Object.keys(map).length > 0;
        if (has(data.properties)) {
          definition.properties = data.properties;
        }
        if (has(data.members)) {
          definition.members = data.members;
        }
        if (has(data.statics)) {
          definition.statics = data.statics;
        }
        if (data.annotations.length) {
          definition["@"] = data.annotations;
        }
        if (data.destructAnnotations.length) {
          definition["@destruct"] = data.destructAnnotations;
        }

        let clazz;
        const mixins = [].concat(definition.include || []);
        if (has(data.objects) || mixins.some(mixin => mixin && mixin.$$objects)) {
          if (has(data.objects)) {
            definition.objects = data.objects;
          }
          const ownImpl = Object.prototype.hasOwnProperty.call(proto, "_createQxObjectImpl")
            ? proto._createQxObjectImpl
            : null;
          proto._createQxObjectImpl = function (...args) {
            const object = qx.core.MObjectId.handleObjects(clazz, this, ...args);
            if (object !== undefined) {
              return object;
            }
            return (ownImpl || clazz.superclass.prototype._createQxObjectImpl).apply(this, args);
          };
        }

        clazz = qx.Class.adopt(name, nativeClass, definition);
        return clazz;
      };
    },

    /**
     * Decorator that turns an accessor into a qooxdoo property:
     * `@qx.define.Property({ check: "String", init: "" }) accessor heading;`
     *
     * @param definition {Map} the property definition, see {@link qx.core.property.Property}
     * @return {Function} the decorator
     */
    Property(definition) {
      return (value, context) => {
        const name = String(context.name);
        if (context.kind !== "accessor") {
          throw new Error(`@qx.define.Property: write "accessor ${name}" instead of "${name}"`);
        }
        qx.define.__checkPublic(context, "Property");
        qx.define.__getData(context).properties[name] = definition || {};

        return {
          init(initialValue) {
            if (initialValue !== undefined) {
              throw new Error(`Property "${name}": use the key "init" of @qx.define.Property for the initial value`);
            }
            return initialValue;
          }
        };
      };
    },

    /**
     * Decorator for a method that creates the object with the given ID, see {@link qx.core.MObjectId}.
     * The method is only used for that and can not be called.
     *
     * @param id {String?} the ID of the object, by default the name of the method
     * @return {Function} the decorator
     */
    Object(id) {
      return (method, context) => {
        qx.define.__checkKind(context, "Object", "method");
        qx.define.__checkPublic(context, "Object");
        const data = qx.define.__getData(context);
        data.objects[id || context.name] = method;
        data.objectMethods.push(context.name);
      };
    },

    /**
     * Decorator that adds annotations to a class, a property, a method or a static method, which
     * {@link qx.Annotation} returns. For a class it has to be written below `@qx.define.Class`.
     *
     * @param annotations {var} the annotations
     * @return {Function} the decorator
     */
    Anno(...annotations) {
      return (value, context) => {
        const data = qx.define.__getData(context);
        // Decorators are applied from bottom to top, but annotations should appear in the order of the source
        const add = (map, key) => (map[key] = [...annotations, ...(map[key] || [])]);

        if (context.kind === "class") {
          if (data.adopted) {
            throw new Error("@qx.define.Anno has to be written below @qx.define.Class");
          }
          add(data, "annotations");
          return;
        }
        if (context.private) {
          throw new Error(`@qx.define.Anno cannot annotate the private member ${String(context.name)}`);
        }
        if (context.static) {
          add(data.statics, "@" + context.name);
        } else if (context.kind === "accessor") {
          add(data.propertyAnnotations, context.name);
        } else if (context.kind === "method") {
          if (context.name === "destruct") {
            add(data, "destructAnnotations");
          } else {
            add(data.members, "@" + context.name);
          }
        } else {
          throw new Error(`@qx.define.Anno cannot annotate "${String(context.name)}"`);
        }
      };
    },

    /** @type {WeakMap<Object, Object>} what the decorators of a class have collected, by its metadata object */
    __data: new WeakMap(),

    /**
     * Returns the data which the decorators of one class share
     *
     * @param context {Object} the context of the decorator
     * @return {Map} the data
     */
    __getData(context) {
      let data = this.__data.get(context.metadata);
      if (!data) {
        data = {
          adopted: false,
          properties: {},
          propertyAnnotations: {},
          objects: {},
          objectMethods: [],
          members: {},
          statics: {},
          annotations: [],
          destructAnnotations: []
        };
        this.__data.set(context.metadata, data);
      }
      return data;
    },

    /**
     * Checks that a decorator is used on the right kind of element
     *
     * @param context {Object} the context of the decorator
     * @param decorator {String} name of the decorator
     * @param kind {String} the expected kind
     */
    __checkKind(context, decorator, kind) {
      if (context.kind !== kind) {
        throw new Error(`@qx.define.${decorator} can only be used on a ${kind}, not on the ${context.kind} "${String(context.name)}"`);
      }
    },

    /**
     * Checks that a decorated element is neither private nor static
     *
     * @param context {Object} the context of the decorator
     * @param decorator {String} name of the decorator
     */
    __checkPublic(context, decorator) {
      if (context.private || context.static) {
        throw new Error(`@qx.define.${decorator} cannot be used on the private or static element "${String(context.name)}"`);
      }
    }
  }
});
