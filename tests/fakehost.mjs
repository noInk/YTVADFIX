// Minimal re-implementation of the native client (andy-portmen/native-client) protocol for the tests:
// sandboxed scripts (1.x) and the legacy dir/copy/remove commands (0.9.x). Written for these tests.
import vm from 'node:vm'; import fs from 'node:fs'; import {spawn} from 'node:child_process';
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
