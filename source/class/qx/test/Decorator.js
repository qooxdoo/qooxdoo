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
 * Tests of {@link qx.decorator}. This class is itself an ES6 class, so it also tests that the
 * compiler accepts a file without a call to `qx.Class.define`.
 *
 * @ignore(qx.test.deco.*)
 */
@qx.decorator.Class({
  include: [qx.dev.unit.MRequirements]
})
class Decorator extends qx.dev.unit.TestCase {
  /** @type {String[]} names of the classes which a test has defined */
  #defined = [];

  /**
   * Returns the full name for a class, mixin or interface; classes are removed after the test
   *
   * @param name {String} the last part of the name
   * @return {String} the full name
   */
  _name(name) {
    const fullName = "qx.test.deco." + name;
    this.#defined.push(fullName);
    return fullName;
  }

  /**
   * Defines a base class with one of everything
   *
   * @return {Class} the class
   */
  _defineBase() {
    const MGreet = qx.Mixin.define(this._name("MGreet"), {
      construct(arg) {
        this.mixinArg = arg;
      },
      properties: { mixed: { init: 3, check: "Integer" } },
      objects: {
        fromMixin() {
          return new qx.core.Object();
        }
      },
      members: {
        greet() {
          return "mixin";
        },
        name() {
          return "mixin";
        }
      }
    });

    @qx.decorator.Class({
      name: this._name("Base"),
      include: MGreet,
      events: { saved: "qx.event.type.Data" }
    })
    @qx.decorator.Anno("class anno")
    class Base extends qx.core.Object {
      static #count = 0;
      static label = "label";

      #saves = 0;
      sizes = [];

      @qx.decorator.Property({ init: 1, check: "Integer", event: "changeSize", apply: "_applySize" })
      accessor size;

      @qx.decorator.Property({ initFunction: () => [1, 2], apply: "_applyItems" })
      @qx.decorator.Anno("property anno")
      accessor items;

      constructor(arg) {
        super();
        this.arg = arg;
        Base.#count++;
      }

      static getCount() {
        return Base.#count;
      }

      @qx.decorator.Anno("a", "b")
      name() {
        return "base";
      }

      save() {
        this.fireDataEvent("saved", ++this.#saves);
      }

      @qx.decorator.Object()
      child() {
        const child = new qx.core.Object();
        child.creator = this;
        return child;
      }

      @qx.decorator.Object("other-child")
      other() {
        return new qx.core.Object();
      }

      _applySize(value, old) {
        this.sizes.push([value, old]);
      }

      _applyItems(value) {
        this.itemCount = value.length;
      }

      destruct() {
        this.destructed = [...(this.destructed || []), "base"];
      }
    }
    return Base;
  }

  tearDown() {
    this.#defined.forEach(name => qx.Class.undefine(name));
    this.#defined = [];
  }

  testIdentity() {
    const Base = this._defineBase();
    const base = new Base("x");
    this.assertEquals("qx.test.deco.Base", base.classname);
    this.assertEquals("qx.test.deco.Base", Base.classname);
    this.assertIdentical(Base, base.constructor);
    this.assertIdentical(Base, qx.Class.getByName("qx.test.deco.Base"));
    this.assertIdentical(qx.core.Object, Base.superclass);
    this.assertInstance(base, qx.core.Object);
    this.assertEquals("x", base.arg);
  }

  testProperties() {
    const base = new (this._defineBase())();
    this.assertEquals(1, base.size);
    this.assertEquals(2, base.itemCount, "initFunction is applied after the constructor");
    this.assertEventFired(
      base,
      "changeSize",
      () => (base.size = 5),
      event => this.assertEquals(5, event.getData())
    );
    this.assertEquals(5, base.getSize());
    this.assertArrayEquals([5, 1], base.sizes.pop());
    base.resetSize();
    this.assertEquals(1, base.size);
    this.assertFalse("size" in qx.core.Object.prototype);
  }

  testPropertyNeedsAccessor() {
    this.assertException(
      () => {
        @qx.decorator.Class({ name: this._name("Field") })
        class Field extends qx.core.Object {
          @qx.decorator.Property({ init: 1 })
          size;
        }
        return Field;
      },
      Error,
      /accessor size/
    );
  }

  testStatics() {
    const Base = this._defineBase();
    new Base().dispose();
    new Base().dispose();
    this.assertEquals(2, Base.getCount());
    this.assertEquals("label", Base.label);
  }

  testEventsAndPrivateFields() {
    const base = new (this._defineBase())();
    base.save();
    this.assertEventFired(
      base,
      "saved",
      () => base.save(),
      event => this.assertEquals(2, event.getData())
    );
    this.assertFalse(qx.Class.supportsEvent(qx.core.Object, "saved"));
  }

  testMixin() {
    const base = new (this._defineBase())("x");
    this.assertEquals("mixin", base.greet());
    this.assertEquals("base", base.name(), "members of the class win over those of a mixin");
    this.assertEquals(3, base.mixed);
    this.assertEquals("x", base.mixinArg);
  }

  testMixinDoesNotOverrideMembersOfQxClass() {
    const MName = qx.Mixin.define(this._name("MName"), {
      members: {
        name() {
          return "mixin";
        }
      }
    });
    const clazz = qx.Class.define(null, {
      extend: qx.core.Object,
      include: [MName],
      members: {
        name() {
          return "class";
        }
      }
    });
    this.assertEquals("class", new clazz().name());
  }

  testObjects() {
    this.require(["module.objectid"]);
    const base = new (this._defineBase())();
    const child = base.getQxObject("child");
    this.assertIdentical(child, base.getQxObject("child"));
    this.assertIdentical(base, child.creator);
    this.assertIdentical(base, child.getQxOwner());
    this.assertInstance(base.getQxObject("other-child"), qx.core.Object);
    this.assertInstance(base.getQxObject("fromMixin"), qx.core.Object);
    this.assertUndefined(base.child);
  }

  testAnnotations() {
    const Base = this._defineBase();
    this.assertArrayEquals(["class anno"], qx.Annotation.getClass(Base));
    this.assertArrayEquals(["a", "b"], qx.Annotation.getMember(Base, "name"));
    this.assertArrayEquals(["property anno"], qx.Annotation.getProperty(Base, "items"));
  }

  testSubclass() {
    const Base = this._defineBase();
    @qx.decorator.Class({
      name: this._name("Sub"),
      events: { closed: "qx.event.type.Event" }
    })
    class Sub extends Base {
      @qx.decorator.Property({ refine: true, init: 9 })
      accessor size;

      name() {
        return "sub of " + super.name();
      }

      _createQxObjectImpl(id) {
        return id === "own" ? new qx.core.Object() : super._createQxObjectImpl(id);
      }

      destruct() {
        this.destructed = ["sub"];
      }
    }

    const sub = new Sub("y");
    this.assertEquals("sub of base", sub.name());
    this.assertEquals("y", sub.arg);
    this.assertEquals(9, sub.size);
    this.assertEquals(1, new Base().size);
    this.assertEquals(2, sub.itemCount);
    this.assertIdentical(Base, Sub.superclass);

    // The internal data of the superclass must not change
    this.assertTrue(qx.Class.supportsEvent(sub, "closed"));
    this.assertTrue(qx.Class.supportsEvent(sub, "saved"));
    this.assertFalse(qx.Class.supportsEvent(new Base(), "closed"));

    if (qx.core.Environment.get("module.objectid")) {
      this.assertInstance(sub.getQxObject("own"), qx.core.Object);
      this.assertIdentical(sub, sub.getQxObject("child").creator);
    }

    sub.dispose();
    this.assertArrayEquals(["sub", "base"], sub.destructed);
  }

  testInterface() {
    this.require(["qx.debug"]);
    const IName = qx.Interface.define(this._name("IName"), { members: { getLabel() {} } });

    @qx.decorator.Class({ name: this._name("Good"), implement: IName })
    class Good extends qx.core.Object {
      getLabel() {
        return "x";
      }
    }
    this.assertTrue(qx.Class.hasInterface(Good, IName));
    this.assertEquals("x", new Good().getLabel());

    this.assertException(
      () => {
        @qx.decorator.Class({ name: this._name("Bad"), implement: [IName] })
        class Bad extends qx.core.Object {}
        return Bad;
      },
      Error,
      /getLabel/
    );
  }

  testClassTypes() {
    @qx.decorator.Class({ name: this._name("Single"), type: "singleton" })
    class Single extends qx.core.Object {}
    this.assertIdentical(Single.getInstance(), Single.getInstance());
    this.assertException(() => new Single(), Error, /singleton/);

    @qx.decorator.Class({ name: this._name("Abstract"), type: "abstract" })
    class Abstract extends qx.core.Object {}
    @qx.decorator.Class({ name: this._name("Concrete") })
    class Concrete extends Abstract {}
    this.assertException(() => new Abstract(), Error, /abstract/);
    this.assertInstance(new Concrete(), Abstract);

    @qx.decorator.Class({ name: this._name("Util"), type: "static" })
    class Util {
      static twice(value) {
        return 2 * value;
      }
    }
    this.assertEquals(4, Util.twice(2));
    this.assertException(() => new Util(), Error, /static/);
  }

  testUndecoratedSubclass() {
    const Base = this._defineBase();
    class Helper extends Base {
      name() {
        return "helper of " + super.name();
      }
    }
    const helper = new Helper();
    this.assertEquals("helper of base", helper.name());
    this.assertEquals(1, helper.size);

    this.assertException(
      () => {
        @qx.decorator.Class({ name: this._name("Orphan") })
        class Orphan extends Helper {}
        return Orphan;
      },
      Error,
      /Add the decorator @qx.decorator.Class/
    );
  }

  testNameFromFile() {
    this.assertEquals("qx.test.Decorator", this.classname);
    this.assertIdentical(this.constructor, qx.Class.getByName("qx.test.Decorator"));
  }

  testFieldHidesProperty() {
    if (!qx.core.Environment.get("qx.debug")) {
      this.skip("Only checked in debug mode");
    }
    const Base = this._defineBase();
    @qx.decorator.Class({ name: this._name("Hiding") })
    class Hiding extends Base {
      size = 5;
    }
    // Not only for the first object
    this.assertException(() => new Hiding(), Error, /the field "size" hides the property/);
    this.assertException(() => new Hiding(), Error, /the field "size" hides the property/);

    @qx.decorator.Class({ name: this._name("Assigning") })
    class Assigning extends Base {
      constructor() {
        super();
        this.size = 5;
      }
    }
    this.assertEquals(5, new Assigning().getSize());
  }

  testQxClassCannotExtendNativeClass() {
    const Base = this._defineBase();
    this.assertException(() => qx.Class.define(null, { extend: Base }), Error, /cannot be extended/);
  }

  testStaticBlockRunsAfterDefinition() {
    const name = this._name("WithBlock");
    let found = null;
    @qx.decorator.Class({ name })
    class WithBlock extends qx.core.Object {
      static {
        found = qx.Class.getByName(name);
      }
    }
    this.assertIdentical(WithBlock, found);
  }

  testSuperInDefinitionsInsideOfMethods() {
    ["MNested", "NestedBase", "Nested"].forEach(name => this._name(name));
    qx.Mixin.define("qx.test.deco.MNested", {
      members: {
        hello() {
          return "mixin+" + super.hello();
        }
      }
    });
    const NestedBase = qx.Class.define("qx.test.deco.NestedBase", {
      extend: qx.core.Object,
      construct(arg) {
        super();
        this.arg = arg;
      },
      members: {
        hello() {
          return "base";
        }
      }
    });
    const Nested = qx.Class.define("qx.test.deco.Nested", {
      extend: NestedBase,
      construct() {
        super("fromNested");
      },
      members: {
        hello() {
          return "nested+" + super.hello();
        }
      }
    });
    qx.Class.patch(Nested, qx.test.deco.MNested);
    this.assertEquals("fromNested", new Nested().arg);
    this.assertEquals("mixin+nested+base", new Nested().hello());
  }

  testNamespace() {
    const name = this._name("WithNamespace");
    const namespace = name.substring(0, name.lastIndexOf("."));
    @qx.decorator.Class({ namespace })
    class WithNamespace extends qx.core.Object {}
    this.assertEquals(name, new WithNamespace().classname);
    this.assertIdentical(WithNamespace, qx.Class.getByName(name));

    const config = { namespace };
    this.assertException(() => qx.decorator.Class(config), Error, /write `namespace` directly/);
  }
}
