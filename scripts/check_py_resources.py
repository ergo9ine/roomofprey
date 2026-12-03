#!/usr/bin/env python3
"""Zero-dependency stdlib AST checker for Python resource-lifecycle safety.

Enforces context-manager (`with` / `ExitStack.enter_context`) usage on:
  - open(...)
  - <expr>.open(...)          (Path.open, ZipFile.open, tarfile.open, etc.)
  - ZipFile(...)              (zipfile.ZipFile)
  - Image.open(...)           (PIL.Image.open)
  - Popen(...)                (subprocess.Popen)
  - Uc(...)                   (unicorn.Uc — use UcSession / ArmElfGuest with `with`)

Explicitly skips files sealed with `-text` in `.gitattributes`, virtualenv/cache
directories, and the canonical `UcSession.__init__` wrapper in
`tools/rop-audit/uc_session.py`.
"""
from __future__ import annotations

import ast
import fnmatch
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_SCAN_DIRS = ('scripts', 'tools', 'tests')
SKIP_DIR_NAMES = {
    '.git',
    '.venv',
    '.venv-audit',
    '.cache',
    'node_modules',
    '__pycache__',
    'dist',
    'scratch',
}
UC_SESSION_REL = 'tools/rop-audit/uc_session.py'


def load_sealed_patterns(root: Path) -> list[str]:
    """Parse `.gitattributes` and return patterns carrying the `-text` seal."""
    attr_file = root / '.gitattributes'
    if not attr_file.is_file():
        return []
    patterns: list[str] = []
    with attr_file.open('r', encoding='utf-8') as fh:
        for raw_line in fh:
            line = raw_line.strip()
            if not line or line.startswith('#'):
                continue
            parts = line.split()
            if len(parts) < 2:
                continue
            pattern, attrs = parts[0], parts[1:]
            if '-text' in attrs:
                patterns.append(pattern.lstrip('/'))
    return patterns


def is_sealed_rel(rel_posix: str, patterns: list[str]) -> bool:
    for pattern in patterns:
        if fnmatch.fnmatch(rel_posix, pattern):
            return True
    return False


def iter_python_files(root: Path, targets: list[str], sealed_patterns: list[str]) -> list[Path]:
    found: list[Path] = []
    roots = [Path(t) if Path(t).is_absolute() else (root / t) for t in targets]
    for target in roots:
        if not target.exists():
            continue
        if target.is_file():
            if target.suffix == '.py':
                try:
                    rel = target.resolve().relative_to(root.resolve()).as_posix()
                except ValueError:
                    rel = target.resolve().as_posix()
                if not is_sealed_rel(rel, sealed_patterns):
                    found.append(target.resolve())
            continue
        for path in sorted(target.rglob('*.py')):
            if any(part in SKIP_DIR_NAMES for part in path.parts):
                continue
            try:
                rel = path.resolve().relative_to(root.resolve()).as_posix()
            except ValueError:
                rel = path.as_posix()
            if is_sealed_rel(rel, sealed_patterns):
                continue
            found.append(path.resolve())
    return found


FILE_OPEN_MODULES = {'io', 'codecs', 'gzip', 'bz2', 'lzma', 'tarfile', 'tokenize', 'shelve', 'dbm', 'wave', 'aifc', 'sunau'}
FILE_OPEN_MODE_CHARS = set('rwaxbt+U')
FILE_OPEN_KWARGS = {'mode', 'buffering', 'encoding', 'errors', 'newline'}


def _looks_like_path_open(node: ast.Call, owner: ast.AST) -> bool:
    """Distinguish Path.open(...) / ZipFile.open(...) from unrelated domain methods like guest.open(op, args)."""
    if isinstance(owner, ast.Name) and owner.id == 'self':
        return False
    # Check explicit Path / PurePath construction or `/` path composition.
    if isinstance(owner, ast.BinOp) and isinstance(owner.op, ast.Div):
        return True
    if isinstance(owner, ast.Call):
        fn = owner.func
        fn_name = fn.id if isinstance(fn, ast.Name) else (fn.attr if isinstance(fn, ast.Attribute) else None)
        if fn_name in {'Path', 'PurePath', 'PosixPath', 'WindowsPath', 'ZipFile'}:
            return True
    # Check file-open keyword arguments (`encoding=...`, `mode=...`, etc.).
    if any(kw.arg in FILE_OPEN_KWARGS for kw in node.keywords):
        return True
    # Path.open() with 0 args opens for reading; with 1+ args, arg 0 is a mode string literal.
    if not node.args:
        return True
    first = node.args[0]
    if isinstance(first, ast.Constant) and isinstance(first.value, str) and first.value and set(first.value) <= FILE_OPEN_MODE_CHARS:
        return True
    return False


