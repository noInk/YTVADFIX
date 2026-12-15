'use strict';

const ffmpeg = {
  sep: navigator.platform.startsWith('Win') ? '\\' : '/'
};
window.ffmpeg = ffmpeg;

ffmpeg.convert = function(command, args, dictionary) {
  return new Promise((resolve, reject) => {
    args = args.split(/\s/).map(s => {
      Object.keys(dictionary).forEach(key => s = s.replace(key, dictionary[key]));
      return s;
    });
    // Fix 2026: through the native host (native.js): the new one runs only FFmpeg, without a shell
    window.nativeFS.ffmpeg(command, args).then(obj => {
      if (obj.missing) {
        console.warn('ffmpeg', obj);
        reject(new Error('error_13'));
      }
      else if (obj.error || (obj.code && obj.code !== 0)) {
        console.warn('ffmpeg', obj);
        reject(new Error(obj.error || obj.stderr || obj.stdout || 'error_13'));
      }
      else {
        resolve();
      }
    }, reject);
  });
};

ffmpeg.parent = path => {
  return path.split(ffmpeg.sep).slice(0, -1).join(ffmpeg.sep);
};

ffmpeg.extract = path => {
  const s = path.split(ffmpeg.sep).pop();
  if (s.indexOf('.') === -1) {
    return [s, ''].map(a => a.trim());
  }
  else {
    const a = s.split('.');
    const e = a.pop();

    return [a.join('.'), e].map(a => a.trim());
  }
};

ffmpeg.resolve = async (path, name, extension) => {
  function check(files, name, extension, index = 0) {
    const leafname = name.replace(/-\d+$/, '') + (index ? '-' + index : '') + '.' + extension;
    for (const n of files) {
      if (n.endsWith(leafname)) {
        return check(files, name, extension, index + 1);
      }
    }
    return leafname;
  }

  // only the names that could clash with this one (Fix 2026: the new host filters them itself)
  const obj = await window.nativeFS.dir(path, name.replace(/-\d+$/, ''));
  if (window.nativeFS.failed(obj)) {
    console.error(obj);
    throw new Error(ffmpeg.nativeError(obj, 'error_10'));
  }
  return path + ffmpeg.sep + check(obj.files || [], name, extension);
};

ffmpeg.remove = async files => {
  const obj = await window.nativeFS.remove(files);
  if (window.nativeFS.failed(obj)) {
    console.error(obj);
    throw new Error(ffmpeg.nativeError(obj, 'error_11'));
  }
};

// explain the most common failure: no native host answers (not installed, or the old client
// without this build's ID)
ffmpeg.nativeError = (obj, fallback) => {
  if (obj && obj.missing) {
    return 'error_13';
  }
  return obj && obj.error ? obj.error : fallback;
};
