"""Windows-compatible Python AST mutation test runner for ScienceNet Backend.

Mutates Python source files under Backend/app/ using the standard library `ast`
module, executes the Backend pytest suite with bytecode caching disabled,
safely restores every modified file via try/finally + signal handlers, and
reports exact killed/survived counts and surviving mutant details.
"""

from __future__ import annotations

import argparse
import ast
import copy
import json
import os
import shutil
import signal
import subprocess
import sys
import time
from dataclasses import asdict, dataclass, field
from pathlib import Path
from typing import Callable, Optional

COSMETIC_KEYWORD_NAMES = frozenset(
    {
        "description",
        "summary",
        "title",
        "docs_url",
        "redoc_url",
        "openapi_url",
        "version",
        "examples",
    }
)

IGNORED_FILE_NAMES = frozenset({"__init__.py"})


@dataclass(frozen=True)
class MutantSpec:
    """Describes a single AST mutation site and how to apply it."""

    mutant_id: int
    file_path: Path
    line_number: int
    col_offset: int
    operator_name: str
    description: str
    mutated_source: str


@dataclass(frozen=True)
class MutantResult:
    """Execution outcome for a single mutant."""

    mutant_id: int
    file_path: str
    line_number: int
    operator_name: str
    description: str
    status: str  # "killed", "timeout", "survived"
    duration_seconds: float


@dataclass
class MutationReport:
    """Aggregated mutation testing results."""

    total_mutants: int = 0
    killed: int = 0
    timed_out: int = 0
    survived: int = 0
    duration_seconds: float = 0.0
    results: list[MutantResult] = field(default_factory=list)

    @property
    def mutation_score(self) -> float:
        if self.total_mutants == 0:
            return 100.0
        return ((self.killed + self.timed_out) / self.total_mutants) * 100.0

    @property
    def survivors(self) -> list[MutantResult]:
        return [item for item in self.results if item.status == "survived"]


class RunnerConfig:
    """Singleton configuration for the Backend mutation test runner."""

    _instance: Optional[RunnerConfig] = None

    def __init__(
        self,
        backend_dir: Path,
        target_dir: Path,
        pytest_bin: Path,
        timeout_seconds: int,
        selected_files: list[str],
        dry_run: bool,
        allow_survivors: bool,
        json_report_path: Optional[Path],
    ) -> None:
        self.backend_dir = backend_dir.resolve()
        self.target_dir = target_dir.resolve()
        self.pytest_bin = pytest_bin.resolve()
        self.timeout_seconds = timeout_seconds
        self.selected_files = selected_files
        self.dry_run = dry_run
        self.allow_survivors = allow_survivors
        self.json_report_path = json_report_path.resolve() if json_report_path else None

    @classmethod
    def initialize(
        cls,
        backend_dir: Path,
        target_dir: Path,
        pytest_bin: Path,
        timeout_seconds: int,
        selected_files: list[str],
        dry_run: bool,
        allow_survivors: bool,
        json_report_path: Optional[Path],
    ) -> RunnerConfig:
        cls._instance = cls(
            backend_dir=backend_dir,
            target_dir=target_dir,
            pytest_bin=pytest_bin,
            timeout_seconds=timeout_seconds,
            selected_files=selected_files,
            dry_run=dry_run,
            allow_survivors=allow_survivors,
            json_report_path=json_report_path,
        )
        return cls._instance

    @classmethod
    def get_instance(cls) -> RunnerConfig:
        if cls._instance is None:
            raise RuntimeError("RunnerConfig has not been initialized.")
        return cls._instance


