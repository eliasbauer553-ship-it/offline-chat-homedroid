'use strict';
// Keep the model protocol separate from the server: untrusted content is data,
// tools are validated by tool-registry and executed only by office-tools.
const { parseModelJson } = require('./tool-registry');
function parseReply(text) { return parseModelJson(text); }
module.exports = { parseReply };
