"""Architecture boundaries for the frozen, read-only ML Insights publication."""

from __future__ import annotations

import ast
import builtins
import importlib
import os
from pathlib import Path
import re
import socket
import subprocess
import sys

from fastapi.routing import APIRoute

from src.api.core.database import DatabaseManager
from src.api.dependencies.ml import get_ml_insights_service
from src.api.routers.ml import router as ml_router
from src.api.schemas.ml import FrozenMLSnapshot
from src.api.services.ml import (
    RESOURCE_NAME,
    RESOURCE_PACKAGE,
    MLInsightsService,
    load_ml_snapshot,
)


REPOSITORY_ROOT = Path(__file__).parents[2]
ML_MODULES = {
    "src.api.resources": REPOSITORY_ROOT / "src/api/resources/__init__.py",
    "src.api.schemas.ml": REPOSITORY_ROOT / "src/api/schemas/ml.py",
    "src.api.services.ml": REPOSITORY_ROOT / "src/api/services/ml.py",
    "src.api.dependencies.ml": REPOSITORY_ROOT / "src/api/dependencies/ml.py",
    "src.api.routers.ml": REPOSITORY_ROOT / "src/api/routers/ml.py",
}
FORBIDDEN_IMPORT_PREFIXES = (
    "src.ml",
    "src.api.core.database",
    "src.api.dependencies.database",
    "src.api.repositories",
    "joblib",
    "pickle",
    "sklearn",
    "pandas",
    "numpy",
)
FORBIDDEN_REQUIREMENTS = {
    "joblib",
    "scikit-learn",
    "sklearn",
    "pandas",
    "numpy",
}
EXPECTED_ML_PATHS = {
    "/ml/metadata",
    "/ml/evaluation/summary",
    "/ml/evaluation/monthly",
    "/ml/limitations",
}
EXPECTED_GOVERNANCE = {
    "experimental_evaluation": "GO",
    "generalization": "NO-GO",
    "production_readiness": "NO-GO",
    "holdout_locked": True,
    "inference_enabled": False,
    "operational_use_allowed": False,
}


def _module_imports(path: Path) -> set[str]:
    tree = ast.parse(path.read_text(encoding="utf-8"), filename=str(path))
    imports: set[str] = set()
    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            imports.update(alias.name for alias in node.names)
        elif isinstance(node, ast.ImportFrom) and node.module:
            imports.add(node.module)
    return imports


def _dotted_name(node: ast.AST) -> str | None:
    if isinstance(node, ast.Name):
        return node.id
    if isinstance(node, ast.Attribute):
        parent = _dotted_name(node.value)
        return f"{parent}.{node.attr}" if parent else None
    return None


def test_ml_import_graph_excludes_historical_ml_database_and_model_runtimes() -> None:
    """Check direct imports and the relevant project-local transitive closure."""

    graph: dict[str, set[str]] = {}
    all_imports: set[str] = set()
    for module_name, path in ML_MODULES.items():
        imports = _module_imports(path)
        all_imports.update(imports)
        graph[module_name] = {name for name in imports if name in ML_MODULES}
        assert not {
            name
            for name in imports
            if any(
                name == prefix or name.startswith(f"{prefix}.")
                for prefix in FORBIDDEN_IMPORT_PREFIXES
            )
        }

    pending = ["src.api.routers.ml"]
    visited: set[str] = set()
    while pending:
        module_name = pending.pop()
        if module_name not in visited:
            visited.add(module_name)
            pending.extend(graph[module_name] - visited)

    assert visited == {
        "src.api.routers.ml",
        "src.api.dependencies.ml",
        "src.api.services.ml",
        "src.api.schemas.ml",
    }
    assert not any(name.startswith("src.ml") for name in all_imports)

    service_tree = ast.parse(
        ML_MODULES["src.api.services.ml"].read_text(encoding="utf-8")
    )
    calls = {
        name
        for node in ast.walk(service_tree)
        if isinstance(node, ast.Call)
        if (name := _dotted_name(node.func)) is not None
    }
    assert calls.isdisjoint(
        {
            "joblib.load",
            "pickle.load",
            "pickle.loads",
            "cloudpickle.load",
            "cloudpickle.loads",
        }
    )