class AstMutantGenerator:
    """Generates semantic AST mutations for a Python source file."""

    BINOP_MAP: dict[type[ast.operator], tuple[type[ast.operator], str]] = {
        ast.Add: (ast.Sub, "+ -> -"),
        ast.Sub: (ast.Add, "- -> +"),
        ast.Mult: (ast.Div, "* -> /"),
        ast.Div: (ast.Mult, "/ -> *"),
        ast.FloorDiv: (ast.Div, "// -> /"),
        ast.Mod: (ast.Mult, "% -> *"),
    }

    CMPOP_MAP: dict[type[ast.cmpop], list[tuple[type[ast.cmpop], str]]] = {
        ast.Eq: [(ast.NotEq, "== -> !=")],
        ast.NotEq: [(ast.Eq, "!= -> ==")],
        ast.Lt: [(ast.LtE, "< -> <="), (ast.GtE, "< -> >=")],
        ast.LtE: [(ast.Lt, "<= -> <"), (ast.Gt, "<= -> >")],
        ast.Gt: [(ast.GtE, "> -> >="), (ast.LtE, "> -> <=")],
        ast.GtE: [(ast.Gt, ">= -> >"), (ast.Lt, ">= -> <")],
        ast.Is: [(ast.IsNot, "is -> is not")],
        ast.IsNot: [(ast.Is, "is not -> is")],
        ast.In: [(ast.NotIn, "in -> not in")],
        ast.NotIn: [(ast.In, "not in -> in")],
    }

    def generate_for_file(self, file_path: Path, start_id: int) -> list[MutantSpec]:
        source = file_path.read_text(encoding="utf-8")
        tree = ast.parse(source, filename=str(file_path))

        skipped_node_ids = self._collect_skipped_node_ids(tree)
        candidates: list[tuple[int, int, str, str, Callable[[ast.AST], None]]] = []

        self._collect_candidates(tree, skipped_node_ids, candidates)
        candidates.sort(key=lambda item: (item[0], item[1], item[2], item[3]))

        mutants: list[MutantSpec] = []
        next_id = start_id

        for line_no, col_offset, operator_name, description, mutator in candidates:
            cloned_tree = copy.deepcopy(tree)
            mutator(cloned_tree)
            ast.fix_missing_locations(cloned_tree)
            try:
                mutated_source = ast.unparse(cloned_tree) + "\n"
                ast.parse(mutated_source, filename=str(file_path))
            except Exception:
                continue

            if mutated_source.strip() == source.strip():
                continue

            mutants.append(
                MutantSpec(
                    mutant_id=next_id,
                    file_path=file_path,
                    line_number=line_no,
                    col_offset=col_offset,
                    operator_name=operator_name,
                    description=description,
                    mutated_source=mutated_source,
                )
            )
            next_id += 1

        return mutants

    def _collect_skipped_node_ids(self, tree: ast.AST) -> set[int]:
        """Collects AST node ids that should not be mutated (docstrings, types, metadata)."""
        skipped: set[int] = set()

        def mark_subtree(node: Optional[ast.AST]) -> None:
            if node is None:
                return
            for descendant in ast.walk(node):
                skipped.add(id(descendant))

        for node in ast.walk(tree):
            # Docstrings in modules, classes, and functions
            if isinstance(
                node,
                (ast.Module, ast.ClassDef, ast.FunctionDef, ast.AsyncFunctionDef),
            ):
                if (
                    node.body
                    and isinstance(node.body[0], ast.Expr)
                    and isinstance(node.body[0].value, ast.Constant)
                    and isinstance(node.body[0].value.value, str)
                ):
                    mark_subtree(node.body[0])

            # Function return & argument annotations
            if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)):
                mark_subtree(node.returns)
                for arg in (
                    node.args.posonlyargs
                    + node.args.args
                    + node.args.kwonlyargs
                    + ([node.args.vararg] if node.args.vararg else [])
                    + ([node.args.kwarg] if node.args.kwarg else [])
                ):
                    mark_subtree(arg.annotation)

            # Annotated variable type hints
            if isinstance(node, ast.AnnAssign):
                mark_subtree(node.annotation)

            # TYPE_CHECKING guard and __name__ == "__main__" guard
            if isinstance(node, ast.If):
                if isinstance(node.test, ast.Name) and node.test.id == "TYPE_CHECKING":
                    mark_subtree(node)
                elif self._is_main_guard(node.test):
                    mark_subtree(node)

            # Logging calls and cosmetic OpenAPI/Field string kwargs
            if isinstance(node, ast.Call):
                if self._is_logger_call(node):
                    mark_subtree(node)
                for kw in node.keywords:
                    if kw.arg in COSMETIC_KEYWORD_NAMES:
                        mark_subtree(kw.value)

        return skipped

    @staticmethod
    def _is_main_guard(test_node: ast.AST) -> bool:
        if not isinstance(test_node, ast.Compare):
            return False
        if not isinstance(test_node.left, ast.Name) or test_node.left.id != "__name__":
            return False
        return (
            len(test_node.comparators) == 1
            and isinstance(test_node.comparators[0], ast.Constant)
            and test_node.comparators[0].value == "__main__"
        )

    @staticmethod
    def _is_logger_call(call_node: ast.Call) -> bool:
        if isinstance(call_node.func, ast.Attribute):
            if isinstance(call_node.func.value, ast.Name):
                return call_node.func.value.id in {"logger", "logging", "log"}
        return False

    def _collect_candidates(
        self,
        tree: ast.AST,
        skipped_ids: set[int],
        out: list[tuple[int, int, str, str, Callable[[ast.AST], None]]],
    ) -> None:
        indexed_nodes = list(ast.walk(tree))
        parent_map: dict[int, ast.AST] = {}
        for parent in indexed_nodes:
            for child in ast.iter_child_nodes(parent):
                parent_map[id(child)] = parent

        for idx, node in enumerate(indexed_nodes):
            if id(node) in skipped_ids:
                continue

            line_no = getattr(node, "lineno", 0)
            col_offset = getattr(node, "col_offset", 0)

            # 1. Boolean operators (and <-> or)
            if isinstance(node, ast.BoolOp):
                if isinstance(node.op, ast.And):
                    out.append(
                        (
                            line_no,
                            col_offset,
                            "BoolOp",
                            "and -> or",
                            self._make_attr_mutator(idx, "op", ast.Or),
                        )
                    )
                elif isinstance(node.op, ast.Or):
                    out.append(
                        (
                            line_no,
                            col_offset,
                            "BoolOp",
                            "or -> and",
                            self._make_attr_mutator(idx, "op", ast.And),
                        )
                    )

            # 2. Comparison operators
            elif isinstance(node, ast.Compare):
                for op_index, op in enumerate(node.ops):
                    replacements = self.CMPOP_MAP.get(type(op), [])
                    for replacement_cls, label in replacements:
                        out.append(
                            (
                                line_no,
                                col_offset,
                                "Compare",
                                label,
                                self._make_cmp_mutator(idx, op_index, replacement_cls),
                            )
                        )

            # 3. Binary arithmetic operators
            elif isinstance(node, ast.BinOp):
                replacement = self.BINOP_MAP.get(type(node.op))
                if replacement is not None:
                    replacement_cls, label = replacement
                    out.append(
                        (
                            line_no,
                            col_offset,
                            "BinOp",
                            label,
                            self._make_attr_mutator(idx, "op", replacement_cls),
                        )
                    )

            # 4. Augmented assignment (+= <-> -=)
            elif isinstance(node, ast.AugAssign):
                if isinstance(node.op, ast.Add):
                    out.append(
                        (
                            line_no,
                            col_offset,
                            "AugAssign",
                            "+= -> -=",
                            self._make_attr_mutator(idx, "op", ast.Sub),
                        )
                    )
                elif isinstance(node.op, ast.Sub):
                    out.append(
                        (
                            line_no,
                            col_offset,
                            "AugAssign",
                            "-= -> +=",
                            self._make_attr_mutator(idx, "op", ast.Add),
                        )
                    )

            # 5. Unary operators (not x -> x, -x -> +x)
            elif isinstance(node, ast.UnaryOp):
                if isinstance(node.op, ast.Not):
                    out.append(
                        (
                            line_no,
                            col_offset,
                            "UnaryOp",
                            "not x -> x",
                            self._make_replace_node_mutator(
                                idx, lambda n: n.operand  # type: ignore[attr-defined]
                            ),
                        )
                    )
                elif isinstance(node.op, ast.USub):
                    out.append(
                        (
                            line_no,
                            col_offset,
                            "UnaryOp",
                            "-x -> +x",
                            self._make_attr_mutator(idx, "op", ast.UAdd),
                        )
                    )

            # 6. Conditional negation when test is not already Compare or UnaryOp(Not)
            elif isinstance(node, (ast.If, ast.IfExp)):
                if not isinstance(node.test, ast.Compare) and not (
                    isinstance(node.test, ast.UnaryOp)
                    and isinstance(node.test.op, ast.Not)
                ):
                    out.append(
                        (
                            line_no,
                            col_offset,
                            "ConditionNegation",
                            "cond -> not (cond)",
                            self._make_negate_test_mutator(idx),
                        )
                    )

            # 7. Return value mutation (return expr -> return None)
            elif isinstance(node, ast.Return) and node.value is not None:
                if not (
                    isinstance(node.value, ast.Constant) and node.value.value is None
                ):
                    out.append(
                        (
                            line_no,
                            col_offset,
                            "ReturnNone",
                            "return <expr> -> return None",
                            self._make_return_none_mutator(idx),
                        )
                    )

            # 8. Constants (bool, int, float, non-empty str)
            elif isinstance(node, ast.Constant):
                parent = parent_map.get(id(node))
                # Skip f-string static parts
                if isinstance(parent, ast.JoinedStr):
                    continue
                val = node.value
                if isinstance(val, bool):
                    new_val = not val
                    out.append(
                        (
                            line_no,
                            col_offset,
                            "BoolConstant",
                            f"{val} -> {new_val}",
                            self._make_constant_mutator(idx, new_val),
                        )
                    )
                elif isinstance(val, int):
                    new_val = 0 if val == 1 else val + 1
                    out.append(
                        (
                            line_no,
                            col_offset,
                            "IntConstant",
                            f"{val} -> {new_val}",
                            self._make_constant_mutator(idx, new_val),
                        )
                    )
                elif isinstance(val, float):
                    new_val = val + 1.0
                    out.append(
                        (
                            line_no,
                            col_offset,
                            "FloatConstant",
                            f"{val} -> {new_val}",
                            self._make_constant_mutator(idx, new_val),
                        )
                    )
                elif isinstance(val, str):
                    new_val = "XX_MUTATED_XX" if val != "XX_MUTATED_XX" else ""
                    preview = val if len(val) <= 24 else f"{val[:21]}..."
                    out.append(
                        (
                            line_no,
                            col_offset,
                            "StrConstant",
                            f"{preview!r} -> {new_val!r}",
                            self._make_constant_mutator(idx, new_val),
                        )
                    )

            # 9. Loop control flow
            elif isinstance(node, ast.Break):
                out.append(
                    (
                        line_no,
                        col_offset,
                        "LoopControl",
                        "break -> continue",
                        self._make_replace_node_mutator(idx, lambda _: ast.Continue()),
                    )
                )
            elif isinstance(node, ast.Continue):
                out.append(
                    (
                        line_no,
                        col_offset,
                        "LoopControl",
                        "continue -> break",
                        self._make_replace_node_mutator(idx, lambda _: ast.Break()),
                    )
                )

    @staticmethod
    def _node_at(tree: ast.AST, index: int) -> ast.AST:
        return list(ast.walk(tree))[index]

    @classmethod
    def _make_attr_mutator(
        cls, index: int, attr_name: str, new_cls: type[ast.AST]
    ) -> Callable[[ast.AST], None]:
        def mutate(tree: ast.AST) -> None:
            target = cls._node_at(tree, index)
            setattr(target, attr_name, new_cls())

        return mutate

    @classmethod
    def _make_cmp_mutator(
        cls, index: int, op_index: int, new_cls: type[ast.cmpop]
    ) -> Callable[[ast.AST], None]:
        def mutate(tree: ast.AST) -> None:
            target = cls._node_at(tree, index)
            assert isinstance(target, ast.Compare)
            target.ops[op_index] = new_cls()

        return mutate

    @classmethod
    def _make_negate_test_mutator(cls, index: int) -> Callable[[ast.AST], None]:
        def mutate(tree: ast.AST) -> None:
            target = cls._node_at(tree, index)
            assert isinstance(target, (ast.If, ast.IfExp))
            target.test = ast.UnaryOp(op=ast.Not(), operand=target.test)

        return mutate

    @classmethod
    def _make_return_none_mutator(cls, index: int) -> Callable[[ast.AST], None]:
        def mutate(tree: ast.AST) -> None:
            target = cls._node_at(tree, index)
            assert isinstance(target, ast.Return)
            target.value = ast.Constant(value=None)

        return mutate

    @classmethod
    def _make_constant_mutator(
        cls, index: int, new_value: object
    ) -> Callable[[ast.AST], None]:
        def mutate(tree: ast.AST) -> None:
            target = cls._node_at(tree, index)
            assert isinstance(target, ast.Constant)
            target.value = new_value

        return mutate

    @classmethod
    def _make_replace_node_mutator(
        cls, index: int, factory: Callable[[ast.AST], ast.AST]
    ) -> Callable[[ast.AST], None]:
        def mutate(tree: ast.AST) -> None:
            nodes = list(ast.walk(tree))
            target = nodes[index]
            replacement = factory(target)

            class Replacer(ast.NodeTransformer):
                def generic_visit(self, node: ast.AST) -> ast.AST:
                    if node is target:
                        return replacement
                    return super().generic_visit(node)

            Replacer().visit(tree)

        return mutate


