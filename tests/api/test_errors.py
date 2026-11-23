"""Centralized public error contract tests."""

from fastapi import HTTPException, Query
import pytest

from tests.api.conftest import api_client


@pytest.mark.anyio
async def test_unknown_route_uses_normalized_error_contract(app_builder) -> None:
    app, _ = app_builder()
    async with api_client(app) as client:
        response = await client.get("/api/v1/does-not-exist")

    assert response.status_code == 404
    body = response.json()["error"]
    assert body["code"] == "HTTP_404"
    assert body["message"] == "Not Found"
    assert body["request_id"] == response.headers["X-Request-ID"]


@pytest.mark.anyio
async def test_known_http_error_is_normalized(app_builder) -> None:
    app, _ = app_builder()

    def forbidden() -> None:
        raise HTTPException(status_code=403, detail="Forbidden")

    app.add_api_route("/api/v1/test-http-error", forbidden)
    async with api_client(app) as client:
        response = await client.get("/api/v1/test-http-error")

    assert response.status_code == 403
    assert response.json()["error"]["code"] == "HTTP_403"


@pytest.mark.anyio
async def test_validation_error_does_not_echo_invalid_input(app_builder) -> None:
    app, _ = app_builder()

    def validated(limit: int = Query(ge=1, le=10)) -> dict[str, int]:
        return {"limit": limit}

    app.add_api_route("/api/v1/test-validation", validated)
    async with api_client(app) as client:
        response = await client.get(
            "/api/v1/test-validation?limit=not-a-secret-value"
        )

    assert response.status_code == 422
    body = response.json()["error"]
    assert body["code"] == "VALIDATION_ERROR"
    assert "not-a-secret-value" not in response.text
    assert body["details"][0]["location"] == "query.limit"


@pytest.mark.anyio
async def test_internal_error_is_sanitized(app_builder) -> None:
    app, _ = app_builder()

    def broken() -> None:
        raise RuntimeError("postgresql://user:password@localhost/private")

    app.add_api_route("/api/v1/test-internal", broken)
    async with api_client(app, raise_app_exceptions=False) as client:
        response = await client.get("/api/v1/test-internal")

    assert response.status_code == 500
    body = response.json()["error"]
    assert body["code"] == "INTERNAL_SERVER_ERROR"
    assert body["message"] == "Internal server error"
    assert "password" not in response.text
    assert "traceback" not in response.text.lower()
