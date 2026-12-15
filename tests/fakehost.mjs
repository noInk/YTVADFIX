// Minimal re-implementations of the native hosts' protocols for the tests. Written for these tests.
// - host(): the extension's own host, io.github.noink.video_audio_extractor_helper (github.com/noInk/YTVADFIX-native):
//   fixed commands, with the same checks on names as the real one (only FFmpeg is run, only
//   "*.chunkNNN" parts are joined, only media files are removed)
// - handle(): the old native client (andy-portmen/native-client, com.add0n.node): sandboxed
//   scripts (1.x) and the legacy dir/copy/remove commands (0.9.x)
import vm from 'node:vm'; import fs from 'node:fs'; import path from 'node:path'; import {spawn} from 'node:child_process';
export const MEDIA = /\.(mp4|m4a|m4v|webm|weba|mkv|mka|opus|ogg|oga|mp3|aac|3gp|mov|flv|ts)$/i;
export const CHUNK = /\.chunk\d{3,}$/i;
export const hostLog = [];
export function host(msg, cb) {
  hostLog.push(msg);
  const refuse = error => cb({code: -1008, cmd: msg.cmd, error});
  const file = (p, re) => path.isAbsolute(p || '') && re.test(path.basename(p)) && fs.lstatSync(p).isFile();
  switch (msg.cmd) {
    case 'version': return cb({code: 0, version: '1.0.0', name: 'io.github.noink.video_audio_extractor_helper', node: process.versions.node});
    case 'spec': return cb({code: 0, version: '1.0.0', platform: process.platform, separator: path.sep, tmpdir: '/tmp', env: {HOME: '/home/u'}});
    case 'stat': try { const st = fs.statSync(msg.path); return cb({code: 0, exists: true, file: st.isFile(), dir: st.isDirectory()}); } catch (e) { return cb({code: 0, exists: false}); }
    case 'dir': return cb({code: 0, files: fs.readdirSync(msg.path).filter(n => !msg.contains || n.includes(msg.contains)), truncated: false});
    case 'join': {
      if (!file(msg.target, MEDIA) || !msg.parts.every(p => file(p, CHUNK))) return refuse('not a media target or not chunk parts');
      for (const p of msg.parts) { fs.appendFileSync(msg.target, fs.readFileSync(p)); }
      msg.parts.forEach(p => fs.unlinkSync(p));
      return cb({code: 0, target: msg.target});
    }
    case 'remove': {
      const errors = [];
      for (const f of msg.files) { try { if (!file(f, MEDIA)) throw new Error('not a media file: ' + f); fs.unlinkSync(f); } catch (e) { errors.push(e.message); } }
      return cb(errors.length ? {code: 1, error: errors.join('; ')} : {code: 0});
    }
    case 'ffmpeg': {
      if (!/^ffmpeg/i.test(path.basename(msg.command || ''))) return refuse('only FFmpeg can be run by this host');
      const sp = spawn(msg.command, msg.arguments); let stderr = '', stdout = '';
      sp.on('error', e => cb({code: 1007, error: e.message}));
      sp.stdout.on('data', d => stdout += d); sp.stderr.on('data', d => stderr += d); sp.on('close', code => code !== null && cb({code, stderr, stdout})); return;
    }
    case 'which-ffmpeg': return cb({code: 0, files: ['/usr/bin/ffmpeg']});
  }
  cb({code: -1006, cmd: msg.cmd, error: 'This host does not support the "' + msg.cmd + '" command.'});
}
export function handle(msg, legacy, cb) {
  if (!legacy && 'script' in msg && !msg.cmd) {
    const sandbox = {args: msg.args, push: cb, close() {}, require: n => (msg.permissions || []).includes(n) ? (n === 'fs' ? fs : null) : null};
    try { new vm.Script(msg.script).runInContext(vm.createContext(sandbox)); } catch (e) { cb({code: -1001, type: 'exception', error: e.message}); }
    return;
  }
  if (msg.cmd === 'exec') {
    const sp = spawn(msg.command, msg.arguments); let stderr = '', stdout = '';
    sp.on('error', e => cb({code: -1, error: e.message}));
    sp.stdout.on('data', d => stdout += d); sp.stderr.on('data', d => stderr += d); sp.on('close', code => code !== null && cb({code, stderr, stdout})); return;
  }
  if (legacy && msg.cmd === 'dir') return cb({files: fs.readdirSync(msg.path)});
  if (legacy && msg.cmd === 'remove') { msg.files.forEach(f => fs.unlinkSync(f)); return cb({}); }
  if (legacy && msg.cmd === 'copy') { fs.copyFileSync(msg.source, msg.target); return cb({}); }
  if (!legacy && ['dir', 'copy', 'remove'].includes(msg.cmd)) return cb({error: `The "${msg.cmd}" command is no longer supported`, code: -1005});
  cb({error: `This version of the native client does not support "${msg.cmd}" command.`, code: legacy ? undefined : -1006});
}
