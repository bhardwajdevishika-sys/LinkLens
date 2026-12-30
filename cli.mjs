import { analyzeUrl, createReport, reportText, MAX_URL_LENGTH } from './src/analyzer.mjs';
const args = process.argv.slice(2);
if (!args.length || args.includes('--help')) {
  console.log('Usage: node cli.mjs <url> [--json]\n       node cli.mjs --stdin [--json]\n\nOffline URL heuristics. Avoid passing sensitive URLs in shell arguments.');
  process.exit(0);
}
let input;
if (args.includes('--stdin')) {
  process.stdin.setEncoding('utf8');
  input = '';
  for await (const chunk of process.stdin) {
    input += chunk;
    if (input.length > MAX_URL_LENGTH + 2) {
      console.error('Error: URL exceeds the length limit.');
      process.exit(1);
    }
  }
} else {
  input = args.find(arg => arg !== '--json');
}
const result = analyzeUrl(input);
if (!result.ok) {
  console.error('Error: ' + result.error);
  process.exitCode = 1;
} else {
  console.log(args.includes('--json') ? JSON.stringify(createReport(result), null, 2) : reportText(result));
}
