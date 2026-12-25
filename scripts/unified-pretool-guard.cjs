#!/usr/bin/env node
'use strict';

// Optional single-process PreToolUse dispatcher for users who enable
// native-fast-guard + cs-experiment + cs-writing together.
// Cuts sequential Node.js cold starts down to 1 process per tool call.
//
// Usage: disable individual hooks in sibling plugins and point one hooks.json
// entry (`matcher: "read_file|write_file|edit_file|run_command|call_mcp_tool"`) at this file.

const fs = require('fs');
const os = require('os');
const path = require('path');

function resolvePluginsRoot() {
  if (process.env.AGY_PLUGINS_DIR) return process.env.AGY_PLUGINS_DIR;
  return path.join(os.homedir(), '.gemini', 'config', 'plugins');
}

function loadGuard(candidatePaths) {
  for (const modPath of candidatePaths) {
    const resolved = path.resolve(modPath);
    if (!fs.existsSync(resolved)) continue;
    try {
      const mod = require(resolved);
      if (mod && typeof mod.evaluatePayload === 'function') {
        return { mod, resolved };
      }
      process.stderr.write(
        `[unified-pretool-guard] Warning: ${resolved} does not export evaluatePayload\n`
      );
      return null;
    } catch (err) {
      process.stderr.write(
        `[unified-pretool-guard] Warning: failed to load ${resolved}: ${err.message}\n`
      );
      return null;
    }
  }
  return null;
}

function normalizeResult(res) {
  if (!res) return { allowed: true, reason: null, overwrite: null, isClaude: false };
  const isClaude = Boolean(res.isClaude || res.harness === 'claude');
  const allowed =
    typeof res.allowed === 'boolean' ? res.allowed : res.decision !== 'deny';
  return {
    isClaude,
    allowed,
    reason: res.reason || null,
    overwrite: res.overwrite || null,
  };
}

function evaluateUnified(payload, options = {}) {
  const pluginsRoot = options.pluginsRoot || resolvePluginsRoot();
  const isClaude = Boolean(
    payload && typeof payload.tool_name === 'string' && !payload.toolCall
  );
  const toolName = isClaude
    ? String(payload?.tool_name || '')
    : String(payload?.toolCall?.name || '');

  // Each logical guard resolves to at most ONE file (first existing candidate wins),
  // preventing duplicate execution when both repo checkout and global install exist.
  const guardGroups = [];
  if (
    [
      'read_file',
      'Read',
      'write_file',
      'Write',
      'edit_file',
      'Edit',
      'MultiEdit',
      'run_command',
      'Bash',
    ].includes(toolName)
  ) {
    guardGroups.push({
      id: 'native-fast-guard',
      paths: [
        path.join(__dirname, '..', 'plugins', 'native-fast-guard', 'scripts', 'fast-exec-gate.cjs'),
        path.join(pluginsRoot, 'native-fast-guard', 'scripts', 'fast-exec-gate.cjs'),
        path.join(__dirname, '..', 'plugins', 'native-fast-guard', 'scripts', 'enforce-native.cjs'),
        path.join(pluginsRoot, 'native-fast-guard', 'scripts', 'enforce-native.cjs'),
      ],
    });
  }
  if (
    ['run_command', 'Bash', 'write_file', 'Write', 'edit_file', 'Edit', 'MultiEdit'].includes(
      toolName
    )
  ) {
    guardGroups.push({
      id: 'cs-experiment',
      paths: [path.join(pluginsRoot, 'cs-experiment', 'scripts', 'enforce-experiment.cjs')],
    });
  }
  if (
    [
      'write_file',
      'Write',
      'edit_file',
      'Edit',
      'MultiEdit',
      'run_command',
      'Bash',
      'call_mcp_tool',
    ].includes(toolName) ||
    /^mcp__/i.test(toolName)
  ) {
    guardGroups.push({
      id: 'cs-writing',
      paths: [path.join(pluginsRoot, 'cs-writing', 'scripts', 'enforce-writing.cjs')],
    });
  }

  let overwrite = null;
  for (const group of guardGroups) {
    const loaded = loadGuard(group.paths);
    if (!loaded) continue;
    try {
      const out = normalizeResult(loaded.mod.evaluatePayload(payload, options));
      if (!out.allowed) return out;
      if (out.overwrite) overwrite = out.overwrite;
    } catch (err) {
      process.stderr.write(
        `[unified-pretool-guard] Warning: ${group.id} threw during evaluation: ${err.message}\n`
      );
    }
  }
  return { isClaude, allowed: true, reason: null, overwrite };
}

function emitDecision(res) {
  if (res.allowed) {
    if (res.isClaude) {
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
      } else {
        process.stdout.write('{}\n');
      }
      process.exit(0);
    }
    const out = { decision: 'allow' };
    if (res.overwrite) out.overwrite = res.overwrite;
    process.stdout.write(JSON.stringify(out));
    process.exit(0);
  }
  if (res.isClaude) {
    process.stderr.write(`${res.reason}\n`);
    process.exit(2);
  }
  process.stdout.write(JSON.stringify({ decision: 'deny', reason: res.reason }));
  process.exit(0);
}

if (require.main === module) {
  const runRaw = (rawText) => {
    let payload = {};
    try {
      const trimmed = String(rawText || '').trim();
      payload = trimmed ? JSON.parse(trimmed) : {};
    } catch {
      payload = {};
    }
    emitDecision(evaluateUnified(payload));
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
  module.exports = { evaluateUnified };
}
