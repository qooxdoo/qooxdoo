const fs = require("fs");
const path = require("path");

qx.Class.define("qx.tool.compiler.targets.meta.HotDeploy", {
  extend: qx.core.Object,

  construct(maker) {
    super();
    this.__maker = maker;
    maker.addListener("writingApplications", this.__onWritingApplications, this);
    this.__syncDatabase = {};
  },

  properties: {
    /** Where to deploy the files */
    destination: {
      check: "String",
      apply: "_applyDestination"
    },

    /** SSH key to use for the deployment */
    sshKey: {
      init: null,
      nullable: true,
      check: "String"
    },

    /** Command to execute on the remote server after deployment */
    command: {
      init: null,
      nullable: true,
      check: "String"
    },

    /** Whether to output verbose logs */
    verbose: {
      init: false,
      check: "Boolean"
    }
  },

  members: {
    /** @type{Object<String, Boolean>} list of files to be copied during deploy */
    __requiredFiles: null,

    /** @type{Object<String, Boolean>} list of files that have been written to disk */
    __writtenFiles: null,

    /** @type{Object} SSH configuration for the deployment, passed to ssh2 `Client.connect` */
    __sshConfig: null,

    /** @type{String} The resolved destination path for the deployment */
    __destinationPath: null,

    /**
     * @typedef {Object} FileInfo
     * @property {String} sha The SHA hash of the file
     *
     * @type{Object<String,FileInfo>} Mapping of file paths to their corresponding file information.
     */
    __syncDatabase: null,

    /**
     * Apply for `destination` property.
     */
    _applyDestination(dest) {
      if (dest.startsWith("ssh://")) {
        dest = dest.substring("ssh://".length);
        let m = dest.match(/^([^:@]+)(:(.+))?@(.*)$/);
        let username = null;
        let password = null;
        if (m) {
          username = m[1];
          password = m[3] ? m[3] : null;
          dest = m[4];
        }
        m = dest.match(/^([^:/]+)(:([0-9]+))?(.*)$/);
        let host = null;
        let port = null;
        let destinationPath = null;
        if (m) {
          host = m[1];
          port = m[3] ? parseInt(m[3], 10) : null;
          destinationPath = m[4];
        } else {
          throw new Error("Invalid SSH destination format: " + this.getDestination());
        }

        this.__sshConfig = {
          host
        };
        if (port !== null) {
          this.__sshConfig.port = port;
        }
        if (username !== null) {
          this.__sshConfig.username = username;
        }
        if (password !== null) {
          this.__sshConfig.password = password;
        }
        if (destinationPath[destinationPath.length - 1] !== "/") {
          destinationPath = destinationPath + "/";
        }
        this.__destinationPath = destinationPath || "";
      } else {
        this.__sshConfig = null;
        this.__destinationPath = dest;
      }
    },

    /**
     * Event handler for when the maker is about to write applications.
     */
    __onWritingApplications() {
      this.__requiredFiles = {};
      this.__writtenFiles = {};
    },

    /**
     * Figures ouyt the destination filename for the given source filename.
     *
     * @param {String} filename
     * @returns {String} The resolved destination filename.
     */
    __getDestinationFilename(filename) {
      let targetPrefix = this.__maker.getTarget().getOutputDir();
      if (filename.startsWith(targetPrefix)) {
        filename = filename.substring(targetPrefix.length);
      }
      if (this.__sshConfig) {
        filename = this.__destinationPath + filename;
      } else {
        filename = path.join(this.__destinationPath, filename);
      }
      return filename;
    },

    /**
     * Syncs all required files to the destination
     */
    async deploy() {
      if (this.__sshConfig) {
        await this.__sendViaSsh();
      } else {
        for (let filename in this.__requiredFiles) {
          if (this.getVerbose()) {
            qx.tool.compiler.Console.getInstance().info("Deploying file: ", filename);
          }
          await qx.tool.utils.Utils.makeParentDir(this.__getDestinationFilename(filename));
          await qx.tool.utils.files.Utils.copyFile(filename, this.__getDestinationFilename(filename));
        }
        if (this.getCommand()) {
          const child_process = require("child_process");
          child_process.spawn("sh", ["-c", this.getCommand()], { stdio: "inherit" });
        }
      }
    },

    /**
     * Syncs the written files to the deployment destination.
     */
    async syncDeploy() {
      if (!this.__writtenFiles || Object.keys(this.__writtenFiles).length === 0) {
        return;
      }

      if (this.__sshConfig) {
        await this.__connectToSsh(async (conn, sftp) => {
          await this.__syncFiles(sftp, this.__writtenFiles);
          this.__writtenFiles = {};
        });
      } else {
        for (let filename in this.__writtenFiles) {
          if (this.getVerbose()) {
            qx.tool.compiler.Console.getInstance().info("Deploying file: ", filename);
          }
          await qx.tool.utils.Utils.makeParentDir(this.__getDestinationFilename(filename));
          await qx.tool.utils.files.Utils.copyFile(filename, this.__getDestinationFilename(filename));
        }
      }
    },

    /**
     * Deploy the tracked files via SSH.
     */
    async __sendViaSsh() {
      await this.__connectToSsh(async (conn, sftp) => {
        await this.__syncFiles(sftp, this.__requiredFiles);
        this.__writtenFiles = {};

        if (this.getVerbose()) {
          qx.tool.compiler.Console.getInstance().info("Executing remote command: ", this.getCommand());
        }

        if (this.getCommand()) {
          await new Promise((resolve, reject) => {
            conn.exec(this.getCommand(), (err, stream) => {
              if (err) {
                reject(err);
                return;
              }
              stream
                .on("close", resolve)
                .on("data", data => {
                  console.log("STDOUT: " + data);
                })
                .stderr.on("data", data => {
                  console.log("STDERR: " + data);
                });
            });
          });
        }
      });
    },

    /**
     * Syncs files to remote server, checking modifiation times to avoid unnecessary transfers.
     *
     * @param {ssh2.SFTP} sftp SFTP client instance.
     * @param {String[]} filenames Array of local filenames to sync to the remote server.
     */
    async __syncFiles(sftp, filenames) {
      const util = require("util");
      const crypto = require("crypto");

      const readdir = util.promisify(sftp.readdir.bind(sftp));
      const open = util.promisify(sftp.open.bind(sftp));
      const close = util.promisify(sftp.close.bind(sftp));
      const mkdir = util.promisify(sftp.mkdir.bind(sftp));
      const unlink = util.promisify(sftp.unlink.bind(sftp));
      const chmod = util.promisify(sftp.chmod.bind(sftp));

      const getShaOfFile = async filename => {
        let data = await fs.readFileAsync(filename);
        let hash = crypto.createHash("sha256");
        hash.setEncoding("hex");
        hash.write(data);
        hash.end();
        let sha = hash.read();
        return sha;
      };

      // Collect a list of directory names that we need to be able to find
      // on the remote system; once we know this, we can ensure that all necessary
      // directories exist remotely and get a list of any files in each directory.
      //
      // It is much faster to get a directory listing once and cache it
      // rather than checking for the existence of each file individually.
      let remoteDirectoryNames = {};
      let targetOutputDir = this.__maker.getTarget().getOutputDir();
      for (let filename in filenames) {
        let parentDir = path.dirname(filename);
        if (parentDir.startsWith(targetOutputDir)) {
          parentDir = parentDir.substring(targetOutputDir.length);
        }
        let segs = parentDir.split(path.sep);
        let tmp = "";
        for (let seg of segs) {
          if (tmp.length) {
            tmp += "/";
          }
          tmp += seg;
          remoteDirectoryNames[tmp] = true;
        }
      }
      remoteDirectoryNames = Object.keys(remoteDirectoryNames).sort();

      let remoteDirectories = {};

      // Gets the contents of a remote directory and caches them in remoteDirectories;
      // it will not re-read the directory if it has already been cached.
      const populateRemoteDirectories = async remoteDirectoryName => {
        let directoryFiles = remoteDirectories[remoteDirectoryName];
        if (!directoryFiles) {
          directoryFiles = remoteDirectories[remoteDirectoryName] = {};
          try {
            let remoteDirContents = await readdir(this.__destinationPath + "/" + remoteDirectoryName);
            for (let file of remoteDirContents) {
              directoryFiles[file.filename] = file;
            }
          } catch (ex) {
            //
          }
        }
      };

      // Ensure that all remote directories exist and that we have a list of files in each one
      // before attempting to upload files.
      for (let remoteDirectoryName of remoteDirectoryNames) {
        let parentDir = path.dirname(remoteDirectoryName);
        await populateRemoteDirectories(parentDir);
        await populateRemoteDirectories(remoteDirectoryName);
        let parentDirFiles = remoteDirectories[parentDir];
        if (parentDirFiles[path.basename(remoteDirectoryName)]) {
          continue;
        }

        try {
          await mkdir(this.__destinationPath + "/" + remoteDirectoryName, {});
        } catch (ex) {
          //
        }
      }

      for (let filename in filenames) {
        let remoteDirectoryName = path.dirname(filename);
        if (remoteDirectoryName.startsWith(targetOutputDir)) {
          remoteDirectoryName = remoteDirectoryName.substring(targetOutputDir.length);
        }
        let remoteFiles = remoteDirectories[remoteDirectoryName];
        let destinationFilename = this.__getDestinationFilename(filename);

        // Check for identical modified time
        let remoteFile = remoteFiles[path.basename(filename)];
        let stat = qx.tool.utils.files.Utils.safeStatSync(filename);
        if (remoteFile) {
          if (!stat) {
            try {
              await unlink(destinationFilename);
            } catch (ex) {
              // Nothing
            }
            continue;
          }
          let localTime = Math.round(stat.mtimeMs / 1000);
          let remoteTime = remoteFile.attrs.mtime;
          if (localTime <= remoteTime) {
            continue;
          }
        }

        // Check for identical file content using SHA; this is not saved to disk, but it is a lot faster
        // than uploading.  The issue is that the make process will often re-write files unnecessarily and
        // end up with identical content, even if the modified time has changed.
        //
        // This is an optimisation which works only when watching for changes and continuously compiling (we
        //  do not try and persist the SHA database to disk)
        let fileSha = await getShaOfFile(filename);
        let fileInfo = this.__syncDatabase[filename];
        if (!fileInfo) {
          fileInfo = this.__syncDatabase[filename] = {};
        }
        if (fileSha === fileInfo.sha) {
          continue;
        }
        fileInfo.sha = fileSha;

        if (this.getVerbose()) {
          qx.tool.compiler.Console.getInstance().info("Deploying file: ", filename);
        }
        let handle = null;
        try {
          handle = await open(destinationFilename, "w", {});
        } catch (ex) {
          qx.tool.compiler.Console.getInstance().error(`Failed to open destination file ${destinationFilename}`, ex);
          continue;
        }
        let ws;
        try {
          ws = sftp.createWriteStream(destinationFilename);
        } catch (ex) {
          qx.tool.compiler.Console.getInstance().error(`Failed to create write stream for ${destinationFilename}`, ex);
          continue;
        }
        let rs = fs.createReadStream(filename);
        let promise = new qx.Promise();
        ws.on("close", () => promise.resolve());
        rs.pipe(ws);
        await promise;
        await close(handle);
        await chmod(destinationFilename, stat.mode);
      }
    },

    /**
     * Connects to SSH and call the provided callback with the SSH connection and SFTP session.
     *
     * @param {AsyncFunction} cb
     */
    async __connectToSsh(cb) {
      const { Client } = require("ssh2");

      let conn = new Client();
      let promise = new qx.Promise();
      conn.on("ready", () => {
        conn.sftp((err, sftp) => {
          if (err) {
            throw err;
          }
          cb(conn, sftp)
            .then(() => {
              conn.end();
              promise.resolve();
            })
            .catch(err => {
              promise.reject(err);
            });
        });
      });
      let sshConfig = qx.lang.Object.clone(this.__sshConfig);
      if (this.getSshKey()) {
        sshConfig.privateKey = this.getSshKey();
      }
      try {
        conn.connect(sshConfig);
      } catch (err) {
        console.error("Failed to connect via SSH:", err);
        process.exit(1);
      }
      await promise;
    },

    /**
     * Called to notify that a file has been written - this is to track files that have been output
     * by the maker as part of the build process.
     *
     * @param {String} filename
     */
    writtenFile(filename) {
      this.__requiredFiles[filename] = true;
      this.__writtenFiles[filename] = true;
    },

    /**
     * Called to notify that a file is required - this is to track files in `transpiled/` which
     * need to be copied across if modified; the `HotDeploy` class is expected to track modification
     * types and determine if is necessary to copy them across.
     *
     * @param {String} filename
     */
    requiredFile(filename) {
      this.__requiredFiles[filename] = true;
    }
  }
});
