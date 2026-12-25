/* ************************************************************************

   qooxdoo - the new era of web development

   http://qooxdoo.org

   Copyright:
     2004-2008 1&1 Internet AG, Germany, http://www.1und1.de
     2006 STZ-IDA, Germany, http://www.stz-ida.de

   License:
     MIT: https://opensource.org/licenses/MIT
     See the LICENSE file in the project's top-level directory for details.

   Authors:
     * Sebastian Werner (wpbasti)
     * Andreas Ecker (ecker)
     * Andreas Junghans (lucidcake)

************************************************************************ */

/**
 * Cross-browser wrapper to work with CSS stylesheets.
 * @require(qx.bom.client.Stylesheet)
 */
qx.Bootstrap.define("qx.bom.Stylesheet", {
  /*
  *****************************************************************************
     STATICS
  *****************************************************************************
  */

  statics: {
    /**
     * @type {WeakMap<CSSStyleSheet, Map<Document, CSSStyleSheet>>} the copies of
     * the stylesheets of the main document in the other documents
     */
    __copies: new WeakMap(),

    /** @type {Document[]} documents with copies of the stylesheets */
    __documents: [],

    /**
     * Copies all stylesheets of the main document to the document of a secondary
     * window. Later changes of the stylesheets are applied to the copies as well,
     * if they are made with the methods of this class.
     *
     * @param doc {Document} the document of the secondary window
     */
    addDocument(doc) {
      if (doc === document || this.__documents.includes(doc)) {
        return;
      }
      this.__documents.push(doc);
      document.querySelectorAll("style, link[rel~=stylesheet]").forEach(elem => {
        if (elem.localName === "link") {
          this.includeFile(elem.href, doc);
        } else if (elem.sheet) {
          this.__copySheet(elem.sheet, doc);
        }
      });
    },

    /**
     * Stops updating the stylesheets of a document.
     *
     * @param doc {Document} the document of the secondary window
     */
    removeDocument(doc) {
      const index = this.__documents.indexOf(doc);
      if (index >= 0) {
        this.__documents.splice(index, 1);
      }
    },

    /**
     * Copies a stylesheet to the document of a secondary window. Stylesheets that
     * the page may not read are left out. They are not part of the application:
     * Firefox protects the `style` elements of browser extensions this way.
     *
     * @param sheet {CSSStyleSheet} stylesheet in the main document
     * @param doc {Document} the target document
     */
    __copySheet(sheet, doc) {
      let rules;
      try {
        rules = sheet.cssRules;
      } catch (ex) {
        if (ex.name === "SecurityError") {
          return;
        }
        throw ex;
      }
      const elem = doc.createElement("style");
      elem.textContent = Array.from(rules, rule => rule.cssText).join("\n");
      doc.head.appendChild(elem);
      if (!this.__copies.has(sheet)) {
        this.__copies.set(sheet, new Map());
      }
      this.__copies.get(sheet).set(doc, elem.sheet);
    },

    /**
     * Calls a function with the copies of a stylesheet.
     *
     * @param sheet {CSSStyleSheet} stylesheet in the main document
     * @param callback {Function} called with each copy
     */
    __forEachCopy(sheet, callback) {
      const copies = this.__documents.length && this.__copies.get(sheet);
      if (copies) {
        this.__documents.forEach(doc => copies.has(doc) && callback(copies.get(doc)));
      }
    },

    /**
     * Include a CSS file
     *
     * <em>Note:</em> Using a resource ID as the <code>href</code> parameter
     * will no longer be supported. Call
     * <code>qx.util.ResourceManager.getInstance().toUri(href)</code> to get
     * valid URI to be used with this method.
     *
     * @param href {String} Href value
     * @param doc {Document?} Document to modify
     */
    includeFile(href, doc) {
      if (!doc) {
        doc = document;
      }

      var el = doc.createElement("link");
      el.type = "text/css";
      el.rel = "stylesheet";
      el.href = href;

      var head = doc.getElementsByTagName("head")[0];
      head.appendChild(el);

      if (doc === document) {
        this.__documents.forEach(other => this.includeFile(el.href, other));
      }
    },

    /**
     * Create a new Stylesheet node and append it to the document
     *
     * @param text {String?} optional string of css rules
     * @return {StyleSheet} the generates stylesheet element
     */
    createElement(text) {
      if (qx.core.Environment.get("html.stylesheet.createstylesheet")) {
        var sheet = document.createStyleSheet();

        if (text) {
          sheet.cssText = text;
        }

        return sheet;
      } else {
        var elem = document.createElement("style");
        elem.type = "text/css";

        if (text) {
          elem.appendChild(document.createTextNode(text));
        }

        document.getElementsByTagName("head")[0].appendChild(elem);
        this.__documents.forEach(doc => this.__copySheet(elem.sheet, doc));
        return elem.sheet;
      }
    },

    /**
     * Insert a new CSS rule into a given Stylesheet
     *
     * @param sheet {Object} the target Stylesheet object
     * @param selector {String} the selector
     * @param entry {String} style rule
     */
    addRule(sheet, selector, entry) {
      if (qx.core.Environment.get("qx.debug")) {
        var msg =
          "qx.bom.Stylesheet.addRule: The rule '" +
          entry +
          "' for the selector '" +
          selector +
          "' must not be enclosed in braces";
        qx.core.Assert.assertFalse(/^\s*?\{.*?\}\s*?$/.test(entry), msg);
      }

      if (qx.core.Environment.get("html.stylesheet.insertrule")) {
        sheet.insertRule(selector + "{" + entry + "}", sheet.cssRules.length);
      } else {
        sheet.addRule(selector, entry);
      }
      this.__forEachCopy(sheet, copy => this.addRule(copy, selector, entry));
    },

    /**
     * Remove a CSS rule from a stylesheet
     *
     * @param sheet {Object} the Stylesheet
     * @param selector {String} the Selector of the rule to remove
     */
    removeRule(sheet, selector) {
      if (qx.core.Environment.get("html.stylesheet.deleterule")) {
        var rules = sheet.cssRules;
        var len = rules.length;

        for (var i = len - 1; i >= 0; --i) {
          if (rules[i].selectorText == selector) {
            sheet.deleteRule(i);
          }
        }
      } else {
        var rules = sheet.rules;
        var len = rules.length;

        for (var i = len - 1; i >= 0; --i) {
          if (rules[i].selectorText == selector) {
            sheet.removeRule(i);
          }
        }
      }
      this.__forEachCopy(sheet, copy => this.removeRule(copy, selector));
    },

    /**
     * Insert a complete CSS rule at the end of a stylesheet. In contrast to
     * {@link #addRule}, this works for at-rules such as `@font-face`.
     *
     * @param sheet {CSSStyleSheet} the target stylesheet
     * @param rule {String} the rule with its braces
     */
    insertRule(sheet, rule) {
      sheet.insertRule(rule, sheet.cssRules.length);
      this.__forEachCopy(sheet, copy => this.insertRule(copy, rule));
    },

    /**
     * Remove the given sheet from its owner.
     * @param sheet {Object} the stylesheet object
     */
    removeSheet(sheet) {
      this.__forEachCopy(sheet, copy => copy.ownerNode.remove());
      var owner = sheet.ownerNode ? sheet.ownerNode : sheet.owningElement;
      qx.dom.Element.removeChild(owner, owner.parentNode);
    },

    /**
     * Remove all CSS rules from a stylesheet
     *
     * @param sheet {Object} the stylesheet object
     */
    removeAllRules(sheet) {
      if (qx.core.Environment.get("html.stylesheet.deleterule")) {
        var rules = sheet.cssRules;
        var len = rules.length;

        for (var i = len - 1; i >= 0; i--) {
          sheet.deleteRule(i);
        }
      } else {
        var rules = sheet.rules;
        var len = rules.length;

        for (var i = len - 1; i >= 0; i--) {
          sheet.removeRule(i);
        }
      }
      this.__forEachCopy(sheet, copy => this.removeAllRules(copy));
    },

    /**
     * Add an import of an external CSS file to a stylesheet
     *
     * @param sheet {Object} the stylesheet object
     * @param url {String} URL of the external stylesheet file
     */
    addImport(sheet, url) {
      if (qx.core.Environment.get("html.stylesheet.addimport")) {
        sheet.addImport(url);
      } else {
        sheet.insertRule('@import "' + url + '";', sheet.cssRules.length);
      }
      this.__forEachCopy(sheet, copy => this.addImport(copy, url));
    },

    /**
     * Removes an import from a stylesheet
     *
     * @param sheet {Object} the stylesheet object
     * @param url {String} URL of the imported CSS file
     */
    removeImport(sheet, url) {
      if (qx.core.Environment.get("html.stylesheet.removeimport")) {
        var imports = sheet.imports;
        var len = imports.length;

        for (var i = len - 1; i >= 0; i--) {
          if (
            imports[i].href == url ||
            imports[i].href == qx.util.Uri.getAbsolute(url)
          ) {
            sheet.removeImport(i);
          }
        }
      } else {
        var rules = sheet.cssRules;
        var len = rules.length;

        for (var i = len - 1; i >= 0; i--) {
          if (rules[i].href == url) {
            sheet.deleteRule(i);
          }
        }
      }
      this.__forEachCopy(sheet, copy => this.removeImport(copy, url));
    },

    /**
     * Remove all imports from a stylesheet
     *
     * @param sheet {Object} the stylesheet object
     */
    removeAllImports(sheet) {
      if (qx.core.Environment.get("html.stylesheet.removeimport")) {
        var imports = sheet.imports;
        var len = imports.length;

        for (var i = len - 1; i >= 0; i--) {
          sheet.removeImport(i);
        }
      } else {
        var rules = sheet.cssRules;
        var len = rules.length;

        for (var i = len - 1; i >= 0; i--) {
          if (rules[i].type == rules[i].IMPORT_RULE) {
            sheet.deleteRule(i);
          }
        }
      }
      this.__forEachCopy(sheet, copy => this.removeAllImports(copy));
    }
  }
});
