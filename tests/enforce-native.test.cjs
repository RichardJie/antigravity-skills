'use strict';

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { evaluatePayload, checkCommand } = require('../plugins/native-fast-guard/scripts/enforce-native.cjs');
const { evaluateUnified } = require('../scripts/unified-pretool-guard.cjs');

const HOOK_SCRIPT = path.resolve(__dirname, '../plugins/native-fast-guard/scripts/enforce-native.cjs');
const UNIFIED_SCRIPT = path.resolve(__dirname, '../scripts/unified-pretool-guard.cjs');

// 1. Wasteful inline Python blocked; scientific, CUDA, env checks, .py scripts, -m, and ambiguous calc allowed
assert.ok(checkCommand('python -c "import json; print(json.load(open(\'a.json\')))"'));
assert.ok(checkCommand('python3 -u -c "import json"'));
assert.ok(checkCommand('python -c "from pathlib import Path; Path(\'a.txt\').write_text(\'x\')"'));
assert.ok(checkCommand('python -c "import os; print(os.listdir(\'.\'))"'));
assert.ok(checkCommand('python -c "import re; print(re.sub(\'a\', \'b\', \'abc\'))"'));
assert.ok(checkCommand('python -c"open(\'a.txt\').read()"'));
assert.ok(checkCommand('"C:\\Program Files\\Python311\\python.exe" -c "open(\'a.txt\').read()"'));
assert.ok(checkCommand('& "C:\\Program Files\\Python311\\python.exe" -c "import json; print(json.loads(\'{}\'))"'));

// Deny message must NOT nudge creating a temporary `.py` script
const pyDenyMsg = checkCommand('python -c "open(\'a.txt\').read()"');
assert.ok(pyDenyMsg && /Do NOT bypass by writing a temporary `\.py` script/.test(pyDenyMsg));

// Scientific / CUDA / interpreter env / real scripts / ambiguous calc must be ALLOWED
assert.strictEqual(checkCommand('python -c "import torch; print(torch.cuda.is_available())"'), null);
assert.strictEqual(checkCommand('python -c "import sys; print(sys.executable, sys.version)"'), null);
assert.strictEqual(checkCommand('python -c "import mypkg; print(mypkg.__version__, mypkg.__file__)"'), null);
assert.strictEqual(checkCommand('python -c "import torch, json; print(json.dumps({\'cuda\': torch.cuda.is_available()}))"'), null);
assert.strictEqual(checkCommand('python -c "print(sum(range(100)))"'), null);
assert.strictEqual(checkCommand('python3 train.py --seed 42'), null);
assert.strictEqual(checkCommand('python3 -m pytest tests/'), null);

// Bulk multi-file transforms and encoding/binary fallbacks must be ALLOWED
assert.strictEqual(
  checkCommand("python -c \"import json, pathlib, re; [p.write_text(re.sub('a','b',p.read_text())) for p in pathlib.Path('data').glob('*.json')]\""),
  null
);
assert.strictEqual(
  checkCommand("python -c \"import os, json; [json.load(open(f)) for f in os.listdir('data')]\""),
  null
);
assert.strictEqual(
  checkCommand("python -c \"print(open('legacy.txt', encoding='gbk', errors='replace').read())\""),
  null
);
assert.strictEqual(
  checkCommand("python -c \"import csv; print(sum(1 for _ in csv.reader(open('data.csv'))))\""),
  null
);
// Single-file line loop without encoding fallback is still blocked
assert.ok(
  checkCommand("python -c \"import json; print(sum(1 for l in open('records.jsonl') if json.loads(l)['status']=='err'))\"")
);

// 2. Quoted text containing `python -c` or `sed -i` must NOT false-positive
assert.strictEqual(checkCommand('echo "foo; python -c \'open(1)\'"'), null);
assert.strictEqual(checkCommand('git commit -m "fix; sed -i and python -c handling"'), null);
assert.strictEqual(checkCommand('rg "python -c" plugins/'), null);

// 3. Inline Python stdin / heredoc / PowerShell here-string
assert.ok(checkCommand('echo "{}" | python3'));
assert.ok(checkCommand("@'\nimport json\nprint(json.loads('{}'))\n'@ | python"));
assert.ok(checkCommand('python3 - <<EOF\nimport json\nprint(json.load(open("a.json")))\nEOF'));
assert.ok(checkCommand("python3 - <<'EOF'\nimport json\nprint(json.load(open('a.json')))\nEOF"));
assert.strictEqual(checkCommand("python3 - <<'EOF'\nimport numpy as np\nprint(np.eye(2))\nEOF"), null);
assert.strictEqual(checkCommand("@'\nimport torch\nprint(torch.__version__)\n'@ | & \"C:\\Program Files\\Python311\\python.exe\""), null);

// 4. sed -i / perl -i blocked; non-inplace sed allowed
assert.ok(checkCommand("sed -i 's/a/b/g' foo.txt"));
assert.ok(checkCommand("perl -pi -e 's/a/b/g' foo.txt"));
assert.strictEqual(checkCommand("git log | sed 's/a/b/'"), null);

