import { readFileSync } from 'node:fs';
import { readPromptDraft, renderPrompt } from '../src/lib/prompt-library.ts';

try {
  const input = JSON.parse(readFileSync(0, 'utf8'));
  const job = 'promote-release';
  const draft = readPromptDraft(JSON.stringify({ version: 1, modules: { [job]: input } }));
  if (!draft) throw new Error('Use a JSON object with the release-promotion fields and string values of up to 8,000 characters.');
  const result = renderPrompt(job, draft[job]);
  if (result.missing.length) throw new Error('Missing required fields: ' + result.missing.join(', '));
  process.stdout.write(result.text);
} catch (error) {
  console.error('Could not prepare the release brief: ' + (error instanceof SyntaxError ? 'Invalid JSON input.' : error.message));
  process.exitCode = 1;
}
