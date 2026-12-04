import { createClient } from '@supabase/supabase-js';
import {
  collectJsonFiles,
  ImportCliError,
  loadArtifactInputs,
  parseImportCliArgs,
  runArtifactImport,
} from './unifiedTeachingArtifactImportCli';

function promptTerminalLine(label: string, hidden = false): Promise<string> {
  if (!process.stdin.isTTY || !process.stdin.setRawMode) {
    return Promise.reject(new ImportCliError('Run this command in an interactive terminal; credentials are never read from arguments or environment variables.', 3));
  }
  process.stderr.write(label);
  return new Promise((resolve, reject) => {
    const bytes: number[] = [];
    const cleanup = () => {
      process.stdin.off('data', onData);
      process.stdin.setRawMode(false);
      process.stdin.pause();
      process.stderr.write('\n');
    };
    const onData = (chunk: Buffer) => {
      for (const byte of chunk) {
        if (byte === 3) {
          cleanup();
          reject(new ImportCliError('Input cancelled; no import was attempted.', 3));
          return;
        }
        if (byte === 13 || byte === 10) {
          cleanup();
          resolve(Buffer.from(bytes).toString('utf8'));
          return;
        }
        if (byte === 8 || byte === 127) {
          if (bytes.length) {
            while (bytes.length && (bytes[bytes.length - 1] & 0xc0) === 0x80) bytes.pop();
            bytes.pop();
            if (!hidden) process.stderr.write('\b \b');
          }
          continue;
        }
        if (byte < 32) continue;
        bytes.push(byte);
        if (!hidden) process.stderr.write(Buffer.from([byte]));
      }
    };
    process.stdin.setRawMode(true);
    process.stdin.resume();
    process.stdin.on('data', onData);
  });
}

function printHelp() {
  process.stdout.write(`Stuwy authenticated teaching-artifact importer\n\nUsage:\n  npm run import:teaching-artifacts -- --expected-project-ref ${'sibprjxhbxahouejygeu'} [--dry-run] <file-or-directory>...\n  npm run import:teaching-artifacts -- --expected-project-ref ${'sibprjxhbxahouejygeu'} --execute <file-or-directory>...\n\nOptions:\n  --expected-project-ref REF  Required; restricted to StudyWiz staging.\n  --dry-run                   Default. Validate, check curriculum, permissions and remote duplicates without writing.\n  --execute                   After preview, require typing the exact project confirmation before inserting drafts.\n  --json                      Emit a machine-readable report on stdout. Prompts stay on stderr.\n  --help                      Show this help.\n\nDirectories are scanned recursively for .json files. A file may contain one artifact or an array.\n`);
}

async function main() {
  let json = false;
  try {
    const parsed = parseImportCliArgs(process.argv.slice(2));
    if ('help' in parsed) { printHelp(); return; }
    json = parsed.json;
    const files = await collectJsonFiles(parsed.inputPaths);
    const inputs = await loadArtifactInputs(files);
    const outcome = await runArtifactImport(parsed, inputs, {
      createClient: (url, key, options) => createClient(url, key, options as never),
      prompt: promptTerminalLine,
      write: (text) => process.stderr.write(text),
    });
    if (json) process.stdout.write(`${JSON.stringify(outcome.report, null, 2)}\n`);
    else {
      process.stdout.write(`Project: ${outcome.report.projectRef}\nMode: ${outcome.report.mode}\n`);
      for (const [status, count] of Object.entries(outcome.report.counts)) process.stdout.write(`${status}: ${count}\n`);
      for (const item of outcome.report.results) {
        const persisted = item.persistedId ? ` · row ${item.persistedId} · ${item.validationStatus}` : '';
        process.stdout.write(`- ${item.artifactId || '(missing artifact ID)'}: ${item.status}${persisted}${item.errors.length ? ` — ${item.errors.join('; ')}` : ''}\n`);
      }
    }
    process.exitCode = outcome.exitCode;
  } catch (error) {
    const code = error instanceof ImportCliError ? error.exitCode : 3;
    const message = error instanceof ImportCliError ? error.message : 'Import stopped safely; diagnostic details were withheld.';
    if (json) process.stdout.write(`${JSON.stringify({ error: message, exitCode: code })}\n`);
    else process.stderr.write(`${message}\n`);
    process.exitCode = code;
  }
}

void main();
