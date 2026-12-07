# Native Fast Guard (Execution Efficiency & `PreToolUse` Gate)

Active on `run_command` (hard-blocks only high-confidence wasteful ops; allows scientific/CUDA/env Python and ambiguous commands):
1. **Built-in file tools first**: Use `read_file`, `edit_file`, and `write_file` instead of standalone `cat` (`type`/`Get-Content`/`gc` on Windows), `sed -i`/`perl -i`, or `cat <<EOF > file`.
2. **Native CLI before Python**: Use `rg`, `jq`, or PowerShell builtins for plain file, JSON, text, or directory operations. Do not spawn `python -c` or inline Python stdin for them, and **never** work around a block by creating a temporary `.py` script.
3. **Legitimate Python allowed**: Real `.py` scripts, `pytest`/`unittest`, scientific/ML/binary libraries (`torch`, `numpy`, `pandas`, `cv2`, etc.), and Python/CUDA environment checks (`sys.executable`, `torch.cuda.is_available()`, `__version__`) run normally.
4. **Minimize turns and redundant work**:
   - Do not re-read unchanged files already in context.
   - Batch independent reads, edits, or checks in parallel instead of splitting across turns.
   - Do not repeat unchanged checks (`git status`, full test suites) or re-run the same failing command without changing inputs; run the smallest risk-appropriate check once edits settle.
   - If a built-in tool genuinely fails (binary/encoding edge case), use one clean fallback instead of looping.
