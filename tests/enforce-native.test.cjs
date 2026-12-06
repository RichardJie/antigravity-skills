'use strict';

const assert = require('assert');
const { evaluatePayload, checkCommand } = require('../plugins/native-fast-guard/scripts/enforce-native.cjs');

// 1. python -c blocked; .py script and -m pytest allowed
assert.ok(checkCommand('python -c "print(1)"'));
assert.ok(checkCommand('python3 -u -c "import json"'));
assert.strictEqual(checkCommand('python3 train.py --seed 42'), null);
assert.strictEqual(checkCommand('python3 -m pytest tests/'), null);

// 2. inline python stdin blocked for plain text, allowed for numpy/torch
assert.ok(checkCommand('echo "{}" | python3'));
assert.strictEqual(checkCommand('python3 - <<EOF\nimport numpy as np\nEOF'), null);

// 3. sed -i / perl -i blocked; non-inplace sed allowed
assert.ok(checkCommand("sed -i 's/a/b/g' foo.txt"));
assert.strictEqual(checkCommand("git log | sed 's/a/b/'"), null);

// 4. Platform-aware standalone read check: POSIX `type node` and `gc` allowed on macOS/Linux
assert.ok(checkCommand('cat README.md', 'darwin'));
assert.strictEqual(checkCommand('cat README.md | jq .', 'darwin'), null);
assert.strictEqual(checkCommand('type node', 'darwin'), null);
assert.strictEqual(checkCommand('type git', 'linux'), null);
assert.strictEqual(checkCommand('gc status', 'darwin'), null);
assert.ok(checkCommand('type README.md', 'win32'));
assert.ok(checkCommand('Get-Content config.json', 'win32'));
assert.strictEqual(checkCommand('Get-Content app.log -Wait', 'win32'), null);

// 5. Pure heredoc overwrite blocked
assert.ok(checkCommand("cat << 'EOF' > out.txt"));

// 6. Antigravity & Claude Code payload shapes
const agyBlock = evaluatePayload({
  toolCall: { name: 'run_command', args: { CommandLine: 'python3 -c "x=1"' } },
});
assert.strictEqual(agyBlock.isClaude, false);
assert.strictEqual(agyBlock.allowed, false);

const claudeAllow = evaluatePayload(
  { tool_name: 'Bash', tool_input: { command: 'type node' } },
  { platform: 'darwin' }
);
assert.strictEqual(claudeAllow.isClaude, true);
assert.strictEqual(claudeAllow.allowed, true);

console.log('ALL enforce-native tests passed.');
