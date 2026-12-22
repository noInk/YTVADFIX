/*
 * The native host: file operations and FFmpeg on the computer (Fix 2026 — not part of the original
 * extension).
 *
 * Since 2026.12.15.1 the extension has its own host, the Video and Audio Extractor Helper
 * ("io.github.noink.video_audio_extractor_helper", https://github.com/noInk/YTVADFIX-native):
 * it answers only this extension and only has the commands it needs (version, spec, stat, dir,
 * join, remove, ffmpeg, which-ffmpeg).
 *
 * Until it is installed, the general-purpose native client "com.add0n.node" (andy-portmen) used so
 * far still works, with this extension's ID in its "allowed_extensions": 1.x runs small scripts in
 * its sandbox (only with the Node modules listed in "permissions"), <= 0.9.7 has the legacy
 * dir/remove commands. Paths travel as arguments, never inside a script's text.
 *
 * Which one answers is asked once ({cmd: 'version'}) and remembered while it keeps answering; the
 * old client is never remembered, so the new host is used as soon as it is installed.
 */
'use strict';

{
  const HOST = 'io.github.noink.video_audio_extractor_helper';
  const LEGACY = 'com.add0n.node';

  const send = (name, msg) => new Promise(resolve => {
    chrome.runtime.sendNativeMessage(name, msg, response => {
      const lastError = chrome.runtime.lastError;
      resolve(response || {
        error: lastError ? lastError.message : 'no response',
        missing: true
      });
    });
  });
  const failed = r => !r || Boolean(r.error) || (r.code !== undefined && r.code !== 0);

  // {name, legacy, version} of the host that answers, or null
  let known = null;
  const detect = async () => {
    const r = await send(HOST, {cmd: 'version'});
    if (!r.missing) {
      known = {name: HOST, legacy: false, version: r.version ? String(r.version) : '', node: r.node ? String(r.node) : ''};
      return known;
    }
    known = null;
    const o = await send(LEGACY, {cmd: 'version'});
    return o.missing ? null : {name: LEGACY, legacy: true, version: o.version ? String(o.version) : ''};
  };
  const host = () => known ? Promise.resolve(known) : detect();
  const MISSING = {error: 'no native host', missing: true};

  // one command; if the remembered host no longer answers (uninstalled), ask again once
  const call = async (msg, legacyMsg) => {
    const h = await host();
    if (!h) {
      return MISSING;
    }
    if (!h.legacy) {
      const r = await send(HOST, msg);
      if (!r.missing) {
        return r;
      }
      known = null;
      const again = await host();
      if (!again) {
        return MISSING;
      }
      if (!again.legacy) {
        return send(HOST, msg);
      }
    }
    return legacyMsg();
  };

  // old client: a sandboxed script (1.x), or the legacy command of the same name (<= 0.9.7)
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
    // disk mode: append the downloaded parts to the target (the first part, already on disk),
    // 16 MB at a time, then delete them
    join: `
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
    `,
    // what is at a path, to check the FFmpeg path before running it
    stat: `
      const fs = require('fs');
      try {
        const s = fs.statSync(args.path);
        push({code: 0, exists: true, file: s.isFile(), dir: s.isDirectory()});
      }
      catch (e) {
        push({code: 0, exists: false, error2: e.code || e.message});
      }
      close();
    `
  };
  const script = (name, args) => send(LEGACY, {permissions: ['fs'], args, script: SCRIPTS[name]});
  const scriptOrLegacy = async (cmd, args) => {
    const modern = await script(cmd, args);
    if (modern.missing || failed(modern) === false) {
      return modern;
    }
    // old native client (no sandbox support): the legacy command
    if (modern.code === -1006 || modern.code === undefined) {
      return send(LEGACY, Object.assign({cmd}, args));
    }
    return modern;
  };

  // Fix 2026.12.21.2: Node.js versions with a known critical flaw, for the warnings of Options › 1
  // and of the setup page (data/helper). Node.js 26 before 26.15.1: JSON.parse (fixed in 26.15.1);
  // Node.js 22 and 24 are not affected. A new entry here reaches users with the next update.
  const oldNode = v => {
    const [major, minor, patch] = String(v || '').split('.').map(Number);
    return major === 26 && (minor < 15 || (minor === 15 && patch < 1));
  };

  // the line of Options › 1 for the extension's own host ({state, text, installed, version}), and
  // the Node.js it runs with ({node, nodeText}), shown in the tooltip of its button; a Node.js with
  // a known flaw also turns the line into a warning. Also written by the setup page after its
  // check, so that both pages say the same
  const describe = ({version = '', node = ''}) => {
    const t = (key, args, plain) => (chrome.i18n && chrome.i18n.getMessage(key, args)) || plain;
    const found = version ? t('opt_nc_ok', [version], 'Video and Audio Extractor Helper ' + version + ' found') :
      t('opt_nc_ok_plain', undefined, 'Video and Audio Extractor Helper found');
    const nodeText = node ? t('opt_nc_node_ok', [node], 'Node.js ' + node) : '';
    if (node && oldNode(node)) {
      // works: it still works, so the options keep this result like one that passed (no new check
      // each time they are opened or shown again)
      return {state: 'warn', works: true, installed: true, version, node, nodeText,
        text: found + ', but ' + t('opt_nc_node_old', [node], 'its Node.js ' + node + ' has a known security flaw')};
    }
    return {state: 'ok', installed: true, version, node, nodeText, text: found};
  };

  window.nativeFS = {
    oldNode,
    describe,
    HOST,
    LEGACY,
    failed,
    // {name, legacy, version} of the host that answers, or null; `fresh`: ask again
    host: fresh => {
      if (fresh) {
        known = null;
      }
      return host();
    },
    // {code, files}; `contains` (optional): only the names that contain it (filtered by the new
    // host itself, so it does not send back the whole folder)
    dir: (path, contains = '') => call({cmd: 'dir', path, contains}, async () => {
      const r = await scriptOrLegacy('dir', {path});
      if (!failed(r) && contains) {
        r.files = (r.files || []).filter(n => n.includes(contains));
      }
      return r;
    }),
    remove: files => call({cmd: 'remove', files}, () => scriptOrLegacy('remove', {files})),
    // {version, env, separator, tmpdir}
    spec: () => call({cmd: 'spec'}, () => send(LEGACY, {cmd: 'spec'})),
    // true when the host can do everything (the new one, or the old one 1.x with sandboxed scripts)
    ping: () => call({cmd: 'version'}, () => send(LEGACY, {
      permissions: [],
      args: {},
      script: 'push({code: 0}); close();'
    })).then(r => failed(r) === false, () => false),
    // {code, exists, file, dir}; fails on the old client <= 0.9.7
    stat: path => call({cmd: 'stat', path}, () => script('stat', {path})),
    // {code, target}; fails on the old client <= 0.9.7
    join: (parts, target) => call({cmd: 'join', parts, target}, () => script('join', {parts, target})),
    // runs FFmpeg (the new host runs nothing else, and without a shell): {code, stdout, stderr}
    ffmpeg: (command, args) => call({cmd: 'ffmpeg', command, arguments: args},
      () => send(LEGACY, {cmd: 'exec', kill: true, command, arguments: args})),
    // FFmpeg executables on the host's PATH: {code, files}
    whichFFmpeg: async os => {
      const r = await call({cmd: 'which-ffmpeg'}, () => send(LEGACY, {
        cmd: 'exec',
        kill: true,
        command: os === 'win' ? 'where' : 'which',
        arguments: ['ffmpeg']
      }));
      if (r.files) {
        return r;
      }
      return {code: 0, files: String(r.stdout || '').split(/\r?\n/).map(l => l.trim()).filter(Boolean)};
    }
  };
}
