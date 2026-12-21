// Test helpers: load the extension's scripts into a fresh context with mocked WebExtension APIs.
import vm from 'node:vm';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {handle, host} from './fakehost.mjs';

export const SRC = process.env.YTVADFIX_SRC || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'src');
export const MB = 1 << 20;
export const delay = ms => new Promise(r => setTimeout(r, ms));
export const messages = JSON.parse(fs.readFileSync(path.join(SRC, '_locales/en/messages.json'), 'utf8'));

// deterministic content: any byte can be checked against its offset
export const content = (a, n) => {
  const b = new Uint8Array(n);
  for (let i = 0; i < n; i += 1) {
    b[i] = ((a + i) * 7 + ((a + i) >> 12)) & 255;
  }
  return b;
};
export const intact = (file, size) => {
  const b = fs.readFileSync(file);
  return b.length === size && Buffer.compare(b, Buffer.from(content(0, size))) === 0;
};

// a new temporary folder; all of them are deleted when the test file ends (some hold 250 MB files)
const made = [];
process.on('exit', () => made.forEach(d => fs.rmSync(d, {recursive: true, force: true})));
// stopped (Ctrl+C, a CI timeout): clean up too, through 'exit'
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, () => process.exit(130));
}
export const tmpdir = name => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'ytvadfix-' + name + '-'));
  made.push(d);
  return d;
};

// a fresh global, like a background page; `extra` are its globals
export function context(extra = {}) {
  const blobs = new Map();
  class TestURL extends URL {
    static createObjectURL(b) {
      const u = 'blob:test/' + Math.random();
      blobs.set(u, b);
      return u;
    }
    static revokeObjectURL(u) {
      blobs.delete(u);
    }
  }
  const g = {
    console, setTimeout, clearTimeout, setInterval, clearInterval, queueMicrotask, structuredClone,
    URL: TestURL, URLSearchParams, Blob, Headers, ReadableStream, TextEncoder, TextDecoder,
    AbortController, DOMException, __blobs: blobs,
    ...extra
  };
  g.window = g;
  g.self = g;
  vm.createContext(g);
  return g;
}
export const load = (g, file) => vm.runInContext(fs.readFileSync(path.join(SRC, file), 'utf8'), g, {filename: file});

// chrome.downloads writing into `dir`; with saveAs the file goes to dir/Chosen (the "Save as" dialog),
// under the name options.saveAsName if set (the user typed another one), or the dialog is closed
// when options.closeDialog is set. A complete item has fileSize, bytesReceived and exists, as in
// Firefox.
export function downloads(dir, options = {}) {
  let listeners = [];
  let nid = 0;
  const items = {};
  const dialogs = [];
  const chosen = path.join(dir, 'Chosen');
  fs.mkdirSync(chosen, {recursive: true});
  const emit = (id, current) => {
    items[id].state = current;
    listeners.forEach(l => l({id, state: {current}}));
  };
  const api = {
    onChanged: {
      addListener: f => listeners.push(f),
      removeListener: f => listeners = listeners.filter(x => x !== f)
    },
    download(o, cb) {
      if (o.saveAs) {
        dialogs.push(o.filename);
        if (options.closeDialog) {
          api.lastError = {message: 'Download canceled by the user'};
          return setTimeout(() => cb(undefined));
        }
      }
      const id = ++nid;
      const folder = o.saveAs ? chosen : dir;
      const wanted = o.saveAs && options.saveAsName ? options.saveAsName : o.filename;
      let name = wanted;
      for (let i = 1; fs.existsSync(path.join(folder, name)); i += 1) {
        name = wanted.replace(/(\.\w+)?$/, `(${i})$1`);
      }
      items[id] = {id, filename: path.join(folder, name), mime: 'x', state: 'in_progress'};
      if (options.onDownload) {
        options.onDownload(o, items[id]);
      }
      cb(id);
      (async () => {
        const blob = options.blobs.get(o.url);
        const data = new Uint8Array(await blob.arrayBuffer());
        await delay(5);
        if (!items[id] || items[id].state !== 'in_progress') {
          return;
        }
        fs.writeFileSync(items[id].filename, data);
        Object.assign(items[id], {fileSize: data.length, bytesReceived: data.length, exists: true});
        emit(id, 'complete');
      })();
    },
    search: ({id}, cb) => cb(items[id] ? [{...items[id]}] : []),
    cancel(id, cb) {
      if (items[id] && items[id].state === 'in_progress') {
        items[id].state = 'interrupted';
      }
      cb && cb();
    },
    removeFile(id, cb) {
      if (items[id] && fs.existsSync(items[id].filename)) {
        fs.unlinkSync(items[id].filename);
      }
      cb && cb();
    },
    erase({id}, cb) {
      delete items[id];
      cb && cb();
    },
    show() {},
    showDefaultFolder() {}
  };
  return {api, items, dialogs, chosen};
}

