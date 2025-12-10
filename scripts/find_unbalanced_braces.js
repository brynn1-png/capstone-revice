const fs = require('fs');
const path = 'src/js/app-new.js';
const code = fs.readFileSync(path, 'utf8');
const lines = code.split(/\r?\n/);
let depth = 0;
let maxDepth = 0;
let lineOfMaxDepth = 0;
let candidates = [];
for (let i = 0; i < lines.length; i++) {
  const line = lines[i];
  for (const ch of line) {
    if (ch === '{') depth++;
    else if (ch === '}') depth--;
  }
  if (depth > maxDepth) { maxDepth = depth; lineOfMaxDepth = i+1; }
  if (depth < 0) {
    candidates.push({line: i+1, depth});
    depth = 0; // reset to continue
  }
}
console.log('Final depth:', depth);
console.log('Max depth:', maxDepth, 'at line', lineOfMaxDepth);
if (candidates.length > 0) {
  console.log('Negative depth occurrences (unexpected } before {):');
  console.log(candidates);
}
// Find first line where depth dips without regaining
// Also show last 100 lines for inspection
console.log('\n--- Last 200 lines with numbers ---');
const start = Math.max(0, lines.length - 200);
for (let i = start; i < lines.length; i++) {
  console.log((i+1).toString().padStart(4, ' ')+': '+lines[i].slice(0,200));
}
