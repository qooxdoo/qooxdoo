const PREFIX = "value: ";

/**
 * A class with everything the compiler has to know about
 */
@qx.decorator.Class({
  name: "decoratedClass",
  include: [my.MMixin],
  events: { saved: "qx.event.type.Data" }
})
class DecoratedClass extends qx.core.Object {
  static LIMIT = 10;
  static #created = 0;

  #count = 0;

  /** The heading */
  @qx.decorator.Property({ check: "String", init: "none", event: "changeHeading", apply: "_applyHeading" })
  accessor heading;

  @qx.decorator.Property({ check: "some.Class", nullable: true })
  accessor item;

  constructor(heading, ...items) {
    super();
    DecoratedClass.#created++;
    this.setHeading(PREFIX + heading);
    this.items = new qx.data.Array(items);
  }

  @qx.decorator.Object()
  title() {
    return new qx.ui.container.Composite();
  }

  /**
   * Returns the count
   */
  @qx.decorator.Anno(new some.Class())
  getCount({ start = 0, ...others } = {}) {
    const sum = Object.values(others).reduce((total, value) => total + value, start);
    return super.toString() + this.#add(sum);
  }

  static getCreated() {
    return DecoratedClass.#created;
  }

  _applyHeading(value) {}

  #add(value) {
    return (this.#count += value);
  }

  destruct() {
    this.items.dispose();
  }
}