class PytestExecutor:
    """Runs the Backend pytest suite in a subprocess without bytecode caching."""

    def __init__(self, backend_dir: Path, pytest_bin: Path, timeout_seconds: int) -> None:
        self.backend_dir = backend_dir
        self.pytest_bin = pytest_bin
        self.timeout_seconds = timeout_seconds

    def _build_env(self) -> dict[str, str]:
        env = os.environ.copy()
        env["PYTHONDONTWRITEBYTECODE"] = "1"
        return env

    def run_baseline(self) -> tuple[bool, str]:
        command = [str(self.pytest_bin), "-q", "--no-header"]
        completed = subprocess.run(
            command,
            cwd=str(self.backend_dir),
            env=self._build_env(),
            capture_output=True,
            text=True,
            timeout=max(self.timeout_seconds * 2, 60),
        )
        output = (completed.stdout + "\n" + completed.stderr).strip()
        return completed.returncode == 0, output

    def run_for_mutant(self) -> tuple[str, float]:
        command = [str(self.pytest_bin), "-x", "-q", "--tb=no", "--no-header"]
        start = time.perf_counter()
        try:
            completed = subprocess.run(
                command,
                cwd=str(self.backend_dir),
                env=self._build_env(),
                capture_output=True,
                text=True,
                timeout=self.timeout_seconds,
            )
        except subprocess.TimeoutExpired:
            return "timeout", time.perf_counter() - start

        elapsed = time.perf_counter() - start
        if completed.returncode != 0:
            return "killed", elapsed
        return "survived", elapsed


