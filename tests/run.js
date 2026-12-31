// Esegue i test in tre fusi orari agli estremi del globo, in parallelo.
import { spawn } from 'node:child_process';
const zones = ['Europe/Rome', 'America/Los_Angeles', 'Pacific/Kiritimati'];
const codes = await Promise.all(zones.map(TZ => new Promise(ok => {
  const p = spawn(process.execPath, ['--test', 'tests/logic.test.js', 'tests/push.test.js', 'tests/coherence.test.js', 'tests/release.test.js'], { env: { ...process.env, TZ } });
  let out = ''; p.stdout.on('data', d => { out += d; }); p.stderr.on('data', d => { out += d; });
  p.on('close', c => { console.log(c ? out : `${TZ}: ${/pass (\d+)/.exec(out)[1]} test superati`); ok(c); });
})));
process.exit(codes.some(Boolean) ? 1 : 0);
