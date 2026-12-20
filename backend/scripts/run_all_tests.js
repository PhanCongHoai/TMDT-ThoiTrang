const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const root = path.resolve(__dirname, '../..');
const testDir = path.join(root, 'backend', 'test');
const timeoutMs = 60000;
const tests = fs.readdirSync(testDir)
  .filter(name => name.endsWith('.test.js'))
  .sort()
  .map(name => path.join(testDir, name));

function runTest(file) {
  return new Promise(resolve => {
    const startedAt = Date.now();
    const child = spawn(process.execPath, [file], {
      cwd: root,
      env: process.env,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe']
    });
    let stdout = '';
    let stderr = '';
    let finished = false;

    child.stdout.on('data', chunk => { stdout += chunk.toString(); });
    child.stderr.on('data', chunk => { stderr += chunk.toString(); });

    const timer = setTimeout(() => {
      if (finished) return;
      finished = true;
      child.kill('SIGTERM');
      setTimeout(() => child.kill('SIGKILL'), 1000).unref();
      resolve({
        file: path.basename(file),
        status: 'TIMEOUT',
        exitCode: null,
        durationMs: Date.now() - startedAt,
        output: `${stdout}\n${stderr}`
      });
    }, timeoutMs);

    child.on('error', error => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      resolve({
        file: path.basename(file),
        status: 'FAIL',
        exitCode: null,
        durationMs: Date.now() - startedAt,
        output: `${stdout}\n${stderr}\n${error.stack || error.message}`
      });
    });

    child.on('close', exitCode => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      const output = `${stdout}\n${stderr}`;
      const hasSelfReportedFailure = /\[FAIL\]|TEST FAILED|VOUCHER_ACCEPTANCE_FAILED|❌/i.test(output);
      resolve({
        file: path.basename(file),
        status: exitCode === 0 ? (hasSelfReportedFailure ? 'PARTIAL' : 'PASS') : 'FAIL',
        exitCode,
        durationMs: Date.now() - startedAt,
        output
      });
    });
  });
}

function tail(text, maxLines = 18) {
  return text.trim().split(/\r?\n/).filter(Boolean).slice(-maxLines).join('\n');
}

(async () => {
  console.log(`RUNNING_ALL_TESTS count=${tests.length} timeout=${timeoutMs}ms`);
  const results = [];
  for (const file of tests) {
    console.log(`\n===== ${path.basename(file)} =====`);
    const result = await runTest(file);
    results.push(result);
    console.log(`STATUS=${result.status} EXIT=${result.exitCode ?? '-'} DURATION_MS=${result.durationMs}`);
    const outputTail = tail(result.output);
    if (outputTail) console.log(outputTail);
  }

  const counts = results.reduce((acc, item) => {
    acc[item.status] = (acc[item.status] || 0) + 1;
    return acc;
  }, {});
  console.log('\n===== SUMMARY =====');
  const summary = { total: results.length, counts, results };
  fs.writeFileSync(path.join(root, 'backend', 'test', 'all_test_results.json'), JSON.stringify(summary, null, 2), 'utf8');
  console.log(JSON.stringify(summary, null, 2));
  process.exitCode = (counts.FAIL || counts.TIMEOUT) ? 1 : 0;
})().catch(error => {
  console.error(error.stack || error.message);
  process.exitCode = 1;
});
