#!/usr/bin/env node
'use strict';

// Zero-dependency PreToolUse gate for Antigravity (`run_command`) and Claude Code (`Bash`).
// Core JS evaluation takes <1 ms (total hook latency is dominated by Node.js process startup:
// ~65-110 ms on Windows, ~20-40 ms on Linux/macOS).
//
// Policy: hard-block only high-confidence wasteful shell/Python patterns; allow scientific,
// CUDA/environment checks, real `.py` scripts, and ambiguous commands by default.

const fs = require('fs');

const PYTHON_EXE_RE = /^(?:python(?:3(?:\.\d+)?)?|py)(?:\.exe)?$/i;
const SED_EXE_RE = /^sed(?:\.exe)?$/i;
const PERL_EXE_RE = /^perl(?:\.exe)?$/i;
const UNIX_READ_EXE_RE = /^cat$/i;
const WIN_READ_EXE_RE = /^(?:cat|type|get-content|gc)(?:\.exe)?$/i;

// Scientific, ML/DL, binary/media, structured-format, encoding-fallback, and Python/CUDA env checks.
// Checked BEFORE wasteful-op patterns so real research/env/fallback commands always pass.
const HEAVY_OR_ENV_PY_RE =
  /\b(?:torch|cuda|triton|numpy|np\.|pandas|pd\.|scipy|sklearn|scikit|cv2|PIL|Pillow|matplotlib|seaborn|plotly|h5py|pyarrow|polars|jax|flax|tensorflow|tf\.|keras|onnx|transformers|accelerate|diffusers|datasets|safetensors|timm|einops|bitsandbytes|flash_attn|deepspeed|peft|vllm|sglang|wandb|tensorboard|networkx|sympy|numba|cython|cupy|xgboost|lightgbm|catboost|statsmodels|rdkit|pypdf|pypdf2|pdfplumber|fitz|pymupdf|pptx|docx|openpyxl|xlrd|xlsxwriter|reportlab|soundfile|librosa|torchaudio|torchvision|imageio|skimage|zlib|gzip|bz2|lzma|tarfile|zipfile|struct|sqlite3|pickle|marshal|ctypes|cffi|cryptography|hashlib|hmac|ssl|socket|urllib|requests|httpx|aiohttp|fastapi|uvicorn|flask|django|pytest|unittest|conda|pip|csv|xml|html|ast|tokenize|difflib|codecs|chardet|sys\.(?:executable|version|version_info|path|prefix|base_prefix|platform|modules)|site\.(?:getsitepackages|getusersitepackages)|sysconfig|importlib|pkgutil|pkg_resources|packaging|platform\.(?:python_|machine|platform|processor)|__version__|__file__|__path__|find_spec|distutils|setuptools|wheel)\b/;

