/* ************************************************************************

   qooxdoo - the new era of web development

   http://qooxdoo.org

   Copyright:
     2017 Christian Boulanger and others

   License:
     MIT: https://opensource.org/licenses/MIT
     See the LICENSE file in the project"s top-level directory for details.

   Authors:
     * Henner Kollmann (hkollmann)

************************************************************************ */

const { ESLint } = require("eslint");
const fs = qx.tool.utils.Promisify.fs;
const path = require("path");
const { replaceInFile } = require("replace-in-file");

qx.Class.define("qx.tool.compiler.cli.commands.Lint", {
  extend: qx.tool.compiler.cli.Command,

  statics: {
    /** {String} pattern for the names of the decorators, for the ESLint rule `new-cap` */
    DECORATOR_NAMES: "^qx\\.define\\.",

    async createCliCommand(clazz = this) {
      let cmd = await qx.tool.compiler.cli.Command.createCliCommand(clazz);
      cmd.set({
        name: "lint",
        description: "runs eslint on the current application or as set of single files."
      });

      cmd.addArgument(
        new qx.tool.cli.Argument("files").set({
          description: "files to lint",
          array: true,
          type: "string"
        })
      );

      cmd.addFlag(
        new qx.tool.cli.Flag("fix").set({
          description: "runs eslint with --fix",
          type: "boolean",
          value: false
        })
      );

      cmd.addFlag(
        new qx.tool.cli.Flag("fix-jsdoc-params").set({
          description: "changes the order or @param name and {Type} to make it compatible for the generator ('name-first') or with JSDoc linting ('type-first').",
          type: ["off", "name-first", "type-first"],
          value: "off"
        })
      );

      cmd.addFlag(
        new qx.tool.cli.Flag("use-eslintrc").set({
          description: "Use the .eslintrc file for configuration, if it exists",
          type: "boolean",
          value: true
        })
      );

      cmd.addFlag(
        new qx.tool.cli.Flag("cache").set({
          description: "operate only on changed files",
          type: "boolean",
          value: false
        })
      );

      cmd.addFlag(
        new qx.tool.cli.Flag("warn-as-error").set({
          shortCode: "w",
          description: "handle warnings as error",
          type: "boolean",
          value: false
        })
      );

      cmd.addFlag(
        new qx.tool.cli.Flag("print-config").set({
          shortCode: "p",
          description: "print the eslint configuration",
          type: "boolean",
          value: false
        })
      );

      cmd.addFlag(
        new qx.tool.cli.Flag("format").set({
          shortCode: "f",
          description:
            'use a specific output format (default "codeframe", or "compact" for more than 150 problems)',
          type: "string"
        })
      );

      cmd.addFlag(
        new qx.tool.cli.Flag("outputFile").set({
          shortCode: "o",
          description: "specify file to which the report will be written",
          type: "string"
        })
      );

      return cmd;
    }
  },

  members: {
    async process() {
      let files = this.argv.files || [];
      if (files.length === 0) {
        files.push("source/class/**/*.js");
      }
      for (let i = 0; i < files.length; i++) {
        files[i] = path.join(process.cwd(), files[i]);
      }

      await this.__applyFixes(files);

      let helperFilePath = require.main.path;
      while (true) {
        if (await fs.existsAsync(path.join(helperFilePath, "node_modules"))) {
          break;
        }
        helperFilePath = path.dirname(helperFilePath);
      }

      let config = this.getCompilerApi().getConfiguration();
      let eslintConfig = config.eslintConfig || {};

      // Convert legacy format to flat format first
      let flatConfigInput = await this.__convertToFlatConfig(eslintConfig, config);

      // Process flat format configuration
      let flatConfig = await this.__processFlatConfig(flatConfigInput, helperFilePath, config);

      let linter = new ESLint({
        cwd: process.cwd(),
        cache: this.argv.cache || false,
        overrideConfig: flatConfig,
        fix: this.argv.fix,
        overrideConfigFile: true
      });

      if (this.argv.printConfig) {
        const fileConfig = await linter.calculateConfigForFile(files[0]);
        qx.tool.compiler.Console.info(JSON.stringify(fileConfig, null, "  "));
      } else {
        let report = await linter.lintFiles(files);
        report.errorCount = 0;
        report.warningCount = 0;
        for (const r of report) {
          report.errorCount += r.errorCount;
          report.warningCount += r.warningCount;
        }
        if (this.argv.fix) {
          await ESLint.outputFixes(report);
        }
        if (report.errorCount > 0 || report.warningCount > 0) {
          let outputFormat = this.argv.format || "codeframe";
          // If there are too many errors, the pretty formatter is appallingly slow so if the
          // user has not specified a format, change to compact mode
          const maxDefaultFormatErrorCount = 150;
          if (
            report.errorCount + report.warningCount >
            maxDefaultFormatErrorCount
          ) {
            if (!this.argv.format) {
              qx.tool.compiler.Console.info(
                `Total errors and warnings exceed ${maxDefaultFormatErrorCount}, switching to "compact" style report`
              );

              outputFormat = "compact";
            } else {
              qx.tool.compiler.Console.info(
                `Total errors and warnings exceed ${maxDefaultFormatErrorCount}, the report may take some time to generate.`
              );
            }
          }
          const formatter = await linter.loadFormatter(
            this.__resolveFormatter(outputFormat)
          );
          const s = formatter.format(report);
          if (this.argv.outputFile) {
            if (this.argv.verbose) {
              qx.tool.compiler.Console.info(
                `Report to be written to ${this.argv.outputFile}`
              );
            }
            await fs
              .writeFileAsync(this.argv.outputFile, s, "UTF-8")
              .then(() => {
                if (this.argv.verbose) {
                  qx.tool.compiler.Console.info(
                    `Report written to ${this.argv.outputFile}`
                  );
                }
              })
              .catch(e =>
                qx.tool.compiler.Console.error(
                  `Error writing report to ${this.argv.outputFile}:` + e.message
                )
              );
          } else if (report.errorCount > 0 || this.argv.warnAsError) {
            throw new qx.tool.utils.Utils.UserError(s);
          } else {
            qx.tool.compiler.Console.info(s);
          }
        } else {
          qx.tool.compiler.Console.info("No errors found!");
        }
      }
    },

    /**
     * Resolves a formatter installed with the compiler, such as the default
     * "codeframe" or "checkstyle", to its path. ESLint looks a formatter name
     * up from its cwd, which is the project, so any other name is passed on
     * unchanged and ESLint resolves it as before.
     *
     * @param {String} name the formatter named by --format
     * @return {String} the path of the compiler's formatter, or the name
     */
    __resolveFormatter(name) {
      try {
        return require.resolve("eslint-formatter-" + name);
      } catch (e) {
        return name;
      }
    },


    __resolveConfigPkg(name) {
      if (name.startsWith('@')) {
        // Scoped: @scope/foo/bar → @scope/eslint-config-foo/bar
        const parts = name.split('/');
        const scope = parts[0];
        const pkg = parts[1];
        const rest = parts.slice(2).join('/');
        const base = pkg.startsWith('eslint-config-') ? pkg : `eslint-config-${pkg}`;
        return rest ? `${scope}/${base}/${rest}` : `${scope}/${base}`;
      }
      // Unscoped: foo → eslint-config-foo
      return name.startsWith('eslint-config-') ? name : `eslint-config-${name}`;
    },
    /**
     * Convert legacy ESLint configuration to flat format
     * @param {Object|Array} eslintConfig - ESLint configuration
     * @param {Object} config - Full configuration object
     * @return {Promise<Array>} Flat configuration array
     */
    async __convertToFlatConfig(eslintConfig, config) {
      // If already flat format, return as-is
      if (Array.isArray(eslintConfig)) {
        return eslintConfig;
      }

      // Convert legacy format to flat format
      let flatConfig = [];
      let lintOptions = { ...eslintConfig };


      // Set defaults
      lintOptions.extends = lintOptions.extends || ["@qooxdoo/qx/browser"];
      // Patch for new syntax. Name resolution in Eslint 9 do not work any longer
      for (let i = 0; i < lintOptions.extends.length; i++) {
        lintOptions.extends[i] = this.__resolveConfigPkg(lintOptions.extends[i]);
      }

      lintOptions.globals = Object.assign(
        lintOptions.globals || {},
        await this.__addGlobals(config)
      );

      // Add ignores config object
      let standardIgnores = [
        "compiled/**",
        "node_modules/**",
        "source/boot/**",
        "source/resource/**",
        "source/translation/**"
      ];
      let customIgnores = lintOptions.ignorePatterns || [];
      let allIgnores = [...standardIgnores, ...customIgnores];

      if (allIgnores.length > 0) {
        flatConfig.push({
          ignores: allIgnores
        });
      }

      // Add main config object - use requires instead of extends for flat config
      let mainConfig = {
        requires: lintOptions.extends
      };

      if (lintOptions.globals && Object.keys(lintOptions.globals).length > 0) {
        mainConfig.languageOptions = {
          ...(lintOptions.ecmaVersion && { ecmaVersion: lintOptions.ecmaVersion }),
          globals: lintOptions.globals
        };
      }

      if (lintOptions.linterOptions) {
        mainConfig.linterOptions = lintOptions.linterOptions;
      }

      if (lintOptions.rules && Object.keys(lintOptions.rules).length > 0) {
        mainConfig.rules = lintOptions.rules;
      }

      flatConfig.push(mainConfig);

      return flatConfig;
    },

    /**
     * Process flat format ESLint configuration
     * @param {Array} flatConfigInput - Flat configuration array
     * @param {String} helperFilePath - Helper file path for Babel
     * @param {Object} config - Full configuration object
     * @return {Promise<Array>} Processed flat configuration
     */
    async __processFlatConfig(flatConfigInput, helperFilePath, config) {
      let flatConfig = [];

      // The rules for ES6 classes are added once, after the first shared configuration, so that the project's
      // own rules take precedence
      let nativeClassItem = flatConfigInput.find(item => item.requires) || flatConfigInput.find(item => !item.ignores);
      for (let configItem of flatConfigInput) {
        // Handle both extends and requires (support both legacy and flat config syntax)
        if (configItem.requires) {
          for (let extendConfig of configItem.requires) {
            try {
              let importedConfig = require(extendConfig);
              if (Array.isArray(importedConfig)) {
                flatConfig.push(...importedConfig);
              } else {
                flatConfig.push(importedConfig);
              }
            } catch (err) {
              qx.tool.compiler.Console.warn(`Failed to load extends config '${extendConfig}': ${err.message}`);
            }
          }
        }
        if (configItem === nativeClassItem) {
          flatConfig.push(this.__getNativeClassRules());
        }

        // Create processed config without extends/requires
        let processedConfig = { ...configItem };
        delete processedConfig.extends;
        delete processedConfig.requires;

        // Add default parser settings if languageOptions exist or need to be created
        if (processedConfig.languageOptions || !configItem.ignores) {
          processedConfig.languageOptions = {
            parser: require("@babel/eslint-parser"),
            parserOptions: {
              requireConfigFile: false,
              babelOptions: {
                cwd: helperFilePath,
                plugins: ["@babel/plugin-syntax-jsx"],
                parserOpts: {
                  allowSuperOutsideMethod: true,
                  plugins: ["decorators", "decoratorAutoAccessors"]
                }
              },
              sourceType: "script",
              ...(processedConfig.languageOptions?.parserOptions || {})
            },
            ...(processedConfig.languageOptions?.ecmaVersion && { ecmaVersion: processedConfig.languageOptions.ecmaVersion }),
            globals: {
              ...await this.__addGlobals(config),
              ...(processedConfig.languageOptions?.globals || {})
            }
          };
        }

        flatConfig.push(processedConfig);
      }

      flatConfig = [this.__getNativeClassDefaults(), ...flatConfig.map(item => this.__allowDecoratorNames(item))];

      // Ensure we have ignores if none were provided
      let hasIgnores = flatConfig.some(config => config.ignores);
      if (!hasIgnores) {
        flatConfig.unshift({
          ignores: [
            "compiled/**",
            "node_modules/**",
            "source/boot/**",
            "source/resource/**",
            "source/translation/**"
          ]
        });
      }

      return flatConfig;
    },

    /**
     * Returns what has to come before all other items of the configuration: `new-cap` stays switched off, but if
     * a later item switches it on without options, ESLint uses the options given here
     *
     * @return {Object} item of a flat configuration
     */
    __getNativeClassDefaults() {
      return {
        rules: {
          "new-cap": ["off", { capIsNewExceptionPattern: this.constructor.DECORATOR_NAMES }]
        }
      };
    },

    /**
     * Allows the decorators, which are functions with capitalized names, if an item of the configuration has
     * its own options for the rule `new-cap`. Does not change whether the rule is switched on.
     *
     * @param {Object} configItem item of a flat configuration, which is not modified
     * @return {Object} item of a flat configuration
     */
    __allowDecoratorNames(configItem) {
      const rule = configItem.rules?.["new-cap"];
      if (!Array.isArray(rule) || !rule[1]) {
        return configItem;
      }
      const [severity, options] = rule;
      const decoratorNames = this.constructor.DECORATOR_NAMES;
      const pattern = options.capIsNewExceptionPattern;
      const capIsNewExceptionPattern = pattern ? `(?:${pattern})|(?:${decoratorNames})` : decoratorNames;
      return {
        ...configItem,
        rules: { ...configItem.rules, "new-cap": [severity, { ...options, capIsNewExceptionPattern }] }
      };
    },

    /**
     * Returns the rules for ES6 classes with the decorator `@qx.define.Class`. ESLint accepts the plugin
     * only once in a configuration.
     *
     * @return {Object} item of a flat configuration
     */
    __getNativeClassRules() {
      return {
        plugins: {
          "qx-native-class": {
            rules: {
              // The class is used through its full name, so `no-unused-vars` must not report it
              "uses-class": {
                create(context) {
                  return {
                    ClassDeclaration(node) {
                      const { sourceCode } = context;
                      const isQxClass = (node.decorators || []).some(
                        ({ expression }) =>
                          expression.type === "CallExpression" && sourceCode.getText(expression.callee) === "qx.define.Class"
                      );

                      if (isQxClass && node.id) {
                        sourceCode.markVariableAsUsed(node.id.name, node.parent);
                      }
                    }
                  };
                }
              }
            }
          }
        },

        rules: {
          "qx-native-class/uses-class": "error",
          // Not checked for the members of `qx.Class.define` either
          "class-methods-use-this": "off"
        }
      };
    },

    /**
     * Scan all libraries and add the namespace to globals
     * @param {Object} data
     * @return {Promise<void>}
     */
    async __addGlobals(data) {
      let result = {};
      if (data.libraries) {
        await qx.Promise.all(
          data.libraries.map(async dir => {
            let lib = await qx.tool.compiler.app.Library.createLibrary(dir);
            let s = lib.getNamespace();
            let libs = s.split(".");
            result[libs[0]] = false;
          })
        );
      }
      return result;
    },

    /**
     * Apply fixes before linting code
     * @return {Promise<void>}
     * @private
     */
    async __applyFixes(files) {
      const fixParams = this.argv.fixJsdocParams;
      if (fixParams && fixParams !== "off") {
        const regex =
          fixParams === "type-first"
            ? /@param\s+([\w$]+)\s+({[\w|[\]{}<>?. ]+})/g
            : /@param\s+({[\w|[\]{}<>?. ]+})\s+([\w$]+)/g;
        let replaceInFiles = {
          files: files,
          from: regex,
          to: "@param $2 $1"
        };

        await replaceInFile(replaceInFiles);
      }
    }
  }
});
