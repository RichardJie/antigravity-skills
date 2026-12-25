# Native Fast Guard (Execution Efficiency Rules + PreToolUse Gate)

Minimize total turns, tool calls, and subprocess overhead (paired with `fast-exec-gate.cjs` in `hooks.json`):

1. **Built-in file tools first**: Use `read_file`, `edit_file`, and `write_file` instead of `cat`/`type`/`Get-Content`, `sed -i`/`perl -i`, or `cat <<EOF > file`. For large files, read 300-800 line windows or locate exact line numbers first with `rg` / `Select-String` instead of issuing 3+ tiny micro-slices on the same file.
2. **OS-native CLI before Python**: For plain text search, JSON inspection, or directory listing, use native shell builtins first (PowerShell `Select-String`, `ConvertFrom-Json`, `Get-ChildItem` on Windows; `rg`/`grep`/`jq` on macOS/Linux). Do not spawn `python -c` or inline Python stdin for simple file/JSON ops, and never bypass by writing throwaway `.py` scripts.
3. **Legitimate Python allowed**: Real `.py` scripts, `pytest`/`unittest`, scientific/ML/binary libraries (`torch`, `numpy`, `pandas`, `cv2`, etc.), bulk multi-file transforms, encoding/binary fallbacks, and Python/CUDA environment checks (`sys.executable`, `torch.cuda.is_available()`, `__version__`) run normally.
4. **Zero duplicate work**: `dedup-guard` blocks re-reading unchanged files (including repeated sub-ranges and 3+ small micro-slices <=200 lines on files >4 KB) and re-running identical read-only commands when no file edits or mutating commands occurred since. Batch independent reads, edits, or checks in parallel instead of splitting across turns.
5. **Minimal turn workflow**:
   - Confirmed follow-ups (`"好的"`, `"加上"`, `"改吧"`) with known targets: **0 read-only turns in Plan Mode** -> call `exit_plan_mode` immediately.
   - Routine debugging or config changes: **at most 2 parallel read-only rounds** before answering or calling `exit_plan_mode` (batch all candidate files, processes, pipes, and logs into Round 1; run **1** post-edit check and stop).
   - When `rtk` is installed on PATH, `fast-exec-gate.cjs` transparently rewrites supported CLI commands (`git`, `npm`, `pytest`, `cargo`, `docker`, `rg`, etc.) to `rtk ...` to compress noisy output (skipping PowerShell-specific syntax and PS 5.1-incompatible `&&`/`||`).