class MutationTestOrchestrator:
    """Coordinates target discovery, safe file mutation, execution, and reporting."""

    def __init__(self, config: RunnerConfig) -> None:
        self.config = config
        self.generator = AstMutantGenerator()
        self.executor = PytestExecutor(
            backend_dir=config.backend_dir,
            pytest_bin=config.pytest_bin,
            timeout_seconds=config.timeout_seconds,
        )
        self._active_backup: Optional[tuple[Path, bytes]] = None

    def _discover_target_files(self) -> list[Path]:
        if not self.config.target_dir.exists():
            raise FileNotFoundError(f"Target directory not found: {self.config.target_dir}")

        if self.config.selected_files:
            files = []
            for rel in self.config.selected_files:
                candidate = (self.config.target_dir / rel).resolve()
                if not candidate.exists():
                    raise FileNotFoundError(f"Selected file not found: {candidate}")
                files.append(candidate)
            return sorted(files)

        discovered: list[Path] = []
        for path in sorted(self.config.target_dir.rglob("*.py")):
            if "__pycache__" in path.parts:
                continue
            if path.name in IGNORED_FILE_NAMES:
                continue
            discovered.append(path)
        return discovered

    @staticmethod
    def _clear_pycache_for(file_path: Path) -> None:
        pycache_dir = file_path.parent / "__pycache__"
        if not pycache_dir.exists():
            return
        stem = file_path.stem
        for cached in pycache_dir.glob(f"{stem}.*.pyc"):
            try:
                cached.unlink()
            except OSError:
                pass

    def _restore_active_backup(self) -> None:
        if self._active_backup is not None:
            path, original_bytes = self._active_backup
            path.write_bytes(original_bytes)
            self._clear_pycache_for(path)
            self._active_backup = None

    def _install_signal_handlers(self) -> None:
        def handle_signal(signum: int, _frame: object) -> None:
            self._restore_active_backup()
            sys.stderr.write(f"\nInterrupted by signal {signum}; restored original source.\n")
            sys.exit(130)

        signal.signal(signal.SIGINT, handle_signal)
        if hasattr(signal, "SIGTERM"):
            signal.signal(signal.SIGTERM, handle_signal)

    def run(self) -> MutationReport:
        self._install_signal_handlers()
        files = self._discover_target_files()

        mutants: list[MutantSpec] = []
        next_id = 1
        for file_path in files:
            file_mutants = self.generator.generate_for_file(file_path, start_id=next_id)
            mutants.extend(file_mutants)
            next_id += len(file_mutants)

        report = MutationReport(total_mutants=len(mutants))
        print(
            f"[MutationRunner] Discovered {len(files)} file(s), generated {len(mutants)} mutant(s)."
        )

        if self.config.dry_run:
            for mutant in mutants:
                rel = mutant.file_path.relative_to(self.config.backend_dir)
                print(
                    f"  #{mutant.mutant_id:03d} {rel}:{mutant.line_number} "
                    f"[{mutant.operator_name}] {mutant.description}"
                )
            return report

        if not self.config.pytest_bin.exists():
            raise FileNotFoundError(f"pytest executable not found: {self.config.pytest_bin}")

        print("[MutationRunner] Running baseline pytest suite...")
        baseline_ok, baseline_output = self.executor.run_baseline()
        if not baseline_ok:
            raise RuntimeError(
                f"Baseline pytest suite failed; aborting mutation testing:\n{baseline_output}"
            )
        print("[MutationRunner] Baseline passed. Starting mutation execution...")

        # Clear any pre-existing __pycache__ under target_dir so bytecode never masks edits
        for pycache in self.config.target_dir.rglob("__pycache__"):
            shutil.rmtree(pycache, ignore_errors=True)

        run_start = time.perf_counter()

        for mutant in mutants:
            rel_path = str(mutant.file_path.relative_to(self.config.backend_dir))
            original_bytes = mutant.file_path.read_bytes()
            self._active_backup = (mutant.file_path, original_bytes)

            try:
                mutant.file_path.write_text(mutant.mutated_source, encoding="utf-8")
                self._clear_pycache_for(mutant.file_path)
                status, elapsed = self.executor.run_for_mutant()
            finally:
                self._restore_active_backup()

            if status == "killed":
                report.killed += 1
            elif status == "timeout":
                report.timed_out += 1
            else:
                report.survived += 1

            result = MutantResult(
                mutant_id=mutant.mutant_id,
                file_path=rel_path,
                line_number=mutant.line_number,
                operator_name=mutant.operator_name,
                description=mutant.description,
                status=status,
                duration_seconds=round(elapsed, 3),
            )
            report.results.append(result)

            marker = "KILLED" if status == "killed" else status.upper()
            print(
                f"  [{mutant.mutant_id:03d}/{len(mutants):03d}] {marker:8s} "
                f"({elapsed:.2f}s) {rel_path}:{mutant.line_number} "
                f"[{mutant.operator_name}] {mutant.description}"
            )

        report.duration_seconds = round(time.perf_counter() - run_start, 2)
        self._print_summary(report)

        if self.config.json_report_path is not None:
            payload = {
                "total_mutants": report.total_mutants,
                "killed": report.killed,
                "timed_out": report.timed_out,
                "survived": report.survived,
                "mutation_score": round(report.mutation_score, 2),
                "duration_seconds": report.duration_seconds,
                "survivors": [asdict(item) for item in report.survivors],
                "results": [asdict(item) for item in report.results],
            }
            self.config.json_report_path.parent.mkdir(parents=True, exist_ok=True)
            self.config.json_report_path.write_text(
                json.dumps(payload, indent=2), encoding="utf-8"
            )

        return report

    @staticmethod
    def _print_summary(report: MutationReport) -> None:
        print("\n=== Backend AST Mutation Test Summary ===")
        print(f"Total mutants : {report.total_mutants}")
        print(f"Killed        : {report.killed}")
        print(f"Timed out     : {report.timed_out}")
        print(f"Survived      : {report.survived}")
        print(f"Mutation score: {report.mutation_score:.2f}%")
        print(f"Duration      : {report.duration_seconds:.2f}s")

        if report.survivors:
            print("\nSurviving mutants (MUST be killed):")
            for survivor in report.survivors:
                print(
                    f"  - #{survivor.mutant_id:03d} {survivor.file_path}:{survivor.line_number} "
                    f"[{survivor.operator_name}] {survivor.description}"
                )
        else:
            print("\nZero surviving mutants! 100% mutation score achieved.")


