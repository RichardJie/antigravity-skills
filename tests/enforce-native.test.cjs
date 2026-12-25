'use strict';

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { checkCommand } = require('../plugins/native-fast-guard/scripts/enforce-native.cjs');
const {
  evaluateGate,
  evaluatePayload: evaluateFastGate,
  resolveRtkBin,
} = require('../plugins/native-fast-guard/scripts/fast-exec-gate.cjs');
const { evaluateUnified } = require('../scripts/unified-pretool-guard.cjs');

const HOOK_SCRIPT = path.resolve(__dirname, '../plugins/native-fast-guard/scripts/enforce-native.cjs');
const FAST_GATE_SCRIPT = path.resolve(__dirname, '../plugins/native-fast-guard/scripts/fast-exec-gate.cjs');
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

const pyDenyMsg = checkCommand('python -c "open(\'a.txt\').read()"');
assert.ok(pyDenyMsg && /Do NOT bypass by writing a temporary `\.py` script/.test(pyDenyMsg));

assert.strictEqual(checkCommand('python -c "import torch; print(torch.cuda.is_available())"'), null);
assert.strictEqual(checkCommand('python -c "import sys; print(sys.executable, sys.version)"'), null);
assert.strictEqual(checkCommand('python -c "import mypkg; print(mypkg.__version__, mypkg.__file__)"'), null);
assert.strictEqual(checkCommand('python -c "import torch, json; print(json.dumps({\'cuda\': torch.cuda.is_available()}))"'), null);
assert.strictEqual(checkCommand('python -c "print(sum(range(100)))"'), null);
assert.strictEqual(checkCommand('python3 train.py --seed 42'), null);
assert.strictEqual(checkCommand('python3 -m pytest tests/'), null);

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

// 7. Antigravity & Claude Code CLI stdio contract for enforce-native.cjs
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
const tmpPlugins = fs.mkdtempSync(path.join(os.tmpdir(), 'nfg-test-'));
const tmpUnifiedState = path.join(tmpPlugins, 'state.json');
try {
  const unifiedAllowRun = spawnSync(process.execPath, [UNIFIED_SCRIPT], {
    input: JSON.stringify({
      conversationId: 'test-unified-allow',
      toolCall: { name: 'run_command', args: { CommandLine: 'echo ok' } },
    }),
    encoding: 'utf8',
  });
  assert.strictEqual(unifiedAllowRun.status, 0);
  assert.deepStrictEqual(JSON.parse(unifiedAllowRun.stdout), { decision: 'allow' });

  const brokenDir = path.join(tmpPlugins, 'cs-experiment', 'scripts');
  fs.mkdirSync(brokenDir, { recursive: true });
  fs.writeFileSync(path.join(brokenDir, 'enforce-experiment.cjs'), 'syntax error {{{');
  const brokenRun = spawnSync(process.execPath, [UNIFIED_SCRIPT], {
    input: JSON.stringify({
      conversationId: 'test-unified-broken',
      toolCall: { name: 'run_command', args: { CommandLine: 'echo ok' } },
    }),
    env: { ...process.env, AGY_PLUGINS_DIR: tmpPlugins },
    encoding: 'utf8',
  });
  assert.strictEqual(brokenRun.status, 0);
  assert.deepStrictEqual(JSON.parse(brokenRun.stdout), { decision: 'allow' });
  assert.ok(brokenRun.stderr.includes('Warning: failed to load'));

  const dedupRes = evaluateUnified(
    { toolCall: { name: 'run_command', args: { CommandLine: 'python -c "import torch; print(torch.cuda.is_available())"' } } },
    { platform: 'win32', stateFile: tmpUnifiedState, nowMs: 1000 }
  );
  assert.strictEqual(dedupRes.allowed, true);
} finally {
  fs.rmSync(tmpPlugins, { recursive: true, force: true });
}

// 9. fast-exec-gate.cjs: default enabled check, enforce-native, multi-range dedup, micro-slice cap, cmd dedup, stdio contracts
const hookManifest = JSON.parse(
  fs.readFileSync(path.resolve(__dirname, '../plugins/native-fast-guard/hooks.json'), 'utf8')
);
assert.strictEqual(hookManifest['native-fast-guard'].enabled, true);

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'feg-test-'));
const sf = path.join(tmpDir, 'state.json');
const smallFile = path.join(tmpDir, 'small.txt');
const bigFile = path.join(tmpDir, 'big.yaml');
fs.writeFileSync(smallFile, 'hello world\n');
fs.writeFileSync(bigFile, Array.from({ length: 1200 }, (_, i) => `line_${i + 1}: value`).join('\n'));

