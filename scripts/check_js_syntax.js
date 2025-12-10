const fs = require('fs');
const path = 'src/js/app-new.js';
try {
  const code = fs.readFileSync(path, 'utf8');
  // If file is a module using `import` syntax, new Function will fail because imports are not allowed in function context.
  // Instead, we'll use a simple check for balanced braces and quotes as a lightweight syntax check.
  const openBrace = (code.match(/\{/g) || []).length;
  const closeBrace = (code.match(/\}/g) || []).length;
  const openParen = (code.match(/\(/g) || []).length;
  const closeParen = (code.match(/\)/g) || []).length;
  const backticks = (code.match(/`/g) || []).length;
  const singleQuotes = (code.match(/'/g) || []).length;
  const doubleQuotes = (code.match(/"/g) || []).length;
  console.log({ openBrace, closeBrace, openParen, closeParen, backticks, singleQuotes, doubleQuotes });
} catch (err) {
  console.error('Failed to read file', err.message);
  process.exit(1);
}
