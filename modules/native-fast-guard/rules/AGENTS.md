# Native Fast Guard (Active PreToolUse Gate)

A deterministic `PreToolUse` hook (`native-fast-guard`) is active on `run_command`:
1. **Built-in tools first (`0ms` subprocess cost)**: Always use `read_file`, `edit_file`, and `write_file` to read, modify, or create files. Standalone `cat`, `head`, `tail`, `Get-Content` (without pipes), `sed -i`, and shell heredoc file writes are hard-blocked.
2. **Native CLI before Python (`rg`, `jq`, PowerShell builtins)**: Never spawn `python -c` or inline Python stdin scripts for text search, regex replacement, JSON inspection, or directory listing (`python -c` is hard-blocked).
3. **When Python IS allowed**: Running real `.py` project/algorithm scripts, `pytest`/`unittest`, ML/scientific libraries (`torch`, `numpy`, `pandas`), or binary asset generation.