try {
  // Inline Python denied; torch allowed
  assert.strictEqual(
    evaluateGate(
      { toolCall: { name: 'run_command', args: { CommandLine: 'python -c "import json; print(open(1))"' } }, stepIdx: 1, lastUserInput: 't' },
      { stateFile: sf, nowMs: 1000 }
    ).decision,
    'deny'
  );
  assert.strictEqual(
    evaluateFastGate(
      { toolCall: { name: 'run_command', args: { CommandLine: 'python -c "import torch; print(torch.cuda.is_available())"' } }, stepIdx: 2, lastUserInput: 't' },
      { stateFile: sf, nowMs: 2000 }
    ).allowed,
    true
  );

  // Full read -> duplicate denied -> edit invalidates -> re-read allowed
  assert.strictEqual(
    evaluateGate({ toolCall: { name: 'read_file', args: { Path: smallFile } }, stepIdx: 3, lastUserInput: 't' }, { stateFile: sf, nowMs: 3000 }).decision,
    'allow'
  );
  assert.strictEqual(
    evaluateGate({ toolCall: { name: 'read_file', args: { Path: smallFile } }, stepIdx: 4, lastUserInput: 't' }, { stateFile: sf, nowMs: 4000 }).decision,
    'deny'
  );
  assert.strictEqual(
    evaluateGate({ toolCall: { name: 'edit_file', args: { Path: smallFile } }, stepIdx: 5, lastUserInput: 't' }, { stateFile: sf, nowMs: 5000 }).decision,
    'allow'
  );
  assert.strictEqual(
    evaluateGate({ toolCall: { name: 'read_file', args: { Path: smallFile } }, stepIdx: 6, lastUserInput: 't' }, { stateFile: sf, nowMs: 6000 }).decision,
    'allow'
  );

  // Multi-range & fragmented micro-read cap on >4 KB file
  assert.strictEqual(
    evaluateGate({ toolCall: { name: 'read_file', args: { Path: bigFile, StartLine: 1, EndLine: 60 } }, stepIdx: 7, lastUserInput: 't' }, { stateFile: sf, nowMs: 7000 }).decision,
    'allow'
  );
  assert.strictEqual(
    evaluateGate({ toolCall: { name: 'read_file', args: { Path: bigFile, StartLine: 100, EndLine: 160 } }, stepIdx: 8, lastUserInput: 't' }, { stateFile: sf, nowMs: 8000 }).decision,
    'allow'
  );
  // Overlapping range from slice #1 must still be blocked even after slice #2 was read
  const dupRangeRes = evaluateGate(
    { toolCall: { name: 'read_file', args: { Path: bigFile, StartLine: 10, EndLine: 40 } }, stepIdx: 9, lastUserInput: 't' },
    { stateFile: sf, nowMs: 9000 }
  );
  assert.strictEqual(dupRangeRes.decision, 'deny');
  assert.ok(/Blocked duplicate read_file/.test(dupRangeRes.reason));

  // 3rd micro-slice (<=200 lines) on unchanged >4 KB file must be blocked
  const microSliceRes = evaluateGate(
    { toolCall: { name: 'read_file', args: { Path: bigFile, StartLine: 200, EndLine: 260 } }, stepIdx: 10, lastUserInput: 't' },
    { stateFile: sf, nowMs: 10000 }
  );
  assert.strictEqual(microSliceRes.decision, 'deny');
  assert.ok(/Blocked fragmented micro-read \(#3 small slice <=200 lines\)/.test(microSliceRes.reason));

  // Large 400-line / 800-line pagination window must remain allowed
  assert.strictEqual(
    evaluateGate({ toolCall: { name: 'read_file', args: { Path: bigFile, StartLine: 200, EndLine: 599 } }, stepIdx: 11, lastUserInput: 't' }, { stateFile: sf, nowMs: 11000 }).decision,
    'allow'
  );
  assert.strictEqual(
    evaluateGate({ toolCall: { name: 'read_file', args: { Path: bigFile, StartLine: 600, EndLine: 1200 } }, stepIdx: 12, lastUserInput: 't' }, { stateFile: sf, nowMs: 12000 }).decision,
    'allow'
  );

  // Command dedup within same turn; reset on mutating command and new lastUserInput
  assert.strictEqual(
    evaluateGate({ toolCall: { name: 'run_command', args: { CommandLine: 'whoami' } }, stepIdx: 13, lastUserInput: 't', cwd: tmpDir }, { stateFile: sf, nowMs: 13000 }).decision,
    'allow'
  );
  assert.strictEqual(
    evaluateGate({ toolCall: { name: 'run_command', args: { CommandLine: 'whoami' } }, stepIdx: 14, lastUserInput: 't', cwd: tmpDir }, { stateFile: sf, nowMs: 14000 }).decision,
    'deny'
  );
  assert.strictEqual(
    evaluateGate({ toolCall: { name: 'run_command', args: { CommandLine: 'New-Item -ItemType File x.tmp' } }, stepIdx: 15, lastUserInput: 't', cwd: tmpDir }, { stateFile: sf, nowMs: 15000 }).decision,
    'allow'
  );
  assert.strictEqual(
    evaluateGate({ toolCall: { name: 'run_command', args: { CommandLine: 'whoami' } }, stepIdx: 16, lastUserInput: 't', cwd: tmpDir }, { stateFile: sf, nowMs: 16000 }).decision,
    'allow'
  );
  assert.strictEqual(
    evaluateGate({ toolCall: { name: 'run_command', args: { CommandLine: 'whoami' } }, stepIdx: 17, lastUserInput: 'new turn', cwd: tmpDir }, { stateFile: sf, nowMs: 17000 }).decision,
    'allow'
  );

  // Claude Code stdio contract on duplicate Read -> exit code 2 + stderr
  const claudeRead1 = spawnSync(process.execPath, [FAST_GATE_SCRIPT], {
    input: JSON.stringify({ session_id: 'feg-claude-test', tool_name: 'Read', tool_input: { file_path: smallFile }, stepIdx: 1 }),
    encoding: 'utf8',
  });
  assert.strictEqual(claudeRead1.status, 0);
  assert.strictEqual(claudeRead1.stdout.trim(), '{}');

  const claudeRead2 = spawnSync(process.execPath, [FAST_GATE_SCRIPT], {
    input: JSON.stringify({ session_id: 'feg-claude-test', tool_name: 'Read', tool_input: { file_path: smallFile }, stepIdx: 2 }),
    encoding: 'utf8',
  });
  assert.strictEqual(claudeRead2.status, 2);
  assert.ok(claudeRead2.stderr.includes('dedup-guard'));

  // Antigravity stdio contract: always exit 0 with explicit decision
  const agyGateAllow = spawnSync(process.execPath, [FAST_GATE_SCRIPT], {
    input: JSON.stringify({ conversationId: 'feg-agy-test', toolCall: { name: 'run_command', args: { CommandLine: 'echo hi' } }, stepIdx: 1 }),
    encoding: 'utf8',
  });
  assert.strictEqual(agyGateAllow.status, 0);
  assert.strictEqual(JSON.parse(agyGateAllow.stdout).decision, 'allow');

  // Optional RTK rewrite test when rtk is installed locally
  if (resolveRtkBin()) {
    const rtkRes = evaluateGate(
      { toolCall: { name: 'run_command', args: { CommandLine: 'git status' } }, stepIdx: 18, lastUserInput: 'rtk' },
      { stateFile: sf, nowMs: 18000 }
    );
    assert.strictEqual(rtkRes.decision, 'allow');
    assert.strictEqual(rtkRes.overwrite.CommandLine, 'rtk git status');
  }
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
  for (const name of ['agy-fast-gate-feg-claude-test.json', 'agy-fast-gate-feg-agy-test.json', 'agy-fast-gate-test-unified-allow.json', 'agy-fast-gate-test-unified-broken.json']) {
    try { fs.unlinkSync(path.join(os.tmpdir(), name)); } catch {}
  }
}

console.log('ALL enforce-native, fast-exec-gate & unified-pretool-guard tests passed.');
