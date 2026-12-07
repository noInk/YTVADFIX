// download.guessAudio: the audio merged with a video-only format
import test from 'node:test';
import assert from 'node:assert/strict';
import {context, load} from './lib.mjs';

const g = context({chrome: {runtime: {}, downloads: {}}});
load(g, 'download.js');
const A = (itag, kbps, codec) => ({itag, audioBitrate: kbps, container: codec === 'opus' ? 'webm' : 'mp4',
  mimeType: (codec === 'opus' ? 'audio/webm' : 'audio/mp4') + '; codecs="' + codec + '"'});
const V = (container, quality = 'hd1080') => ({itag: 1, quality, container, mimeType: 'video/' + container});
const AUDIO = [A(251, 160, 'opus'), A(140, 128, 'mp4a.40.2'), A(250, 64, 'opus'), A(139, 48, 'mp4a.40.5'), A(249, 48, 'opus')];
const pick = (v, list, opus = false) => g.download.guessAudio({format: v, formats: [v, ...list]}, opus)?.itag;

test('always the best audio of the video\'s container, at any resolution', () => {
  for (const q of ['tiny', 'small', 'medium', 'large', 'hd720', 'hd1080']) {
    assert.equal(pick(V('mp4', q), AUDIO), 140, 'MP4 ' + q);
    assert.equal(pick(V('webm', q), AUDIO), 251, 'WebM ' + q);
  }
});

test('"Merge with Opus": MP4 videos get the best Opus, WebM unchanged', () => {
  assert.equal(pick(V('mp4'), AUDIO, true), 251);
  assert.equal(pick(V('webm'), AUDIO, true), 251);
  // an Opus with a lower bitrate than the AAC still wins
  assert.equal(pick(V('mp4'), [A(140, 128, 'mp4a.40.2'), A(251, 96, 'opus')], true), 251);
});

test('"Merge with Opus" without any Opus: AAC', () => {
  assert.equal(pick(V('mp4'), AUDIO.filter(a => a.container === 'mp4'), true), 140);
});

test('no audio of the same container: the best of the others', () => {
  assert.equal(pick(V('webm'), AUDIO.filter(a => a.container === 'mp4')), 140);
});

test('no audio at all: undefined', () => {
  assert.equal(pick(V('mp4'), []), undefined);
});