// chrome.runtime.sendNativeMessage with the native host `native`: true or 'host' (the extension's
// own host), 'legacy' (only the old native client 1.x), 'legacy-0.9' (old client 0.9.x), false (none)
export function nativeRuntime(native = true) {
  const runtime = {
    lastError: null,
    sendNativeMessage(name, msg, cb) {
      const answer = r => setTimeout(() => cb(JSON.parse(JSON.stringify(r))));
      if ((native === true || native === 'host') && name === 'io.github.noink.video_audio_extractor_helper') {
        return host(msg, answer);
      }
      if (String(native).startsWith('legacy') && name === 'com.add0n.node') {
        return handle(msg, native === 'legacy-0.9', answer);
      }
      setTimeout(() => {
        runtime.lastError = {message: 'No such native application ' + name};
        cb(undefined);
        runtime.lastError = null;
      });
    }
  };
  return runtime;
}

// a context for download.js (+ native.js), with chrome.downloads and an optional native host
export function downloadContext(dir, {native = true, closeDialog = false, onDownload, saveAsName} = {}) {
  const g = context();
  const dl = downloads(dir, {blobs: g.__blobs, closeDialog, onDownload, saveAsName});
  const runtime = nativeRuntime(native);
  // download.save reads chrome.runtime.lastError, the mock sets downloads.lastError
  Object.defineProperty(runtime, 'lastError', {
    get: () => dl.api.lastError || runtime._lastError || null,
    set: v => runtime._lastError = v
  });
  dl.api.lastError = null;
  const origDownload = dl.api.download;
  dl.api.download = (o, cb) => origDownload(o, id => {
    cb(id);
    dl.api.lastError = null;
  });
  g.chrome = {runtime, downloads: dl.api};
  load(g, 'native.js');
  load(g, 'data/pattern.js');
  load(g, 'download.js');
  return {g, download: g.download, dl};
}

// fake googlevideo: range requests answered with content(); `hooks(info)` may return a Response
// (or throw) to simulate trouble; info = {start, end, n (attempt for this start), url, signal}
export function googlevideo(hooks = () => null, {chunk = MB, wait = 2} = {}) {
  const seen = new Map();
  const log = [];
  const fetch = async (u, o = {}) => {
    const url = new URL(u);
    const [start, end] = url.searchParams.get('range').split('-').map(Number);
    const n = (seen.get(start) || 0) + 1;
    seen.set(start, n);
    log.push({start, end, n, url: u});
    await delay(wait);
    if (o.signal && o.signal.aborted) {
      throw new DOMException('aborted', 'AbortError');
    }
    const special = await hooks({start, end, n, url, signal: o.signal});
    if (special) {
      return special;
    }
    const len = end - start + 1;
    let sent = 0;
    return {
      ok: true,
      status: 200,
      headers: new Headers({'content-length': String(len)}),
      body: new ReadableStream({
        async pull(c) {
          if (o.signal && o.signal.aborted) {
            return c.error(new DOMException('aborted', 'AbortError'));
          }
          if (sent >= len) {
            return c.close();
          }
          await delay(wait);
          const k = Math.min(chunk, len - sent);
          c.enqueue(content(start + sent, k));
          sent += k;
        }
      })
    };
  };
  return {fetch, log};
}

export const format = (itag, size, extra = {}) => ({
  itag,
  mimeType: itag === 140 ? 'audio/mp4; codecs="mp4a.40.2"' : 'video/mp4; codecs="avc1.640028"',
  container: 'mp4',
  qualityLabel: '1080p',
  audioBitrate: itag === 140 ? 128 : null,
  contentLength: String(size),
  url: `https://r1.googlevideo.com/videoplayback?itag=${itag}&expire=1`,
  ...extra
});
