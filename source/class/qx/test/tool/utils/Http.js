/* ************************************************************************

   qooxdoo - the new era of web development

   http://qooxdoo.org

   License:
     MIT: https://opensource.org/licenses/MIT
     See the LICENSE file in the project's top-level directory for details.

************************************************************************ */

const http = require("http");

/**
 * Tests downloads against a local server
 */
qx.Class.define("qx.test.tool.utils.Http", {
  extend: qx.dev.unit.TestCase,

  members: {
    /** @type {Integer} the original delay between two attempts */
    __delay: null,

    setUp() {
      this.__delay = qx.tool.utils.Http.FETCH_RETRY_DELAY;
      qx.tool.utils.Http.FETCH_RETRY_DELAY = 1;
    },

    tearDown() {
      qx.tool.utils.Http.FETCH_RETRY_DELAY = this.__delay;
    },

    /**
     * Downloads JSON from a server which gives one answer after the other, and repeats the last one
     *
     * @param {Array<{status: Integer, body: String}>} answers
     * @return {Promise<{data: Object|null, error: Error|null, requests: Integer}>}
     */
    async __download(answers) {
      let requests = 0;
      const server = http.createServer((req, res) => {
        const answer = answers[Math.min(requests++, answers.length - 1)];
        res.writeHead(answer.status, { Connection: "close" });
        res.end(answer.body);
      });
      await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
      let data = null;
      let error = null;
      try {
        const url = `http://127.0.0.1:${server.address().port}/cache.json`;
        data = await qx.tool.utils.Http.fetch(url, response => response.json());
      } catch (ex) {
        error = ex;
      } finally {
        await new Promise(resolve => server.close(resolve));
      }
      return { data, error, requests };
    },

    async testFetch() {
      const { data, requests } = await this.__download([{ status: 200, body: '{"a":1}' }]);
      this.assertEquals(1, data.a);
      this.assertEquals(1, requests);
    },

    async testFetchRetriesAfterErrorPage() {
      const { data, requests } = await this.__download([
        { status: 200, body: '<?xml version="1.0"?><Error/>' },
        { status: 403, body: '<?xml version="1.0"?><Error/>' },
        { status: 200, body: '{"a":1}' }
      ]);
      this.assertEquals(1, data.a);
      this.assertEquals(3, requests);
    },

    async testFetchGivesUp() {
      const { error, requests } = await this.__download([{ status: 503, body: "" }]);
      this.assertEquals(qx.tool.utils.Http.FETCH_ATTEMPTS, requests);
      this.assertTrue(error.message.includes("/cache.json: HTTP 503"), error.message);
    },

    async testFetchDoesNotRetryMissingUrl() {
      const { error, requests } = await this.__download([{ status: 404, body: "" }]);
      this.assertEquals(1, requests);
      this.assertTrue(error.message.includes("HTTP 404"), error.message);
    }
  }
});
