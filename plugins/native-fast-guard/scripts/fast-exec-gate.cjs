#!/usr/bin/env node
'use strict';

/**
 * Unified zero-dependency PreToolUse gate for Antigravity (`read_file`, `write_file`, `edit_file`, `run_command`)
 * and Claude Code (`Read`, `Write`, `Edit`, `MultiEdit`, `Bash`):
 *   1. `enforce-native`: Hard-blocks slow `python -c` / inline Python for plain file/JSON/text/dir ops
 *      and shell `Get-Content`/`cat`/`sed -i` that bypass fast built-in tools.
 *   2. `dedup-guard`:
 *      - Tracks all recent read ranges per file (up to 16 ranges while mtimeMs & size stay unchanged,
 *        within 25 steps / 10 min) and hard-blocks re-reading any already-covered range.
 *      - Caps fragmented micro-reads (<=200 lines on files >4 KB) at 2 slices per unchanged file,
 *        forcing a 300-800 line window read or `rg` / `Select-String` lookup instead of salami-slicing.
 *      - Hard-blocks re-running the exact same read-only command within the same user turn & 60s
 *        when no file edits or mutating commands occurred in between.
 *   3. `rtk-rewrite`: Transparently rewrites supported dev CLI commands (`git`, `npm`, `pytest`, `cargo`,
 *      `docker`, `gh`, `rg`, etc.) via cross-platform `rtk` binary discovery when `rtk` is installed,
 *      safely skipping PowerShell-specific syntax and Windows PS 5.1-incompatible `&&` / `||`.
 */

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { checkCommand } = require('./enforce-native.cjs');

const READ_STEP_WINDOW = 25;
const READ_TTL_MS = 10 * 60_000;
const CMD_TTL_MS = 60_000;
const FULL_READ_SAFE_MAX_BYTES = 45_000;
const MAX_RANGES_PER_FILE = 16;
const SMALL_SLICE_MAX_LINES = 200;
const SMALL_SLICE_MIN_FILE_BYTES = 4096;
const SMALL_SLICE_LIMIT = 2;

const RTK_CANDIDATE_HEAD_RE =
  /^(?:git|gh|npm|pnpm|yarn|npx|bun|cargo|pytest|ruff|mypy|tsc|eslint|prettier|vitest|jest|playwright|go|golangci-lint|docker|kubectl|rg|grep|ls|find|tree|diff|pip|uv|prisma|next)\b/;