// Encoding/binary fallbacks (e.g., when UTF-8 built-in file tools fail on legacy encodings or binary files).
const ENCODING_OR_BINARY_FALLBACK_RE =
  /(?:\b(?:encoding|errors)\s*=|\.(?:decode|encode)\s*\(|['"](?:rb|wb|ab|r\+b|w\+b|br|bw)['"])/;

// Bulk multi-file batch transform: looping over many files via glob/walk/listdir/iterdir/scandir
// AND performing a read/parse/transform/write (where Python beats dozens of individual tool calls).
function isBulkMultiFileTransform(code) {
  const hasLoop = /\bfor\s+[A-Za-z_][A-Za-z0-9_,\s]*\s+in\b/.test(code);
  if (!hasLoop) return false;
  const hasMultiFileIter = /\b(?:r?glob|iglob|walk|scandir|iterdir|listdir)\s*\(/.test(code);
  const hasTransform = /(?:\bopen\s*\(|\.(?:read_text|write_text|read_bytes|write_bytes)\s*\(|\bjson\.(?:load|loads|dump|dumps)\s*\(|\bre\.(?:sub|search|findall)\s*\(|\bshutil\.|\breplace\s*\()/.test(
    code
  );
  return hasMultiFileIter && hasTransform;
}

// High-confidence wasteful inline Python operations that belong in built-in tools or native CLI.
const WASTEFUL_PY_OP_RE =
  /(?:\bopen\s*\(|\bpathlib\b|\bPath\s*\(|\.(?:read_text|write_text|read_bytes|write_bytes|readlines|writelines)\s*\(|\bfileinput\b|\bshutil\.(?:copy|copy2|copyfile|copytree|move|rmtree)\b|\bos\.(?:listdir|scandir|walk|remove|unlink|rename|replace|makedirs|mkdir|stat|path\.(?:exists|isfile|isdir|getsize))\b|\bglob\.(?:glob|iglob)\b|\.r?glob\s*\(|\bfnmatch\b|\bimport\s+(?:json|re)\b|\bfrom\s+(?:json|re)\b|\bjson\.(?:load|loads|dump|dumps)\s*\(|\bre\.(?:sub|search|findall|finditer|match|split)\s*\(|\bsys\.stdin\b)/;

// Quote- and heredoc-aware command segmenter.
// Prevents false positives on quoted strings (e.g. `echo "a; python -c 'open(1)'"`),
// preserves PowerShell here-strings (`@'...'@`, `@"..."@`) and bash heredocs (`<<EOF`).
function splitCommandSegments(cmd) {
  const segments = [];
  let buf = '';
  let prevSep = 'start';
  let quote = null; // "'" | '"' | null
  let psHereQuote = null; // "'" | '"' | null
  let bashHereDelim = null; // string | null
  let i = 0;
  const n = cmd.length;

  const pushSegment = (nextSep) => {
    const trimmed = buf.trim();
    if (trimmed) {
      segments.push({ text: trimmed, prevSep });
    }
    buf = '';
    prevSep = nextSep;
  };

  while (i < n) {
    const ch = cmd[i];
    const next = i + 1 < n ? cmd[i + 1] : '';

    // Inside bash heredoc body: consume whole lines until delimiter line.
    if (bashHereDelim !== null) {
      const nlIdx = cmd.indexOf('\n', i);
      const lineEnd = nlIdx === -1 ? n : nlIdx + 1;
      const line = cmd.slice(i, lineEnd);
      buf += line;
      if (line.replace(/^\t+/, '').replace(/\r?\n$/, '') === bashHereDelim) {
        bashHereDelim = null;
        if (nlIdx !== -1) {
          pushSegment('seq');
        }
      }
      i = lineEnd;
      continue;
    }

    // Inside PowerShell here-string (`@'\n...\n'@` or `@"\n...\n"@`).
    if (psHereQuote !== null) {
      buf += ch;
      if (ch === '\n' && i + 2 < n && cmd[i + 1] === psHereQuote && cmd[i + 2] === '@') {
        buf += cmd[i + 1] + cmd[i + 2];
        psHereQuote = null;
        i += 3;
        continue;
      }
      i++;
      continue;
    }

    // Inside single or double quotes.
    if (quote !== null) {
      if (quote === '"' && ((ch === '\\' && (next === '"' || next === '\\')) || (ch === '`' && next === '"')) && i + 1 < n) {
        buf += ch + next;
        i += 2;
        continue;
      }
      buf += ch;
      if (ch === quote) {
        quote = null;
      }
      i++;
      continue;
    }

    // Outside quotes: check PowerShell here-string opener `@'\r?\n` or `@"\r?\n`.
    if (ch === '@' && (next === "'" || next === '"')) {
      const after = i + 2 < n ? cmd[i + 2] : '';
      const after2 = i + 3 < n ? cmd[i + 3] : '';
      if (after === '\n' || (after === '\r' && after2 === '\n')) {
        const nlLen = after === '\r' ? 2 : 1;
        buf += cmd.slice(i, i + 2 + nlLen);
        psHereQuote = next;
        i += 2 + nlLen;
        continue;
      }
    }

    if (ch === "'" || ch === '"') {
      quote = ch;
      buf += ch;
      i++;
      continue;
    }

    // Escaped character outside quotes (backslash in POSIX, backtick in PowerShell).
    if ((ch === '\\' || ch === '`') && i + 1 < n && next !== '\n' && next !== '\r') {
      buf += ch + next;
      i += 2;
      continue;
    }

    // Command separators outside quotes.
    if (ch === '&' && next === '&') {
      pushSegment('seq');
      i += 2;
      continue;
    }
    if (ch === '|' && next === '|') {
      pushSegment('seq');
      i += 2;
      continue;
    }
    if (ch === ';') {
      pushSegment('seq');
      i++;
      continue;
    }
    if (ch === '|') {
      pushSegment('pipe');
      i++;
      continue;
    }
    if (ch === '\n') {
      // Check if current line opened an unquoted bash heredoc (`<<EOF`, `<<-'EOF'`, `<<"EOF"`).
      const delim = findUnquotedHeredocDelim(buf);
      if (delim) {
        bashHereDelim = delim;
        buf += ch;
        i++;
        continue;
      }
      pushSegment('seq');
      i++;
      continue;
    }

    buf += ch;
    i++;
  }

  pushSegment('end');
  return segments;
}

function findUnquotedHeredocDelim(line) {
  let quote = null;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quote !== null) {
      const next = i + 1 < line.length ? line[i + 1] : '';
      if (quote === '"' && ((ch === '\\' && (next === '"' || next === '\\')) || (ch === '`' && next === '"'))) {
        i++;
        continue;
      }
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === "'" || ch === '"') {
      quote = ch;
      continue;
    }
    if (ch === '<' && line[i + 1] === '<' && line[i + 2] !== '<') {
      const m = /^<<[-~]?\s*(?:'([^']+)'|"([^"]+)"|([A-Za-z_][A-Za-z0-9_]*))/.exec(line.slice(i));
      if (m) return m[1] || m[2] || m[3];
    }
  }
  return null;
}

// Replace single/double-quoted substrings with spaces so structural checks
// (like unquoted `>`, `<<`, flags) don't get fooled by quoted text.
function stripQuotedStrings(str) {
  let out = '';
  let quote = null;
  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    if (quote !== null) {
      const next = i + 1 < str.length ? str[i + 1] : '';
      if (quote === '"' && ((ch === '\\' && (next === '"' || next === '\\')) || (ch === '`' && next === '"'))) {
        out += '  ';
        i++;
        continue;
      }
      if (ch === quote) {
        quote = null;
      }
      out += ' ';
      continue;
    }
    if (ch === "'" || ch === '"') {
      quote = ch;
      out += ' ';
      continue;
    }
    out += ch;
  }
  return out;
}

// Extract the executable basename and remaining argument string from one segment.
// Supports quoted Windows paths with spaces, PowerShell `& ` call operator, and leading `VAR=val`.
function parseSegmentHead(seg) {
  let s = seg.trimStart();

  // Strip PowerShell call operator `& `
  if (/^&\s+/.test(s)) {
    s = s.replace(/^&\s+/, '');
  }

  // Strip POSIX leading env prefix / VAR=val assignments
  while (true) {
    const envAssign = /^[A-Za-z_][A-Za-z0-9_]*=(?:"(?:\\.|[^"])*"|'[^']*'|\S*)\s+/.exec(s);
    if (envAssign) {
      s = s.slice(envAssign[0].length);
      continue;
    }
    if (/^env\s+/.test(s)) {
      s = s.replace(/^env\s+/, '');
      continue;
    }
    break;
  }

  if (!s) return { exeName: '', rest: '' };

  let rawExe = '';
  let idx = 0;
  if (s[0] === '"' || s[0] === "'") {
    const q = s[0];
    idx = 1;
    while (idx < s.length && s[idx] !== q) {
      if (q === '"' && s[idx] === '\\' && idx + 1 < s.length && s[idx + 1] === '"') {
        rawExe += '"';
        idx += 2;
        continue;
      }
      rawExe += s[idx];
      idx++;
    }
    if (idx < s.length && s[idx] === q) idx++;
  } else {
    while (idx < s.length && !/\s/.test(s[idx])) {
      rawExe += s[idx];
      idx++;
    }
  }

  const rest = s.slice(idx).trim();
  const exeName = rawExe.split(/[/\\]/).pop().toLowerCase();
  return { exeName, rest };
}

// Parse Python invocation arguments to determine whether this is:
// - `{ kind: 'dash_c', code }` for `python ... -c <code>`
// - `{ kind: 'stdin', code }` for `... | python` or `python <<EOF`
// - `null` for `.py` scripts, `-m` modules, `--version`, etc.
function classifyPythonInvocation(rest, prevSep, prevSegmentText) {
  const firstLine = rest.split(/\r?\n/, 1)[0];
  const hasHeredoc = Boolean(findUnquotedHeredocDelim(firstLine));

  // Walk leading interpreter options on the first line.
  let idx = 0;
  const line = firstLine;
  while (idx < line.length) {
    while (idx < line.length && /\s/.test(line[idx])) idx++;
    if (idx >= line.length) break;

    // Stop before redirections / heredocs
    if (line[idx] === '<' || line[idx] === '>') break;

    let tok = '';
    if (line[idx] === '"' || line[idx] === "'") {
      // Quoted argument before `-c` means a script path -> allow
      return null;
    }
    const start = idx;
    while (
      idx < line.length &&
      !/\s/.test(line[idx]) &&
      line[idx] !== '<' &&
      line[idx] !== '>' &&
      line[idx] !== '"' &&
      line[idx] !== "'"
    ) {
      tok += line[idx];
      idx++;
    }

    if (tok === '-') {
      if (hasHeredoc || prevSep === 'pipe') {
        const code = hasHeredoc ? rest : prevSegmentText || '';
        return { kind: 'stdin', code };
      }
      return null;
    }

    if (!tok.startsWith('-')) {
      // Positional script path (e.g. `train.py`) -> always allow
      return null;
    }

    if (tok === '-m' || tok === '--version' || tok === '-V' || tok === '-h' || tok === '--help') {
      return null;
    }

    // `-c` or bundled short flags ending in `c` (e.g., `-uc`, `-Bc`)
    if (tok === '-c' || /^-[BEIOsSuvqix32]+c$/.test(tok)) {
      const code = rest.slice(idx).trim();
      return { kind: 'dash_c', code };
    }

    // Options that consume the next argument (`-W ignore`, `-X utf8`)
    if (tok === '-W' || tok === '-X') {
      while (idx < line.length && /\s/.test(line[idx])) idx++;
      while (idx < line.length && !/\s/.test(line[idx])) idx++;
      continue;
    }

    // Other standalone flags (`-u`, `-B`, `-O`, `-3`, `-3.11`, etc.): keep scanning
    void start;
  }

  if (hasHeredoc) {
    return { kind: 'stdin', code: rest };
  }
  if (prevSep === 'pipe') {
    return { kind: 'stdin', code: prevSegmentText || '' };
  }
  return null;
}

function hasInPlaceFlag(exeName, rest) {
  const unquoted = stripQuotedStrings(rest);
  if (SED_EXE_RE.test(exeName)) {
    return /(?:^|\s)(?:-[A-Za-z]*i\S*|--in-place(?:=\S*)?)(?=\s|$)/.test(unquoted);
  }
  if (PERL_EXE_RE.test(exeName)) {
    return /(?:^|\s)-[A-Za-z]*i[A-Za-z]*(?=\s|$)/.test(unquoted);
  }
  return false;
}

function isPureHeredocOverwrite(exeName, rest) {
  if (exeName !== 'cat') return false;
  const firstRaw = rest.split(/\r?\n/, 1)[0];
  const firstUnquoted = stripQuotedStrings(firstRaw);
  return Boolean(findUnquotedHeredocDelim(firstRaw)) && /(?:^|\s)>(?!>)/.test(firstUnquoted);
}

function checkCommand(cmd, platform = process.platform) {
  if (!cmd || !cmd.trim()) return null;

  const segments = splitCommandSegments(cmd);
  if (segments.length === 0) return null;

  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i];
    const { exeName, rest } = parseSegmentHead(seg.text);
    if (!exeName) continue;

    // 1. Inline Python (`python -c`, piped stdin, or heredoc):
    //    Allow scientific/ML/binary/env-diagnostic uses and ambiguous commands;
    //    hard-block only high-confidence plain file/JSON/text/directory work.
    if (PYTHON_EXE_RE.test(exeName)) {
      const prevText = seg.prevSep === 'pipe' && i > 0 ? segments[i - 1].text : '';
      const pyInv = classifyPythonInvocation(rest, seg.prevSep, prevText);
      if (pyInv) {
        const inspectText = pyInv.kind === 'stdin' && prevText ? `${prevText}\n${pyInv.code}` : pyInv.code;
        if (
          !HEAVY_OR_ENV_PY_RE.test(inspectText) &&
          !ENCODING_OR_BINARY_FALLBACK_RE.test(inspectText) &&
          !isBulkMultiFileTransform(inspectText)
        ) {
          const isExplicitWasteful = WASTEFUL_PY_OP_RE.test(inspectText);
          // Also catch trivial JSON/text echo piped straight into bare python (`echo "{}" | python3`)
          const isTrivialEchoPipe =
            pyInv.kind === 'stdin' &&
            seg.prevSep === 'pipe' &&
            /^\s*(?:echo|printf|Write-Output)\b/i.test(prevText);
          if (isExplicitWasteful || isTrivialEchoPipe) {
            return '[native-fast-guard] Blocked inline Python for plain file/JSON/text/directory work: use built-in `read_file`/`edit_file`/`write_file` or native `rg`/`jq`/PowerShell directly. Do NOT bypass by writing a temporary `.py` script.';
          }
        }
      }
    }

    // 2. In-place `sed -i` / `perl -i` mutations -> use `edit_file`.
    if (hasInPlaceFlag(exeName, rest)) {
      return '[native-fast-guard] Blocked `sed -i` / `perl -i`: edit files with built-in `edit_file`.';
    }

    // 3. Pure heredoc file overwrites (`cat <<EOF > file` / `cat > file <<EOF`) -> use `write_file`.
    if (segments.length === 1 && isPureHeredocOverwrite(exeName, rest)) {
      return '[native-fast-guard] Blocked `cat <<EOF > file`: create or overwrite files with built-in `write_file`.';
    }
  }

  // 4. Standalone single-command file reads (no pipes/chains/redirections).
  //    On Unix/macOS, only block `cat` so POSIX `type <cmd>` and aliases like `gc` pass.
  //    On Windows, allow `-Wait` and `-Tail` since `read_file` cannot tail from EOF.
  if (segments.length === 1) {
    const segText = segments[0].text;
    const unquoted = stripQuotedStrings(segText);
    if (!/[<>]/.test(unquoted)) {
      const { exeName, rest } = parseSegmentHead(segText);
      const readExeRe = platform === 'win32' ? WIN_READ_EXE_RE : UNIX_READ_EXE_RE;
      if (readExeRe.test(exeName) && rest) {
        const unquotedRest = stripQuotedStrings(rest);
        const isHelpOrVersion = /^(?:-h|--help|-v|--version|\/\?)\b/i.test(unquotedRest);
        const isUnixFlagOnly = platform !== 'win32' && /^-/.test(unquotedRest);
        const isWinTailOrWait =
          platform === 'win32' && /(?:^|\s)-(?:Wait|Tail)\b/i.test(unquotedRest);
        if (!isHelpOrVersion && !isUnixFlagOnly && !isWinTailOrWait) {
          return '[native-fast-guard] Blocked standalone shell file read: use built-in `read_file` (zero subprocess overhead, line-range support).';
        }
      }
    }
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
    process.stdout.write(isClaude ? '{}\n' : '{"decision":"allow"}');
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
  module.exports = { evaluatePayload, checkCommand, splitCommandSegments };
}