// 5. Platform-aware standalone read check
assert.ok(checkCommand('cat README.md', 'darwin'));
assert.strictEqual(checkCommand('cat README.md | jq .', 'darwin'), null);
assert.strictEqual(checkCommand('type node', 'darwin'), null);
assert.strictEqual(checkCommand('type git', 'linux'), null);
assert.strictEqual(checkCommand('gc status', 'darwin'), null);
assert.ok(checkCommand('type README.md', 'win32'));
assert.ok(checkCommand('Get-Content config.json', 'win32'));
assert.strictEqual(checkCommand('Get-Content app.log -Wait', 'win32'), null);
assert.strictEqual(checkCommand('Get-Content app.log -Tail 50', 'win32'), null);

// 6. Pure heredoc overwrite blocked (both redirection orders); piped heredoc allowed
assert.ok(checkCommand("cat << 'EOF' > out.txt\nhello\nEOF"));
assert.ok(checkCommand("cat << 'EOF' > \"my out.txt\"\nhello\nEOF"));
assert.ok(checkCommand("cat > out.txt << 'EOF'\nhello\nEOF"));
assert.strictEqual(checkCommand("cat << 'EOF' | grep hello\nhello\nEOF"), null);
assert.strictEqual(checkCommand("git commit -m \"$(cat <<'EOF'\nfix: allow python -c torch\nEOF\n)\""), null);

// 7. Antigravity & Claude Code CLI stdio contract: normal commands MUST emit decision:"allow" (NOT "ask")
const agyAllowRun = spawnSync(process.execPath, [HOOK_SCRIPT], {
  input: JSON.stringify({ toolCall: { name: 'run_command', args: { CommandLine: 'git status' } } }),
  encoding: 'utf8',
});
assert.strictEqual(agyAllowRun.status, 0);
assert.deepStrictEqual(JSON.parse(agyAllowRun.stdout), { decision: 'allow' });

const agyDenyRun = spawnSync(process.execPath, [HOOK_SCRIPT], {
  input: JSON.stringify({
    toolCall: { name: 'run_command', args: { CommandLine: 'python3 -c "open(\'a.txt\').read()"' } },
  }),
  encoding: 'utf8',
});
assert.strictEqual(agyDenyRun.status, 0);
assert.strictEqual(JSON.parse(agyDenyRun.stdout).decision, 'deny');

const claudeAllowRun = spawnSync(process.execPath, [HOOK_SCRIPT], {
  input: JSON.stringify({ tool_name: 'Bash', tool_input: { command: 'git status' } }),
  encoding: 'utf8',
});
assert.strictEqual(claudeAllowRun.status, 0);
assert.strictEqual(claudeAllowRun.stdout.trim(), '{}');

const claudeDenyRun = spawnSync(process.execPath, [HOOK_SCRIPT], {
  input: JSON.stringify({ tool_name: 'Bash', tool_input: { command: "sed -i 's/a/b/' x.txt" } }),
  encoding: 'utf8',
});
assert.strictEqual(claudeDenyRun.status, 2);
assert.ok(claudeDenyRun.stderr.includes('native-fast-guard'));

// 8. unified-pretool-guard: emits decision:"allow", avoids duplicate execution, warns on broken guard
const unifiedAllowRun = spawnSync(process.execPath, [UNIFIED_SCRIPT], {
  input: JSON.stringify({ toolCall: { name: 'run_command', args: { CommandLine: 'git status' } } }),
  encoding: 'utf8',
});
assert.strictEqual(unifiedAllowRun.status, 0);
assert.deepStrictEqual(JSON.parse(unifiedAllowRun.stdout), { decision: 'allow' });

// Verify broken sibling guard warns on stderr instead of failing silently
const tmpPlugins = fs.mkdtempSync(path.join(os.tmpdir(), 'nfg-test-'));
try {
  const brokenDir = path.join(tmpPlugins, 'cs-experiment', 'scripts');
  fs.mkdirSync(brokenDir, { recursive: true });
  fs.writeFileSync(path.join(brokenDir, 'enforce-experiment.cjs'), 'syntax error {{{');
  const brokenRun = spawnSync(process.execPath, [UNIFIED_SCRIPT], {
    input: JSON.stringify({ toolCall: { name: 'run_command', args: { CommandLine: 'git status' } } }),
    env: { ...process.env, AGY_PLUGINS_DIR: tmpPlugins },
    encoding: 'utf8',
  });
  assert.strictEqual(brokenRun.status, 0);
  assert.deepStrictEqual(JSON.parse(brokenRun.stdout), { decision: 'allow' });
  assert.ok(brokenRun.stderr.includes('Warning: failed to load'));
} finally {
  fs.rmSync(tmpPlugins, { recursive: true, force: true });
}

// Verify evaluateUnified deduplicates native-fast-guard even when both repo and global copies exist
const dedupRes = evaluateUnified(
  { toolCall: { name: 'run_command', args: { CommandLine: 'python -c "import torch; print(torch.cuda.is_available())"' } } },
  { platform: 'win32' }
);
assert.strictEqual(dedupRes.allowed, true);

console.log('ALL enforce-native & unified-pretool-guard tests passed.');
