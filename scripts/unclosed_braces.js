const fs = require('fs');
const path = 'src/js/app-new.js';
const code = fs.readFileSync(path, 'utf8');
const lines = code.split(/\r?\n/);
const stack = [];
for (let i = 0; i < lines.length; i++) {
  const line = lines[i];
  for (let j = 0; j < line.length; j++) {
    const ch = line[j];
    if (ch === '{') stack.push({line: i + 1, col: j + 1, snippet: lines[i].trim()});
    else if (ch === '}') {
      if (stack.length === 0) {
        console.log('Extra } at', i+1, 'col', j+1);
      } else stack.pop();
    }
  }
}
if (stack.length === 0) {
  console.log('All braces closed');
} else {
  console.log('Unclosed braces:');
  for (const s of stack) console.log(s);
}