const PS_SYNTAX_RE =
  /(?:\$[A-Za-z_({\[]|@['"]|\b(?:Get|Set|New|Remove|Copy|Move|Rename|Select|Where|ForEach|Sort|Measure|ConvertFrom|ConvertTo|Invoke|Start|Stop|Restart|Test|Out|Write|Read|Resolve|Expand|Compress)-[A-Za-z]+\b|\|`r|`n)/i;

const MUTATING_CMD_RE =
  /(?:\b(?:rm|del|erase|mv|move|cp|copy|mkdir|md|rmdir|touch|chmod|chown|kill|pkill|taskkill|Stop-Process|Start-Process|Restart-Service|Stop-Service|Start-Service|New-Item|Set-Item|Set-Content|Add-Content|Clear-Content|Remove-Item|Copy-Item|Move-Item|Rename-Item|Expand-Archive|Invoke-RestMethod|systemctl|service|apt|apt-get|yum|dnf|pacman|brew|winget|scoop|choco|pip\s+install|npm\s+(?:i|install|ci|run\s+build|publish)|pnpm\s+(?:i|install|add)|yarn\s+add|cargo\s+(?:build|install)|git\s+(?:add|commit|push|pull|checkout|switch|merge|rebase|reset|stash|clean|apply|cherry-pick)|docker\s+(?:run|exec|stop|rm|restart|build|compose\s+up)|ssh\b.*\b(?:systemctl|restart|reload|cp|mv|rm|sed|tee|python|bash|sh)\b)\b|PUT\s+\/|POST\s+\/|DELETE\s+\/|PATCH\s+\/|(?<![-])[>]{1,2})/i;

const USER_RETRY_OVERRIDE_RE =
  /(?:再跑|重跑|重新测试|再测|重试|再试|刷新|rerun|re-run|retry|run\s+again|check\s+again)/i;

function resolveRtkBin(customBin) {
  const exeName = process.platform === 'win32' ? 'rtk.exe' : 'rtk';
  const explicit = customBin || process.env.RTK_BIN;
  if (explicit) {
    return fs.existsSync(explicit) ? explicit : null;
  }

  const candidates = [];
  const home = os.homedir();
  if (home) {
    candidates.push(path.join(home, '.local', 'bin', exeName));
    candidates.push(path.join(home, '.cargo', 'bin', exeName));
  }
  if (process.platform !== 'win32') {
    candidates.push('/opt/homebrew/bin/rtk', '/usr/local/bin/rtk');
  }
  const envPath = String(process.env.PATH || process.env.Path || '');
  for (const dir of envPath.split(path.delimiter)) {
    const trimmed = dir.trim().replace(/^"|"$/g, '');
    if (trimmed) candidates.push(path.join(trimmed, exeName));
  }

  for (const candidate of candidates) {
    try {
      if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
        return candidate;
      }
    } catch {
      // Ignore unreadable PATH entries
    }
  }
  return null;
}

function normPath(p) {
  if (!p) return '';
  const resolved = path.resolve(String(p));
  return process.platform === 'win32' ? resolved.toLowerCase() : resolved;
}

function getStateFile(convId) {
  const safe = String(convId || 'default').replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 64);
  return path.join(os.tmpdir(), `agy-fast-gate-${safe}.json`);
}

function loadState(file) {
  try {
    const data = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (data && typeof data === 'object') {
      return {
        lastUserInput: String(data.lastUserInput || ''),
        mutationEpoch: Number(data.mutationEpoch || 0),
        reads: data.reads && typeof data.reads === 'object' ? data.reads : {},
        cmds: data.cmds && typeof data.cmds === 'object' ? data.cmds : {},
      };
    }
  } catch {
    // Fresh state
  }
  return { lastUserInput: '', mutationEpoch: 0, reads: {}, cmds: {} };
}

function saveState(file, state) {
  try {
    const readKeys = Object.keys(state.reads);
    if (readKeys.length > 120) {
      for (const k of readKeys.slice(0, readKeys.length - 80)) delete state.reads[k];
    }
    const cmdKeys = Object.keys(state.cmds);
    if (cmdKeys.length > 60) {
      for (const k of cmdKeys.slice(0, cmdKeys.length - 40)) delete state.cmds[k];
    }
    fs.writeFileSync(file, JSON.stringify(state), 'utf8');
  } catch {
    // Ignore write failures
  }
}

function safeStat(filePath) {
  try {
    const st = fs.statSync(filePath);
    if (!st.isFile()) return null;
    return { mtimeMs: st.mtimeMs, size: st.size };
  } catch {
    return null;
  }
}

function rangeCovers(prev, cur, fileSize) {
  if ((prev.byteOffset || 0) !== (cur.byteOffset || 0)) return false;
  if (prev.full && fileSize <= FULL_READ_SAFE_MAX_BYTES) return true;
  if (prev.full && cur.full) return true;
  if (!prev.full && !cur.full) {
    return prev.start <= cur.start && prev.end >= cur.end;
  }
  return false;
}

function normalizeReadEntry(prev) {
  if (!prev || typeof prev !== 'object') return null;
  if (Array.isArray(prev.ranges)) return prev;
  return {
    mtimeMs: prev.mtimeMs,
    size: prev.size,
    smallSliceCount: prev.full ? 0 : 1,
    lastStepIdx: prev.stepIdx ?? null,
    ts: prev.ts || 0,
    ranges: [
      {
        full: Boolean(prev.full),
        start: prev.start,
        end: prev.end,
        byteOffset: prev.byteOffset || 0,
        stepIdx: prev.stepIdx ?? null,
      },
    ],
  };
}

function tryRtkRewrite(cmd, customBin) {
  const trimmed = cmd.trim();
  if (!trimmed || trimmed.includes('\n') || trimmed.includes('\r') || trimmed.includes('<<')) {
    return null;
  }
  if (/^rtk(?:\.exe)?\b/i.test(trimmed)) return null;
  if (!RTK_CANDIDATE_HEAD_RE.test(trimmed)) return null;
  if (PS_SYNTAX_RE.test(trimmed)) return null;

  const rtkBinPath = resolveRtkBin(customBin);
  if (!rtkBinPath) return null;

  try {
    const env = Object.assign({}, process.env);
    delete env.RTK_REWRITE_HOST;
    const res = spawnSync(rtkBinPath, ['rewrite', '--', trimmed], {
      encoding: 'utf8',
      timeout: 1500,
      windowsHide: true,
      env,
    });
    if (res.error) return null;
    if (res.status !== 0 && res.status !== 3) return null;
    const rewritten = String(res.stdout || '').trim();
    if (!rewritten || rewritten === trimmed) return null;

    if (
      process.platform === 'win32' &&
      ((rewritten.includes('&&') && !trimmed.includes('&&')) ||
        (rewritten.includes('||') && !trimmed.includes('||')))
    ) {
      return null;
    }
    return rewritten;
  } catch {
    return null;
  }
}

function evaluateGate(payload, options = {}) {
  const isClaude = Boolean(
    payload && typeof payload.tool_name === 'string' && !payload.toolCall
  );
  if (!payload || typeof payload !== 'object') {
    return { isClaude, decision: 'allow' };
  }

  const rawTool = isClaude
    ? String(payload.tool_name || '')
    : String(payload.toolCall?.name || '');
  const args = (isClaude ? payload.tool_input : payload.toolCall?.args) || {};
  const convId = payload.conversationId || payload.session_id || 'default';
  const stepIdx = typeof payload.stepIdx === 'number' ? payload.stepIdx : null;
  const lastUserInput = String(payload.lastUserInput || '');
  const nowMs = typeof options.nowMs === 'number' ? options.nowMs : Date.now();
  const stateFile = options.stateFile || getStateFile(convId);
  const state = loadState(stateFile);

  if (lastUserInput && lastUserInput !== state.lastUserInput) {
    state.lastUserInput = lastUserInput;
    state.cmds = {};
  }

  const toolLower = rawTool.toLowerCase();

  // 1. File mutation tools: invalidate read cache for that path & bump mutationEpoch
  if (
    toolLower === 'write_file' ||
    toolLower === 'edit_file' ||
    toolLower === 'write' ||
    toolLower === 'edit' ||
    toolLower === 'multi_edit' ||
    toolLower === 'multiedit'
  ) {
    const targetPath = normPath(args.Path || args.file_path || args.path || '');
    if (targetPath) delete state.reads[targetPath];
    state.mutationEpoch += 1;
    state.cmds = {};
    saveState(stateFile, state);
    return { isClaude, decision: 'allow' };
  }

  // 2. File read tool: multi-range duplicate dedup + fragmented micro-read cap
  if (toolLower === 'read_file' || toolLower === 'read') {
    const rawPath = args.Path || args.file_path || args.path || '';
    const key = normPath(rawPath);
    if (!key) return { isClaude, decision: 'allow' };

    if (
      args.DocumentOptions ||
      args.SpreadsheetOptions ||
      args.AudioOptions ||
      args.VideoOptions ||
      args.ImageOptions
    ) {
      return { isClaude, decision: 'allow' };
    }

    const st = safeStat(rawPath);
    if (!st) return { isClaude, decision: 'allow' };

    const hasStart = typeof args.StartLine === 'number' || typeof args.offset === 'number';
    const hasEnd = typeof args.EndLine === 'number' || typeof args.limit === 'number';
    const curRange = {
      full: !hasStart && !hasEnd,
      start: Number(args.StartLine ?? args.offset ?? 1),
      end: Number(
        args.EndLine ??
          (args.limit ? Number(args.offset ?? 1) + Number(args.limit) - 1 : Number.MAX_SAFE_INTEGER)
      ),
      byteOffset: Number(args.ByteOffset ?? 0),
      stepIdx,
    };

    let prev = normalizeReadEntry(state.reads[key]);
    const stale =
      !prev ||
      prev.mtimeMs !== st.mtimeMs ||
      prev.size !== st.size ||
      nowMs - (prev.ts || 0) > READ_TTL_MS ||
      (stepIdx !== null &&
        prev.lastStepIdx !== null &&
        (stepIdx <= prev.lastStepIdx || stepIdx - prev.lastStepIdx > READ_STEP_WINDOW));

    if (stale) {
      prev = null;
    }

    if (prev) {
      const coveredBy = prev.ranges.find((r) => rangeCovers(r, curRange, st.size));
      if (coveredBy) {
        return {
          isClaude,
          decision: 'deny',
          reason: `[dedup-guard] Blocked duplicate read_file on "${path.basename(String(rawPath))}": file is unchanged on disk (same mtime & size) and this range was already read${coveredBy.stepIdx !== null ? ` at step ${coveredBy.stepIdx}` : ''}. Reuse the content already in context and proceed directly.`,
        };
      }
    }

    const span = curRange.full ? Infinity : curRange.end - curRange.start + 1;
    const isSmallSlice =
      !curRange.full &&
      curRange.byteOffset === 0 &&
      span >= 0 &&
      span <= SMALL_SLICE_MAX_LINES &&
      st.size > SMALL_SLICE_MIN_FILE_BYTES;

    if (isSmallSlice && prev && prev.smallSliceCount >= SMALL_SLICE_LIMIT) {
      return {
        isClaude,
        decision: 'deny',
        reason: `[dedup-guard] Blocked fragmented micro-read (#${prev.smallSliceCount + 1} small slice <=${SMALL_SLICE_MAX_LINES} lines) on unchanged "${path.basename(String(rawPath))}": read_file supports up to 800 lines per call. Read a 300-800 line window in one call, or locate exact lines first with rg / Select-String.`,
      };
    }

    const nextRanges = prev ? prev.ranges.slice(-(MAX_RANGES_PER_FILE - 1)) : [];
    nextRanges.push(curRange);
    state.reads[key] = {
      mtimeMs: st.mtimeMs,
      size: st.size,
      smallSliceCount: (prev ? prev.smallSliceCount : 0) + (isSmallSlice ? 1 : 0),
      lastStepIdx: stepIdx,
      ts: nowMs,
      ranges: nextRanges,
    };
    saveState(stateFile, state);
    return { isClaude, decision: 'allow' };
  }

  // 3. Shell command execution: enforce-native -> dedup-guard -> optional RTK compression rewrite
  if (toolLower === 'run_command' || toolLower === 'bash') {
    const cmdField = isClaude ? 'command' : 'CommandLine';
    const cmd = String(args.CommandLine ?? args.command ?? '').trim();
    if (!cmd) return { isClaude, decision: 'allow' };

    const nativeBlockReason = checkCommand(cmd, options.platform || process.platform);
    if (nativeBlockReason) {
      return { isClaude, decision: 'deny', reason: nativeBlockReason };
    }

    const isMutating = Boolean(args.IsDaemon) || MUTATING_CMD_RE.test(cmd);
    if (isMutating) {
      state.mutationEpoch += 1;
      state.cmds = {};
      saveState(stateFile, state);
    } else if (!USER_RETRY_OVERRIDE_RE.test(lastUserInput)) {
      const cmdKey = `${String(payload.cwd || '')}||${cmd}`;
      const prevCmd = state.cmds[cmdKey];
      if (
        prevCmd &&
        prevCmd.epoch === state.mutationEpoch &&
        nowMs - prevCmd.ts <= CMD_TTL_MS &&
        (stepIdx === null || prevCmd.stepIdx === null || stepIdx > prevCmd.stepIdx)
      ) {
        return {
          isClaude,
          decision: 'deny',
          reason: `[dedup-guard] Blocked duplicate run_command: this exact read-only command already ran${prevCmd.stepIdx !== null ? ` at step ${prevCmd.stepIdx}` : ' moments ago'} with no file edits or state changes since. Reuse its previous output directly.`,
        };
      }
      state.cmds[cmdKey] = {
        epoch: state.mutationEpoch,
        stepIdx,
        ts: nowMs,
      };
      saveState(stateFile, state);
    }

    const rewritten = tryRtkRewrite(cmd, options.rtkBin);
    if (rewritten) {
      return {
        isClaude,
        decision: 'allow',
        overwrite: { [cmdField]: rewritten },
      };
    }

    return { isClaude, decision: 'allow' };
  }

  return { isClaude, decision: 'allow' };
}

function evaluatePayload(payload, options = {}) {
  const res = evaluateGate(payload, options);
  return {
    isClaude: res.isClaude,
    allowed: res.decision !== 'deny',
    decision: res.decision,
    reason: res.reason || null,
    overwrite: res.overwrite || null,
  };
}

function emitResult(res) {
  if (res.isClaude) {
    if (res.decision === 'deny') {
      process.stderr.write(`${res.reason || 'Blocked by fast-exec-gate'}\n`);
      process.exit(2);
    }
    if (res.overwrite) {
      process.stdout.write(
        JSON.stringify({
          hookSpecificOutput: {
            hookEventName: 'PreToolUse',
            permissionDecision: 'allow',
            permissionDecisionReason: 'RTK auto-rewrite',
            updatedInput: res.overwrite,
          },
        }) + '\n'
      );
      process.exit(0);
    }
    process.stdout.write('{}\n');
    process.exit(0);
  }

  const out = { decision: res.decision || 'allow' };
  if (res.reason) out.reason = res.reason;
  if (res.overwrite) out.overwrite = res.overwrite;
  process.stdout.write(JSON.stringify(out) + '\n');
  process.exit(0);
}

if (require.main === module) {
  const runRaw = (rawText) => {
    try {
      const trimmed = String(rawText || '').trim();
      if (!trimmed) return emitResult({ isClaude: false, decision: 'allow' });
      return emitResult(evaluateGate(JSON.parse(trimmed)));
    } catch {
      return emitResult({ isClaude: false, decision: 'allow' });
    }
  };

  try {
    runRaw(fs.readFileSync(0, 'utf8'));
  } catch (err) {
    if (err && (err.code === 'EAGAIN' || err.code === 'EWOULDBLOCK')) {
      let raw = '';
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        runRaw(raw);
      };
      const timer = setTimeout(finish, 1000);
      if (typeof timer.unref === 'function') timer.unref();
      process.stdin.setEncoding('utf8');
      process.stdin.on('data', (chunk) => {
        raw += chunk;
      });
      process.stdin.on('end', finish);
      process.stdin.on('error', finish);
    } else {
      runRaw('');
    }
  }
} else {
  module.exports = { evaluateGate, evaluatePayload, tryRtkRewrite, resolveRtkBin };
}
