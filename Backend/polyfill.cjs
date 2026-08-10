// Node 18 polyfill — undici v7 (bundled by cheerio 1.1) requires globalThis.File
// which was added in Node 20. This shim uses the File class from Node's buffer module.
if (!globalThis.File) {
  try { const { File } = require('buffer'); globalThis.File = File; } catch {}
}
