"""Application-state dependency tests for frozen historical ML insights."""

from __future__ import annotations

import ast
import importlib
from importlib import resources
from pathlib import Path
import socket
import sys
from typing import Any

from fastapi import Depends, FastAPI, Request
import httpx
import pytest

import src.api.dependencies as dependencies_package
import src.api.dependencies.ml as ml_dependency_module
import src.api.services.ml as ml_service_module
from src.api.core.exceptions import APIError, register_exception_handlers
from src.api.dependencies.ml import get_ml_insights_service
from src.api.schemas.ml import FrozenMLSnapshot
from src.api.services.ml import MLInsightsService, load_ml_snapshot


ERROR_STATUS = 503
ERROR_CODE = "ML_INSIGHTS_UNAVAILABLE"
ERROR_MESSAGE = "ML insights are temporarily unavailable"


def request_for(app: FastAPI) -> Request:
    return Request({"type": "http", "app": app})


@pytest.fixture
def snapshot() -> FrozenMLSnapshot:
    return load_ml_snapshot()


@pytest.fixture
def service(snapshot: FrozenMLSnapshot) -> MLInsightsService:
    return MLInsightsService(snapshot)


def app_with_service(service: Any = None, *, set_attribute: bool = True) -> FastAPI:
    app = FastAPI()
    if set_attribute:
        app.state.ml_insights_service = service
    return app


def test_valid_service_is_returned_with_same_identity(
    service: MLInsightsService,
) -> None:
    app = app_with_service(service)
    result = get_ml_insights_service(request_for(app))
    assert result is service
    assert result is app.state.ml_insights_service


def test_repeated_calls_return_same_instance(service: MLInsightsService) -> None:
    app = app_with_service(service)
    request = request_for(app)
    assert get_ml_insights_service(request) is service
    assert get_ml_insights_service(request) is service


def test_separate_applications_do_not_share_state(snapshot: FrozenMLSnapshot) -> None:
    first_service = MLInsightsService(snapshot)
    second_service = MLInsightsService(snapshot)
    first_app = app_with_service(first_service)
    second_app = app_with_service(second_service)
    assert get_ml_insights_service(request_for(first_app)) is first_service
    assert get_ml_insights_service(request_for(second_app)) is second_service
    assert first_app.state.ml_insights_service is not second_app.state.ml_insights_service


def test_retrieved_service_remains_usable_for_historical_projections(
    service: MLInsightsService,
) -> None:
    app = app_with_service(service)
    resolved = get_ml_insights_service(request_for(app))
    assert resolved.get_metadata().data.model.version == "strict_v1_logistic_top10_v1"
    assert resolved.get_evaluation_summary().data.top_10_percent.lift == 1.478771
    assert tuple(row.period for row in resolved.get_monthly_evaluation().data) == (
        "2018-05",
        "2018-06",
        "2018-07",
        "2018-08",
    )


@pytest.mark.parametrize(
    ("value", "set_attribute"),
    [
        (None, False),
        (None, True),
        (object(), True),
        ({"internal_path": "C:/private/snapshot.json"}, True),
    ],
    ids=["missing", "none", "wrong-type", "sensitive-state"],
)
def test_unavailable_service_raises_safe_api_error(
    value: Any,
    set_attribute: bool,
) -> None:
    app = app_with_service(value, set_attribute=set_attribute)
    before = dict(app.state._state)
    with pytest.raises(APIError) as exc_info:
        get_ml_insights_service(request_for(app))
    error = exc_info.value
    assert error.status_code == ERROR_STATUS
    assert error.code == ERROR_CODE
    assert error.public_message == ERROR_MESSAGE
    assert "private" not in error.public_message
    assert "snapshot" not in error.public_message.lower()
    assert app.state._state == before


