# Native Fast Guard (`PreToolUse` Gate)

Active on `run_command`:
1. Use built-in `read_file`, `edit_file`, and `write_file` for file reads and edits. Standalone `cat` (plus `type`/`Get-Content`/`gc` on Windows), `sed -i`/`perl -i`, and `cat <<EOF > file` overwrites are blocked.
2. Use native CLI (`rg`, `jq`, PowerShell builtins) for text search, JSON inspection, and directory listings. `python -c` and non-scientific inline Python stdin pipes are blocked.
3. Real `.py` scripts, `pytest`/`unittest`, and scientific libraries (`torch`, `numpy`, `pandas`, etc.) are allowed.
