#!/usr/bin/env node
/*
 * Adds a signed release to updates.json, with its SHA-256 fingerprint ("update_hash").
 *
 * Usage:  node scripts/add-update.js <signed file downloaded from AMO (.xpi or .zip)>
 *
 * It checks that the file is signed by Mozilla (META-INF/mozilla.rsa) and that its add-on ID is
 * this project's, that it is a GitHub build (version YYYY.M.D.N, with update_url), reads the
 * version from its manifest, copies it to dist/ytvadfix-<version>.xpi
 * (the name the Release asset must have) and writes/updates the entry for that version in
 * updates.json. Firefox downloads the update from the GitHub Release and refuses it if its
 * SHA-256 does not match, so run this on the exact file you attach to the Release.
 *
 * Needs only Node.js (no npm packages); unzip is done with the system "unzip" command.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const {execFileSync} = require('child_process');

const ID = '{0db10920-c0eb-4351-9011-72d858fb35c2}';
const REPO = 'noInk/YTVADFIX';
const root = path.join(__dirname, '..');

const file = process.argv[2];
if (!file || !fs.existsSync(file)) {
  console.error('usage: node scripts/add-update.js <signed .xpi/.zip from AMO>');
  process.exit(1);
}

const list = execFileSync('unzip', ['-Z1', file]).toString().split('\n');
if (!list.includes('META-INF/mozilla.rsa')) {
  console.error('This file is NOT signed (no META-INF/mozilla.rsa). Wait for AMO to sign it and download it again.');
  process.exit(1);
}
const manifest = JSON.parse(execFileSync('unzip', ['-p', file, 'manifest.json']).toString());
const id = manifest.browser_specific_settings && manifest.browser_specific_settings.gecko &&
  manifest.browser_specific_settings.gecko.id;
if (id !== ID) {
  console.error(`Unexpected add-on ID ${id} (expected ${ID}).`);
  process.exit(1);
}
const version = manifest.version;
// GitHub releases use four numbers (YYYY.M.D.N); the bare date belongs to the AMO listing, and a
// file without update_url is the listing build, which would never get updates from GitHub
if (!/^\d+\.\d+\.\d+\.\d+$/.test(version)) {
  console.error(`Version ${version} has no fourth number: GitHub releases use YYYY.M.D.N, the bare date is kept for the AMO listing.`);
  process.exit(1);
}
if (!manifest.browser_specific_settings.gecko.update_url) {
  console.error('This file has no update_url: it is the AMO listing build, not the GitHub one.');
  process.exit(1);
}

// the asset to attach to the Release
const name = `ytvadfix-${version}.xpi`;
fs.mkdirSync(path.join(root, 'dist'), {recursive: true});
const asset = path.join(root, 'dist', name);
fs.copyFileSync(file, asset);
const hash = 'sha256:' + crypto.createHash('sha256').update(fs.readFileSync(asset)).digest('hex');

// updates.json
const jsonPath = path.join(root, 'updates.json');
const json = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
json.addons = json.addons || {};
json.addons[ID] = json.addons[ID] || {updates: []};
const updates = json.addons[ID].updates;
const entry = {
  version,
  update_link: `https://github.com/${REPO}/releases/download/v${version}/${name}`,
  update_hash: hash
};
const i = updates.findIndex(u => u.version === version);
if (i === -1) {
  updates.push(entry);
}
else {
  updates[i] = entry;
}
fs.writeFileSync(jsonPath, JSON.stringify(json, null, 2) + '\n');

console.log(`signed:      yes (${ID})`);
console.log(`version:     ${version}`);
console.log(`asset:       dist/${name}  -> attach it to the GitHub Release "v${version}"`);
console.log(`update_hash: ${hash}`);
console.log('updates.json updated; commit and push it AFTER the Release is published.');