def test_retrieval_does_not_load_snapshot_or_read_resource(
    service: MLInsightsService,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    def fail(*args, **kwargs):
        raise AssertionError("unexpected snapshot or resource loading")

    monkeypatch.setattr(ml_service_module, "load_ml_snapshot", fail)
    monkeypatch.setattr(resources, "files", fail)
    app = app_with_service(service)
    assert get_ml_insights_service(request_for(app)) is service


def test_absent_service_does_not_load_resource_or_build_fallback(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    def fail(*args, **kwargs):
        raise AssertionError("unexpected fallback operation")

    monkeypatch.setattr(ml_service_module, "load_ml_snapshot", fail)
    monkeypatch.setattr(resources, "files", fail)
    app = app_with_service(set_attribute=False)
    with pytest.raises(APIError) as exc_info:
        get_ml_insights_service(request_for(app))
    assert exc_info.value.code == ERROR_CODE


def test_dependency_import_does_not_load_snapshot_or_resource(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    def fail(*args, **kwargs):
        raise AssertionError("unexpected loading during dependency import")

    module_name = "src.api.dependencies.ml"
    original_module = sys.modules[module_name]
    original_attribute = dependencies_package.ml
    monkeypatch.setattr(ml_service_module, "load_ml_snapshot", fail)
    monkeypatch.setattr(resources, "files", fail)
    del sys.modules[module_name]
    try:
        imported = importlib.import_module(module_name)
        assert not any(
            isinstance(value, MLInsightsService) for value in vars(imported).values()
        )
    finally:
        sys.modules[module_name] = original_module
        dependencies_package.ml = original_attribute


def test_dependency_does_not_import_historical_ml_modules(
    service: MLInsightsService,
) -> None:
    before = {name for name in sys.modules if name == "src.ml" or name.startswith("src.ml.")}
    get_ml_insights_service(request_for(app_with_service(service)))
    after = {name for name in sys.modules if name == "src.ml" or name.startswith("src.ml.")}
    assert after == before


def test_dependency_performs_no_database_network_or_filesystem_access(
    service: MLInsightsService,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    def fail(*args, **kwargs):
        raise AssertionError("unexpected external access")

    monkeypatch.setattr(socket, "create_connection", fail)
    monkeypatch.setattr(Path, "read_bytes", fail)
    monkeypatch.setattr(Path, "read_text", fail)
    assert get_ml_insights_service(request_for(app_with_service(service))) is service


def test_dependency_source_has_no_fallback_or_database_dependency() -> None:
    source = Path(ml_dependency_module.__file__).read_text(encoding="utf-8")
    tree = ast.parse(source)
    imported_modules = {
        node.module
        for node in ast.walk(tree)
        if isinstance(node, ast.ImportFrom) and node.module is not None
    }
    called_names = {
        node.func.id
        for node in ast.walk(tree)
        if isinstance(node, ast.Call) and isinstance(node.func, ast.Name)
    }
    assert "src.api.dependencies.database" not in imported_modules
    assert "src.api.repositories.analytics" not in imported_modules
    assert "load_ml_snapshot" not in called_names
    assert "MLInsightsService" not in called_names
    assert not any(
        isinstance(value, MLInsightsService)
        for name, value in vars(ml_dependency_module).items()
        if name != "MLInsightsService"
    )


@pytest.mark.anyio
async def test_unavailable_service_uses_existing_http_503_error_envelope() -> None:
    app = FastAPI()
    register_exception_handlers(app)

    @app.get("/test-only/ml")
    def test_only_route(
        service: MLInsightsService = Depends(get_ml_insights_service),
    ) -> dict[str, str]:
        return {"model": service.get_metadata().data.model.version}

    transport = httpx.ASGITransport(app=app, raise_app_exceptions=False)
    async with httpx.AsyncClient(
        transport=transport,
        base_url="http://testserver",
    ) as client:
        response = await client.get("/test-only/ml")

    assert response.status_code == ERROR_STATUS
    assert response.json() == {
        "error": {
            "code": ERROR_CODE,
            "message": ERROR_MESSAGE,
            "request_id": "unavailable",
        }
    }
    assert "traceback" not in response.text.lower()
    assert "ml_insights_service" not in response.text
