qx.Class.define("qx.tool.utils.BabelHelpers", {
  extend: qx.core.Object,

  statics: {
    /**
     * Returns the full name of an ES6 class with the decorator `@qx.define.Class`, which is either
     * the entry `name` of the argument, or the entry `namespace` followed by the name in the class declaration.
     * Without both, it is the name that follows from the path of the file, if the class declaration has the
     * same name as the file.
     *
     * @param {Object} classNode AST node of the class
     * @param {Object?} configNode AST node of the argument of the decorator
     * @param {String?} fileClassName the full name that follows from the path of the file. Only given for
     *  classes at the top level of the file, others can not take their name from it
     * @return {{property: Object?, className: String?}} `property` is the AST node of the entry, null if there
     *  is none or if it is not valid; `className` is null if the name is missing or can only be computed at runtime
     */
    getNativeClassName(classNode, configNode, fileClassName) {
      const properties = (configNode?.properties || []).filter(
        ({ type, key, computed }) => type == "ObjectProperty" && !computed && ["name", "namespace"].includes(key.name || key.value)
      );
      if (!properties.length) {
        // Entries which are not visible here may contain a name
        const isComplete =
          !configNode || (configNode.type == "ObjectExpression" && configNode.properties.every(({ type }) => type != "SpreadElement"));
        const matches = classNode.id && classNode.id.name == fileClassName?.split(".").pop();
        return { property: null, className: isComplete && matches ? fileClassName : null };
      }

      const property = properties[0];
      const isNamespace = property && (property.key.name || property.key.value) == "namespace";
      const literal = property?.value.type == "StringLiteral" ? property.value.value : null;

      if (properties.length != 1 || literal === "" || (isNamespace && !classNode.id)) {
        return { property: null, className: null };
      }
      if (literal === null) {
        return { property, className: null };
      }
      return { property, className: isNamespace ? `${literal}.${classNode.id.name}` : literal };
    },

    /**
     * Helper method that collapses the MemberExpression into a string
     * @param node
     * @returns {string}
     */
    collapseMemberExpression(node) {
      const types = require("@babel/types");

      var done = false;
      function doCollapse(node) {
        if (node.type == "ThisExpression") {
          return "this";
        }
        if (node.type == "Identifier") {
          return node.name;
        }
        if (node.type == "RestElement") {
          return "..." + doCollapse(node.argument);
        }
        if (node.type == "ArrayExpression") {
          var result = [];
          node.elements.forEach(element => result.push(doCollapse(element)));
          return result;
        }
        if (node.type === "StringLiteral") {
          return node.value;
        }
        if (node.type != "MemberExpression") {
          return "(" + node.type + ")";
        }
        if (types.isIdentifier(node.object)) {
          let str = node.object.name;
          if (node.property.name) {
            str += "." + node.property.name;
          } else {
            done = true;
          }
          return str;
        }
        var str;
        if (node.object.type == "ArrayExpression") {
          str = "[]";
        } else {
          str = doCollapse(node.object);
        }
        if (done) {
          return str;
        }
        // `computed` is set if the expression is a subscript, eg `abc[def]`
        if (node.computed) {
          done = true;
        } else if (node.property.name) {
          str += "." + node.property.name;
        } else {
          done = true;
        }
        return str;
      }

      return doCollapse(node);
    },

    /**
     * Helper method that collapses the MemberExpression into a string
     * @param param
     * @param {number} idx
     * @returns {string}
     */
    collapseParam(param, idx) {
      switch (param.type) {
        case "Identifier":
          return param.name;

        case "AssignmentPattern":
          return qx.tool.utils.BabelHelpers.collapseParam(param.left, idx);

        case "RestElement":
          return (
            "..." +
            qx.tool.utils.BabelHelpers.collapseParam(param.argument, idx)
          );

        case "ObjectPattern":
        case "ArrayPattern":
          return `arg${idx}`;
      }

      throw new Error(
        `collapseParam: ${param.type} not useable as a parameter`
      );
    },
    

    /**
     * Extracts and parses JSDoc
     *
     * @param {*} comment
     * @returns
     */
    getJsDoc(comment) {
      if (!comment) {
        return null;
      }
      if (qx.lang.Type.isArray(comment)) {
        comment = comment.slice(-1)[0];
      }
      const result = {
        raw: comment.value?.split("\n")
      };

      const tmp = qx.tool.compiler.jsdoc.Parser.parseComment(comment.value);
      for (const key in tmp) {
        result[key] = tmp[key];
      }

      return result;
    }
  }
});
