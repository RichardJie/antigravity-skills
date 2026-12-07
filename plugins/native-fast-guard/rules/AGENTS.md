# Native Fast Guard (Execution Efficiency Rules — Rules Only Default)

Minimize total turns, tool calls, and subprocess overhead (optional hard-gate hook in `hooks.json`, off by default for 0 ms overhead):
1. **Built-in file tools first**: Use `read_file`, `edit_file`, and `write_file` instead of `cat`/`type`/`Get-Content`, `sed -i`/`perl -i`, or `cat <<EOF > file`.
2. **OS-native CLI before Python**: For plain text search, JSON inspection, or directory listing, use native shell builtins first (PowerShell `Select-String`, `ConvertFrom-Json`, `Get-ChildItem` on Windows; `rg`/`grep`/`jq` on macOS/Linux). Do not spawn `python -c` or inline Python stdin for simple file/JSON ops, and never bypass by writing throwaway `.py` scripts.
3. **Legitimate Python allowed**: Real `.py` scripts, `pytest`/`unittest`, scientific/ML/binary libraries (`torch`, `numpy`, `pandas`, `cv2`, etc.), bulk multi-file transforms, encoding/binary fallbacks, and Python/CUDA environment checks (`sys.executable`, `torch.cuda.is_available()`, `__version__`) run normally.
4. **Minimize turns and redundant work**:
   - Do not re-read unchanged files already in context.
   - Batch independent reads, edits, or checks in parallel instead of splitting across turns.
   - Do not repeat unchanged checks (`git status`, full test suites) or re-run the same failing command without changing inputs; run the smallest risk-appropriate check once edits settle.
   - If a built-in tool genuinely fails (binary/encoding edge case), use one clean fallback instead of looping.