def test_packaged_snapshot_is_portable_and_not_loaded_during_import(
    tmp_path: Path,
    monkeypatch,
) -> None:
    assert RESOURCE_PACKAGE == "src.api.resources"
    assert RESOURCE_NAME == "phase_5_publication_v1.json"

    service_source = ML_MODULES["src.api.services.ml"].read_text(encoding="utf-8")
    assert "resources.files" in service_source
    assert "models/" not in service_source
    assert "data/" not in service_source
    assert not re.search(r"(?i)(?:[a-z]:[\\/]|/users/|/home/)", service_source)

    script = """
import importlib.resources

def fail_if_loaded(*args, **kwargs):
    raise AssertionError("resource access during module import")

importlib.resources.files = fail_if_loaded
import src.api.schemas.ml
import src.api.services.ml
import src.api.dependencies.ml
import src.api.routers.ml
assert not any(name == "src.ml" or name.startswith("src.ml.") for name in __import__("sys").modules)
"""
    environment = os.environ.copy()
    environment["PYTHONDONTWRITEBYTECODE"] = "1"
    environment["PYTHONPATH"] = os.pathsep.join(
        filter(None, (str(REPOSITORY_ROOT), environment.get("PYTHONPATH")))
    )
    result = subprocess.run(
        [sys.executable, "-B", "-c", script],
        cwd=tmp_path,
        env=environment,
        capture_output=True,
        text=True,
        check=False,
    )
    assert result.returncode == 0, result.stderr

    monkeypatch.chdir(tmp_path)
    snapshot = load_ml_snapshot()
    assert snapshot.snapshot_schema_version == "1.0.0"
    assert snapshot.api_version == "v1"
    assert snapshot.governance.model_dump() == EXPECTED_GOVERNANCE

    service_module = importlib.import_module("src.api.services.ml")
    assert not any(
        isinstance(value, (FrozenMLSnapshot, MLInsightsService))
        for value in vars(service_module).values()
    )


def test_api_requirements_declare_no_historical_ml_runtime_dependency() -> None:
    """This checks declarations, not the packages available in the local venv."""

    requirement_names = {
        line.split("==", 1)[0].split("[", 1)[0].strip().lower()
        for line in (REPOSITORY_ROOT / "requirements-api.txt").read_text(
            encoding="utf-8"
        ).splitlines()
        if line.strip() and not line.lstrip().startswith("#")
    }
    assert requirement_names.isdisjoint(FORBIDDEN_REQUIREMENTS)


def test_validated_projections_perform_no_external_runtime_access(
    monkeypatch,
) -> None:
    snapshot = load_ml_snapshot()
    service = MLInsightsService(snapshot)

    def fail(*args, **kwargs):
        raise AssertionError("unexpected external access during ML projection")

    service_module = importlib.import_module("src.api.services.ml")
    monkeypatch.setattr(service_module.resources, "files", fail)
    monkeypatch.setattr(builtins, "open", fail)
    monkeypatch.setattr(Path, "open", fail)
    monkeypatch.setattr(Path, "read_bytes", fail)
    monkeypatch.setattr(Path, "read_text", fail)
    monkeypatch.setattr(socket, "create_connection", fail)
    monkeypatch.setattr(socket.socket, "connect", fail)
    monkeypatch.setattr(socket.socket, "connect_ex", fail)
    monkeypatch.setattr(DatabaseManager, "start", fail)
    monkeypatch.setattr(DatabaseManager, "check_connection", fail)
    monkeypatch.setattr(DatabaseManager, "connection", fail)

    responses = (
        service.get_metadata(),
        service.get_evaluation_summary(),
        service.get_monthly_evaluation(),
        service.get_limitations(),
    )
    for response in responses:
        assert response.meta.governance.model_dump() == EXPECTED_GOVERNANCE
    assert responses[1].data.global_metrics.roc_auc == 0.561720
    assert [row.period for row in responses[2].data] == [
        "2018-05",
        "2018-06",
        "2018-07",
        "2018-08",
    ]


def test_ml_router_is_dependency_injected_get_only_and_bodyless() -> None:
    routes = [route for route in ml_router.routes if isinstance(route, APIRoute)]
    assert {route.path for route in routes} == EXPECTED_ML_PATHS
    for route in routes:
        assert route.methods == {"GET"}
        assert route.body_field is None
        assert route.dependant.query_params == []
        assert [dependency.call for dependency in route.dependant.dependencies] == [
            get_ml_insights_service
        ]
        assert 503 in route.responses
        assert all(
            term not in route.path.lower()
            for term in ("predict", "score", "inference")
        )
