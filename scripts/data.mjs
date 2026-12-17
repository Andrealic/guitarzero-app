// Reads recorded sessions and prints a report. See DATA.md, or run with --help.
// The logic lives in src/data/cli.ts; Vite loads it so the @/ paths work.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { createServer } from 'vite';

const args = process.argv.slice(2);

/** Every .json and .jsonl file under the paths given. */
function collect(path) {
  if (!existsSync(path)) throw new Error(`${path} does not exist`);
  if (statSync(path).isDirectory()) return readdirSync(path).sort().flatMap((name) => collect(join(path, name)));
  return /\.jsonl?$/.test(path) ? [path] : [];
}

const server = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true } });
try {
  const { run, parseArgs, USAGE } = await server.ssrLoadModule('/src/data/cli.ts');
  const options = parseArgs(args);
  if (options.help) {
    console.log(USAGE);
  } else {
    const paths = options.paths.length ? options.paths : ['data/sessions'];
    if (!options.paths.length && !existsSync(paths[0])) {
      console.log('No sessions in data/sessions yet. Play with `npm start` running, or pass a file downloaded from the Progress page.');
    } else {
      const files = paths.flatMap(collect).map((name) => ({ name, text: readFileSync(name, 'utf8') }));
      const { output, errors } = run(args, files);
      console.log(output);
      for (const e of errors) console.error(`Skipped ${e}`);
    }
  }
} catch (e) {
  console.error(e instanceof Error ? e.message : e);
  process.exitCode = 1;
} finally {
  await server.close();
}