def parse_args(argv: Optional[list[str]] = None) -> argparse.Namespace:
    repo_root = Path(__file__).resolve().parents[2]
    default_backend = repo_root / "Backend"
    default_target = default_backend / "app"
    default_pytest = default_backend / ".venv" / "Scripts" / "pytest.exe"

    parser = argparse.ArgumentParser(
        description="Windows-compatible Python AST mutation test runner for ScienceNet Backend."
    )
    parser.add_argument(
        "--backend-dir",
        type=Path,
        default=default_backend,
        help=f"Path to Backend root directory (default: {default_backend})",
    )
    parser.add_argument(
        "--target-dir",
        type=Path,
        default=default_target,
        help=f"Directory containing Python source files to mutate (default: {default_target})",
    )
    parser.add_argument(
        "--pytest-bin",
        type=Path,
        default=default_pytest,
        help=f"Path to pytest executable (default: {default_pytest})",
    )
    parser.add_argument(
        "--timeout",
        type=int,
        default=30,
        help="Per-mutant pytest timeout in seconds (default: 30)",
    )
    parser.add_argument(
        "--files",
        nargs="*",
        default=[],
        help="Optional relative file paths under --target-dir to restrict mutation scope.",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="List all generated mutants without modifying files or running pytest.",
    )
    parser.add_argument(
        "--allow-survivors",
        action="store_true",
        help="Exit with code 0 even if mutants survive (default exits with code 1).",
    )
    parser.add_argument(
        "--json-report",
        type=Path,
        default=None,
        help="Optional output path to write a JSON mutation report.",
    )
    return parser.parse_args(argv)


def main(argv: Optional[list[str]] = None) -> int:
    args = parse_args(argv)
    config = RunnerConfig.initialize(
        backend_dir=args.backend_dir,
        target_dir=args.target_dir,
        pytest_bin=args.pytest_bin,
        timeout_seconds=args.timeout,
        selected_files=args.files,
        dry_run=args.dry_run,
        allow_survivors=args.allow_survivors,
        json_report_path=args.json_report,
    )

    orchestrator = MutationTestOrchestrator(config)
    report = orchestrator.run()

    if not config.dry_run and report.survived > 0 and not config.allow_survivors:
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
