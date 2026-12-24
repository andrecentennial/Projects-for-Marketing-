"""Reads Python files without running them, and lists what the docs might mention."""
from __future__ import annotations

import ast
import re
from dataclasses import dataclass, field
from pathlib import Path

SKIP = {".git", ".venv", "venv", "node_modules", "__pycache__", "dist", "build", ".tox"}


@dataclass
class Function:
    name: str                       # "send" or "Client.send"
    file: str
    line: int
    args: list[str]                 # in order, without self
    required: list[str]
    defaults: dict[str, str]
    keyword_only: list[str]
    star_args: bool
    star_kwargs: bool
    summary: str
    shape: str                      # what the body does, ignoring names, to recognise a rename

    @property
    def signature(self) -> str:
        parts, starred = [], False
        for a in self.args:
            if a in self.keyword_only and not starred:
                parts.append("*")
                starred = True
            parts.append(f"{a}={self.defaults[a]}" if a in self.defaults else a)
        return f"{self.name}({', '.join(parts + (['*args'] if self.star_args else []) + (['**kwargs'] if self.star_kwargs else []))})"


@dataclass
class Code:
    functions: dict[str, Function] = field(default_factory=dict)
    classes: set[str] = field(default_factory=set)
    flags: dict[str, str | None] = field(default_factory=dict)         # --port: default, if it has one
    env: set[str] = field(default_factory=set)
    constants: dict[str, str] = field(default_factory=dict)

    def find(self, name: str) -> Function | None:
        """Client.send, client.send or send, as long as only one function fits."""
        if name in self.functions:
            return self.functions[name]
        short = name.split(".")[-1]
        fits = [f for n, f in self.functions.items() if n.split(".")[-1] == short]
        return fits[0] if len(fits) == 1 else None


def python_files(root: Path):
    for path in sorted(root.rglob("*.py")):
        if not SKIP & set(path.relative_to(root).parts):
            yield path


def read_code(root: Path) -> Code:
    code = Code()
    for path in python_files(root):
        try:
            tree = ast.parse(path.read_text(encoding="utf-8"))
        except (SyntaxError, UnicodeDecodeError):
            continue
        file = path.relative_to(root).as_posix()
        for node in tree.body:
            if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)):
                code.functions[node.name] = _function(node, node.name, file)
            elif isinstance(node, ast.ClassDef):
                _read_class(node, code, file)
            elif isinstance(node, ast.Assign) and isinstance(node.value, ast.Constant):
                for target in node.targets:
                    if isinstance(target, ast.Name) and target.id.isupper():
                        code.constants[target.id] = ast.unparse(node.value)
        for node in ast.walk(tree):
            _read_settings(node, code)
    return code


def _read_class(node: ast.ClassDef, code: Code, file: str) -> None:
    code.classes.add(node.name)
    fields = [n for n in node.body if isinstance(n, ast.AnnAssign) and isinstance(n.target, ast.Name)]
    if any("dataclass" in ast.unparse(d) for d in node.decorator_list):  # its fields are its arguments
        names = [f.target.id for f in fields]
        defaults = {f.target.id: ast.unparse(f.value) for f in fields if f.value is not None}
        code.functions[node.name] = Function(node.name, file, node.lineno, names, [n for n in names if n not in defaults], defaults, [], False, False, _summary(node), "")
    for item in node.body:
        if isinstance(item, (ast.FunctionDef, ast.AsyncFunctionDef)):
            made = _function(item, f"{node.name}.{item.name}", file, method=not any(ast.unparse(d) == "staticmethod" for d in item.decorator_list))
            if item.name == "__init__":
                made.name, made.summary = node.name, _summary(node)
                code.functions[node.name] = made
            elif not item.name.startswith("__"):
                code.functions[made.name] = made


def _summary(node) -> str:
    return (ast.get_docstring(node) or "").strip().split("\n")[0]


def _function(node, name: str, file: str, method: bool = False) -> Function:
    a = node.args
    positional = [x.arg for x in a.posonlyargs + a.args][1 if method else 0:]
    defaults = dict(zip(positional[len(positional) - len(a.defaults):], map(ast.unparse, a.defaults))) if a.defaults else {}
    keyword = [x.arg for x in a.kwonlyargs]
    defaults.update({k.arg: ast.unparse(d) for k, d in zip(a.kwonlyargs, a.kw_defaults) if d is not None})
    args = positional + keyword
    return Function(name, file, node.lineno, args, [x for x in args if x not in defaults], defaults, keyword, a.vararg is not None, a.kwarg is not None, _summary(node), _shape(node))


def _shape(node) -> str:
    """The body with its docstring removed and its own name hidden."""
    body = node.body[1:] if ast.get_docstring(node) else node.body
    return re.sub(rf"\b{re.escape(node.name)}\b", "_", "\n".join(ast.dump(n) for n in body))


def _read_settings(node, code: Code) -> None:
    text = lambda n: n.value if isinstance(n, ast.Constant) and isinstance(n.value, str) else None
    if isinstance(node, ast.Call):
        name = ast.unparse(node.func)
        if name.endswith("add_argument"):
            default = next((ast.unparse(k.value) for k in node.keywords if k.arg == "default"), None)
            for arg in node.args:
                if (text(arg) or "").startswith("--"):
                    code.flags[text(arg)] = default
        elif name in ("os.environ.get", "os.getenv", "environ.get", "getenv") and node.args and text(node.args[0]):
            code.env.add(text(node.args[0]))
    elif isinstance(node, ast.Subscript) and ast.unparse(node.value) in ("os.environ", "environ") and text(node.slice):
        code.env.add(text(node.slice))
