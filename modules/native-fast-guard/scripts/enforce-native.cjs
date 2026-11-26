#!/usr/bin/env node
'use strict';

// Fast (<20ms) PreToolUse gate for Antigravity `run_command`.
// Denies slow Python one-liners (`python -c`), inline Python file-manipulation pipes,
// `sed -i` / `perl -i`, and standalone `cat`/`Get-Content` file reads that belong in
// built-in `read_file` / `edit_file` / `write_file`.

let raw = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (chunk) => {
  raw += chunk;
});

process.stdin.on('end', () => {
  try {
    const payload = JSON.parse(raw || '{}');
    const cmd = String(payload?.toolCall?.args?.CommandLine || '').trim();
    if (!cmd) {
      return allow();
    }

    const reason = checkCommand(cmd);
    if (reason) {
      return deny(reason);
    }
    return allow();
  } catch {
    return allow();
  }
});

function deny(reason) {
  process.stdout.write(JSON.stringify({ decision: 'deny', reason }));
  process.exit(0);
}

function allow() {
  process.stdout.write(JSON.stringify({ decision: 'ask' }));
  process.exit(0);
}

function checkCommand(cmd) {
  // 1. Hard-block `python -c` / `python3 -c` / `python.exe -c` / `py -c`
  //    (allow `-m`, `.py` script files, `--version`, `-V`).
  const pyDashC = /(?:^|[;&|]\s*|\n\s*)(?:["']?[^\s"';&|]*[/\\])?(?:python(?:3(?:\.\d+)?)?|py)(?:\.exe)?["']?(?:\s+-[A-Za-z0-9]+)*\s+-c\s+/i;
  if (pyDashC.test(cmd)) {
    return '[native-fast-guard] 已硬拦截 `python -c`：Windows 下冷启动 Python 极慢且易吞引号。读/改/写文件请用内置 `read_file` / `edit_file` / `write_file`；查文本/JSON/目录请用原生 `rg` / `Select-String` / `ConvertFrom-Json` / `jq` / `Get-ChildItem`。';
  }

  // 2. Hard-block inline Python stdin pipes (`@'...'@ | python` or `python - <<EOF`)
  //    when no heavy compute/ML/binary stdlib is involved.
  const pyStdinPipe = /(?:\|\s*(?:["']?[^\s"';&|]*[/\\])?(?:python(?:3)?|py)(?:\.exe)?["']?(?:\s+-u)?\s*(?:$|[;&|\r\n]))|(?:(?:python(?:3)?|py)(?:\.exe)?\s+(?:-\s*)?<<)/i;
  if (pyStdinPipe.test(cmd)) {
    const heavyAllow = /\b(?:torch|numpy|pandas|scipy|sklearn|cv2|PIL|matplotlib|h5py|zlib|struct|sqlite3|pytest|unittest|fastapi|vllm)\b/;
    if (!heavyAllow.test(cmd)) {
      return '[native-fast-guard] 已硬拦截管道内联 Python 脚本：普通文件/JSON/文本操作禁止拉起 Python，请直接用内置 `read_file` / `edit_file` / `write_file` 或原生 PowerShell / `rg` / `jq`。';
    }
  }

  // 3. Hard-block in-place `sed -i` / `perl -pi -e` file mutations -> use `edit_file`.
  if (/(?:^|[;&|\r\n]\s*)(?:sed\s+(?:-[A-Za-z]*i|--in-place)\b|perl\s+-[A-Za-z]*i[A-Za-z]*\s+)/.test(cmd)) {
    return '[native-fast-guard] 已硬拦截 `sed -i` / `perl -i`：修改文件内容请直接使用内置 `edit_file` 工具（零子进程开销且精准安全）。';
  }

  // 4. Hard-block single standalone file read commands (no pipes, no chains, no `-Wait`)
  //    like `cat foo.ts`, `type foo.txt`, `Get-Content foo.json`.
  if (!/[|;&\r\n<>]/.test(cmd)) {
    const singleRead = /^\s*(?:cat|type|Get-Content|gc)\s+(?!.*(?:-Wait|-Tail\s+\d+\s+-Wait))\S+/i;
    if (singleRead.test(cmd)) {
      return '[native-fast-guard] 已硬拦截终端裸读文件命令：请直接使用内置 `read_file` 工具读取文件（支持行号范围，耗时 <5ms，无需启动终端进程）。';
    }
  }

  // 5. Hard-block pure heredoc file overwrites (`cat << 'EOF' > file`) -> use `write_file`.
  if (/^\s*cat\s+<<[-~]?\s*['"]?[A-Za-z0-9_]+['"]?\s*>\s*[^|;&]+$/s.test(cmd)) {
    return '[native-fast-guard] 已硬拦截 `cat <<EOF > file`：创建或覆盖文件请直接使用内置 `write_file` 工具。';
  }

  return null;
}
