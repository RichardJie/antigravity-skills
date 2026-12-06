#!/usr/bin/env node
'use strict';

// Fast (<10ms) zero-dependency PreToolUse gate for Antigravity (`run_command`)
// and Claude Code (`Bash`). Blocks slow `python -c` one-liners, non-scientific
// inline Python stdin pipes, `sed -i` / `perl -i`, standalone `cat` reads (plus
// Windows `type`/`Get-Content`/`gc` only on win32), and pure `cat <<EOF > file`.

const fs = require('fs');

const PY_DASH_C_RE =
  /(?:^|[;&|]\s*|\n\s*)(?:["']?[^\s"';&|]*[/\\])?(?:python(?:3(?:\.\d+)?)?|py)(?:\.exe)?["']?(?:\s+-[A-Za-z0-9]+)*\s+-c\s+/i;

const PY_STDIN_PIPE_RE =
  /(?:\|\s*(?:["']?[^\s"';&|]*[/\\])?(?:python(?:3)?|py)(?:\.exe)?["']?(?:\s+-u)?\s*(?:$|[;&|\r\n]))|(?:(?:python(?:3)?|py)(?:\.exe)?\s+(?:-\s*)?<<)/i;

const HEAVY_PY_ALLOW_RE =
  /\b(?:torch|numpy|pandas|scipy|sklearn|cv2|PIL|matplotlib|h5py|zlib|struct|sqlite3|pytest|unittest|fastapi|vllm)\b/;

const INPLACE_EDIT_RE =
  /(?:^|[;&|\r\n]\s*)(?:sed\s+(?:-[A-Za-z]*i|--in-place)\b|perl\s+-[A-Za-z]*i[A-Za-z]*\s+)/;

const UNIX_SINGLE_READ_RE = /^\s*cat\s+(?!-)\S+/;
const WIN_SINGLE_READ_RE =
  /^\s*(?:cat|type|Get-Content|gc)\s+(?!.*(?:-Wait|-Tail\s+\d+\s+-Wait))\S+/i;

const HEREDOC_OVERWRITE_RE =
  /^\s*cat\s+<<[-~]?\s*['"]?[A-Za-z0-9_]+['"]?\s*>\s*[^|;&]+$/s;

function checkCommand(cmd, platform = process.platform) {
  if (!cmd || !cmd.trim()) return null;

  // 1. Block `python -c` / `python3 -c` / `py -c` (allow `-m` and `.py` scripts).
  if (PY_DASH_C_RE.test(cmd)) {
    return '[native-fast-guard] Blocked `python -c`: use built-in `read_file`/`edit_file`/`write_file` for files, `rg`/`jq`/PowerShell for search and JSON, or run a `.py` file directly.';
  }

  // 2. Block inline Python stdin pipes unless scientific/binary libraries are used.
  if (PY_STDIN_PIPE_RE.test(cmd) && !HEAVY_PY_ALLOW_RE.test(cmd)) {
    return '[native-fast-guard] Blocked inline Python stdin script: use built-in file tools or native `rg`/`jq` for plain text and JSON tasks.';
  }

  // 3. Block in-place `sed -i` / `perl -i` mutations -> use `edit_file`.
  if (INPLACE_EDIT_RE.test(cmd)) {
    return '[native-fast-guard] Blocked `sed -i` / `perl -i`: edit files with built-in `edit_file`.';
  }

  // 4. Block standalone file reads (no pipes/chains/redirections).
  //    On Unix/macOS, only block `cat` so POSIX `type <cmd>` and aliases like `gc` are never blocked.
  if (!/[|;&\r\n<>]/.test(cmd)) {
    const readRe = platform === 'win32' ? WIN_SINGLE_READ_RE : UNIX_SINGLE_READ_RE;
    if (readRe.test(cmd)) {
      return '[native-fast-guard] Blocked standalone shell file read: use built-in `read_file` (zero subprocess overhead, line-range support).';
    }
  }

  // 5. Block pure heredoc file overwrites (`cat <<EOF > file`) -> use `write_file`.
  if (HEREDOC_OVERWRITE_RE.test(cmd)) {
    return '[native-fast-guard] Blocked `cat <<EOF > file`: create or overwrite files with built-in `write_file`.';
  }

  return null;
}

function evaluatePayload(payload, options = {}) {
  const platform = options.platform || process.platform;
  const isClaude = Boolean(
    payload && typeof payload.tool_name === 'string' && !payload.toolCall
  );
  if (!payload || typeof payload !== 'object') {
    return { isClaude, allowed: true, reason: null };
  }

  const toolName = isClaude
    ? String(payload.tool_name || '')
    : String(payload.toolCall?.name || '');
  if (toolName !== 'run_command' && toolName !== 'Bash') {
    return { isClaude, allowed: true, reason: null };
  }

  const args = isClaude
    ? payload.tool_input || {}
    : payload.toolCall?.args || {};
  const cmd = String(args.CommandLine ?? args.command ?? '').trim();
  const reason = checkCommand(cmd, platform);
  return { isClaude, allowed: !reason, reason };
}

function emitDecision({ isClaude, allowed, reason }) {
  if (allowed) {
    process.stdout.write(isClaude ? '{}\n' : '{"decision":"ask"}');
    process.exit(0);
  }
  if (isClaude) {
    process.stderr.write(`${reason}\n`);
    process.exit(2);
  }
  process.stdout.write(JSON.stringify({ decision: 'deny', reason }));
  process.exit(0);
}

if (require.main === module) {
  const runRaw = (rawText) => {
    try {
      const trimmed = String(rawText || '').trim();
      if (!trimmed) {
        return emitDecision({ isClaude: false, allowed: true, reason: null });
      }
      return emitDecision(evaluatePayload(JSON.parse(trimmed)));
    } catch {
      return emitDecision({ isClaude: false, allowed: true, reason: null });
    }
  };

  try {
    runRaw(fs.readFileSync(0, 'utf8'));
  } catch (err) {
    if (err && (err.code === 'EAGAIN' || err.code === 'EWOULDBLOCK')) {
      let raw = '';
      process.stdin.setEncoding('utf8');
      process.stdin.on('data', (chunk) => {
        raw += chunk;
      });
      process.stdin.on('end', () => runRaw(raw));
      process.stdin.on('error', () => runRaw(''));
    } else {
      runRaw('');
    }
  }
} else {
  module.exports = { evaluatePayload, checkCommand };
}
