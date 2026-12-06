#!/usr/bin/env node
'use strict';

// Optional single-process PreToolUse dispatcher for users who enable
// native-fast-guard + cs-experiment + cs-writing together.
// Cuts 3 sequential Node.js cold starts per `run_command` down to 1.
//
// Usage: disable individual hooks in sibling plugins and point one hooks.json
// entry (`matcher: "run_command|write_file|edit_file|call_mcp_tool"`) at this file.

const fs = require('fs');
const os = require('os');
const path = require('path');

function resolvePluginsRoot() {
  if (process.env.AGY_PLUGINS_DIR) return process.env.AGY_PLUGINS_DIR;
  return path.join(os.homedir(), '.gemini', 'config', 'plugins');
}

function tryLoad(filePath) {
  try {
    if (fs.existsSync(filePath)) return require(filePath);
  } catch {
    // Skip unavailable sibling guard
  }
  return null;
}

function normalizeResult(res) {
  if (!res) return { allowed: true, reason: null, isClaude: false };
  const isClaude = Boolean(res.isClaude || res.harness === 'claude');
  const allowed =
    typeof res.allowed === 'boolean' ? res.allowed : res.decision !== 'deny';
  return { isClaude, allowed, reason: res.reason || null };
}

function evaluateUnified(payload, options = {}) {
  const pluginsRoot = options.pluginsRoot || resolvePluginsRoot();
  const isClaude = Boolean(
    payload && typeof payload.tool_name === 'string' && !payload.toolCall
  );
  const toolName = isClaude
    ? String(payload?.tool_name || '')
    : String(payload?.toolCall?.name || '');

  const candidates = [];
  if (toolName === 'run_command' || toolName === 'Bash') {
    candidates.push(
      path.join(__dirname, '..', 'plugins', 'native-fast-guard', 'scripts', 'enforce-native.cjs'),
      path.join(pluginsRoot, 'native-fast-guard', 'scripts', 'enforce-native.cjs')
    );
  }
  if (['run_command', 'Bash', 'write_file', 'Write', 'edit_file', 'Edit', 'MultiEdit'].includes(toolName)) {
    candidates.push(path.join(pluginsRoot, 'cs-experiment', 'scripts', 'enforce-experiment.cjs'));
  }
  if (['write_file', 'Write', 'edit_file', 'Edit', 'MultiEdit', 'run_command', 'Bash', 'call_mcp_tool'].includes(toolName) || /^mcp__/i.test(toolName)) {
    candidates.push(path.join(pluginsRoot, 'cs-writing', 'scripts', 'enforce-writing.cjs'));
  }

  const seen = new Set();
  for (const modPath of candidates) {
    const resolved = path.resolve(modPath);
    if (seen.has(resolved)) continue;
    seen.add(resolved);
    const mod = tryLoad(resolved);
    if (!mod || typeof mod.evaluatePayload !== 'function') continue;
    const out = normalizeResult(mod.evaluatePayload(payload));
    if (!out.allowed) return out;
  }
  return { isClaude, allowed: true, reason: null };
}

if (require.main === module) {
  let raw = '';
  try {
    raw = fs.readFileSync(0, 'utf8');
  } catch {
    raw = '';
  }
  let payload = {};
  try {
    payload = raw.trim() ? JSON.parse(raw) : {};
  } catch {
    payload = {};
  }
  const res = evaluateUnified(payload);
  if (res.allowed) {
    process.stdout.write(res.isClaude ? '{}\n' : '{"decision":"ask"}');
    process.exit(0);
  }
  if (res.isClaude) {
    process.stderr.write(`${res.reason}\n`);
    process.exit(2);
  }
  process.stdout.write(JSON.stringify({ decision: 'deny', reason: res.reason }));
  process.exit(0);
} else {
  module.exports = { evaluateUnified };
}
