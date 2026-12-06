/*
 * File-system helpers over the "com.add0n.node" native client.
 *
 * native-client >= 1.0 dropped the "dir", "copy" and "remove" commands this extension used
 * ("The ... command is no longer supported", code -1005). Newer clients run small scripts
 * in a sandbox instead (only with the Node modules listed in "permissions"), so we try that
 * first and fall back to the legacy commands for old clients (<= 0.9.7).
 * Paths travel in "args", never inside the script text.
 *
 * Fix 2026 — not part of the original extension.
 */
'use strict';

{
  const NAME = 'com.add0n.node';

  const send = msg => new Promise(resolve => {
    chrome.runtime.sendNativeMessage(NAME, msg, response => {
      const lastError = chrome.runtime.lastError;
      resolve(response || {
        error: lastError ? lastError.message : 'no response',
        missing: true
      });
    });
  });
  const failed = r => !r || Boolean(r.error) || (r.code !== undefined && r.code !== 0);

  const SCRIPTS = {
    dir: `
      const fs = require('fs');
      try {
        push({code: 0, files: fs.readdirSync(args.path)});
      }
      catch (e) {
        push({code: 1, error: e.message});
      }
      close();
    `,
    remove: `
      const fs = require('fs');
      const errors = [];
      for (const file of args.files) {
        try {
          fs.unlinkSync(file);
        }
        catch (e) {
          errors.push(e.message);
        }
      }
      push(errors.length ? {code: 1, error: errors.join('; ')} : {code: 0});
      close();
    `,
    copy: `
      const fs = require('fs');
      try {
        fs.copyFileSync(args.source, args.target);
        if (args.chmod) {
          try {
            fs.chmodSync(args.target, parseInt(args.chmod, 8));
          }
          catch (e) {}
        }
        push({code: 0});
      }
      catch (e) {
        push({code: 1, error: e.message});
      }
      close();
    `
  };

  // disk mode (Fix 2026): append the downloaded parts to the target (the first part, already on
  // disk), 16 MB at a time, then delete them. Needs native-client 1.x (sandboxed scripts).
  const JOIN = `
    const fs = require('fs');
    try {
      const out = fs.openSync(args.target, 'a');
      const buffer = new Uint8Array(16 * 1024 * 1024);
      try {
        for (const part of args.parts) {
          const fd = fs.openSync(part, 'r');
          try {
            let n;
            while ((n = fs.readSync(fd, buffer, 0, buffer.length, null)) > 0) {
              fs.writeSync(out, buffer, 0, n);
            }
          }
          finally {
            fs.closeSync(fd);
          }
        }
      }
      finally {
        fs.closeSync(out);
      }
      for (const part of args.parts) {
        try {
          fs.unlinkSync(part);
        }
        catch (e) {}
      }
      push({code: 0, target: args.target});
    }
    catch (e) {
      push({code: 1, error: e.message});
    }
    close();
  `;

  // options page (Fix 2026): what is at a path, to check the FFmpeg path before running it
  const STAT = `
    const fs = require('fs');
    try {
      const s = fs.statSync(args.path);
      push({code: 0, exists: true, file: s.isFile(), dir: s.isDirectory()});
    }
    catch (e) {
      push({code: 0, exists: false, error2: e.code || e.message});
    }
    close();
  `;

  const run = async (cmd, args) => {
    const modern = await send({
      permissions: ['fs'],
      args,
      script: SCRIPTS[cmd]
    });
    // the native client is not installed, or does not allow this extension's ID
    if (modern.missing) {
      return modern;
    }
    if (failed(modern) === false) {
      return modern;
    }
    // old native client (no sandbox support): use the legacy command
    if (modern.code === -1006 || modern.code === undefined) {
      return send(Object.assign({cmd}, args));
    }
    return modern;
  };

  window.nativeFS = {
    NAME,
    failed,
    // {code, files}
    dir: path => run('dir', {path}),
    remove: files => run('remove', {files}),
    copy: (source, target, chmod) => run('copy', {source, target, chmod}),
    // {version, env, separator, tmpdir}; supported by every native client version
    spec: () => send({cmd: 'spec'}),
    // true when the native client answers and runs sandboxed scripts (native-client 1.x)
    ping: () => send({
      permissions: [],
      args: {},
      script: 'push({code: 0}); close();'
    }).then(r => failed(r) === false, () => false),
    // {code, exists, file, dir}; native-client 1.x only (fails on older clients)
    stat: path => send({
      permissions: ['fs'],
      args: {path},
      script: STAT
    }),
    // {code, target}
    join: (parts, target) => send({
      permissions: ['fs'],
      args: {parts, target},
      script: JOIN
    })
  };
}
