/* Loads the browser game scripts into Node (same files, same globals). */
'use strict';
const path = require('path');
const FILES = [
  'js/core/rng.js', 'js/core/statuses.js', 'js/core/describe.js',
  'js/data/cards.js', 'js/data/enemies.js', 'js/data/items.js', 'js/data/events.js',
  'js/core/combat.js', 'js/core/map.js', 'js/core/run.js',
];
for (const f of FILES) require(path.join(__dirname, '..', f));
module.exports = globalThis.LS;
module.exports.FILES = FILES;