def classify_resource_call(node: ast.Call) -> tuple[str, str] | None:
    func = node.func
    if isinstance(func, ast.Name):
        if func.id == 'open':
            return ('open', 'open() must be managed by a `with` statement')
        if func.id == 'ZipFile':
            return ('ZipFile', 'ZipFile() must be managed by a `with` statement')
        if func.id == 'Popen':
            return ('Popen', 'Popen() must be managed by a `with` statement')
        if func.id == 'Uc':
            return ('Uc', 'Uc() must be wrapped in `with UcSession(...)` (tools/rop-audit/uc_session.py)')
        return None
    if isinstance(func, ast.Attribute):
        attr = func.attr
        owner = func.value
        owner_name = owner.id if isinstance(owner, ast.Name) else None
        if attr == 'open':
            if owner_name == 'Image':
                return ('Image.open', 'Image.open() must be managed by a `with` statement')
            if owner_name == 'webbrowser':
                return None
            if owner_name in FILE_OPEN_MODULES:
                return (f'{owner_name}.open', f'{owner_name}.open() must be managed by a `with` statement')
            if _looks_like_path_open(node, owner):
                return ('Path.open', '.open() must be managed by a `with` statement')
            return None
        if attr == 'ZipFile':
            return ('ZipFile', 'zipfile.ZipFile() must be managed by a `with` statement')
        if attr == 'Popen':
            return ('Popen', 'subprocess.Popen() must be managed by a `with` statement')
        if attr == 'Uc':
            return ('Uc', 'unicorn.Uc() must be wrapped in `with UcSession(...)` (tools/rop-audit/uc_session.py)')
    return None


def _is_enter_context_call(parent: ast.AST | None, call_node: ast.Call) -> bool:
    if not isinstance(parent, ast.Call):
        return False
    if not isinstance(parent.func, ast.Attribute) or parent.func.attr != 'enter_context':
        return False
    return bool(parent.args and parent.args[0] is call_node)


def _is_managed_by_with(call_node: ast.Call, parents: dict[ast.AST, ast.AST]) -> bool:
    parent = parents.get(call_node)
    if isinstance(parent, ast.withitem) and parent.context_expr is call_node:
        return True
    if _is_enter_context_call(parent, call_node):
        return True
    # Allow `with (a if cond else b) as f:` or `with func(open(...))`? Only direct ternary branches of a withitem.
    if isinstance(parent, ast.IfExp) and call_node in (parent.body, parent.orelse):
        grandparent = parents.get(parent)
        if isinstance(grandparent, ast.withitem) and grandparent.context_expr is parent:
            return True
    return False


def _class_has_context_manager(cls: ast.ClassDef) -> bool:
    methods = {n.name for n in cls.body if isinstance(n, ast.FunctionDef)}
    return '__enter__' in methods and '__exit__' in methods


def _is_in_uc_session_init(call_node: ast.Call, parents: dict[ast.AST, ast.AST], _rel_posix: str) -> bool:
    cur = parents.get(call_node)
    in_init = False
    while cur is not None:
        if isinstance(cur, ast.FunctionDef) and cur.name == '__init__':
            in_init = True
        if in_init and isinstance(cur, ast.ClassDef) and cur.name == 'UcSession' and _class_has_context_manager(cur):
            return True
        cur = parents.get(cur)
    return False


def _is_factory_return_for_context_manager(call_node: ast.Call, parents: dict[ast.AST, ast.AST]) -> bool:
    """Allow a helper function explicitly decorated with @contextlib.contextmanager
    to yield, OR an explicit `return open(...)` only inside __enter__."""
    parent = parents.get(call_node)
    if isinstance(parent, ast.Return):
        cur = parents.get(parent)
        while cur is not None and not isinstance(cur, (ast.FunctionDef, ast.AsyncFunctionDef)):
            cur = parents.get(cur)
        if isinstance(cur, ast.FunctionDef) and cur.name == '__enter__':
            return True
    return False


def check_file(path: Path, root: Path) -> list[tuple[str, int, int, str, str]]:
    try:
        rel_posix = path.resolve().relative_to(root.resolve()).as_posix()
    except ValueError:
        rel_posix = path.as_posix()
    with path.open('r', encoding='utf-8-sig') as fh:
        source = fh.read()
    try:
        tree = ast.parse(source, filename=rel_posix)
    except SyntaxError as exc:
        return [(rel_posix, exc.lineno or 1, exc.offset or 0, 'SyntaxError', str(exc))]

    parents: dict[ast.AST, ast.AST] = {}
    for parent in ast.walk(tree):
        for child in ast.iter_child_nodes(parent):
            parents[child] = parent

    findings: list[tuple[str, int, int, str, str]] = []
    for node in ast.walk(tree):
        if not isinstance(node, ast.Call):
            continue
        classified = classify_resource_call(node)
        if classified is None:
            continue
        rule, message = classified
        if rule == 'Uc' and _is_in_uc_session_init(node, parents, rel_posix):
            continue
        if _is_managed_by_with(node, parents):
            continue
        if _is_factory_return_for_context_manager(node, parents):
            continue
        findings.append((rel_posix, node.lineno, node.col_offset + 1, rule, message))

    findings.sort(key=lambda item: (item[1], item[2], item[3]))
    return findings


def main(argv: list[str] | None = None) -> int:
    args = sys.argv[1:] if argv is None else argv
    targets = args if args else list(DEFAULT_SCAN_DIRS)
    sealed_patterns = load_sealed_patterns(ROOT)
    files = iter_python_files(ROOT, targets, sealed_patterns)
    all_findings: list[tuple[str, int, int, str, str]] = []
    for path in files:
        all_findings.extend(check_file(path, ROOT))

    if all_findings:
        for rel, line, col, rule, message in all_findings:
            print(f'{rel}:{line}:{col}: [{rule}] {message}')
        print(
            f'check_py_resources: FAIL ({len(all_findings)} unmanaged resource call(s) across {len(files)} unsealed files)',
            file=sys.stderr,
        )
        return 1

    print(f'check_py_resources: PASS ({len(files)} unsealed Python files checked, 0 violations)')
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
