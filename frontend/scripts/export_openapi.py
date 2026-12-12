"""Export the canonical FastAPI OpenAPI schema without entering its lifespan."""

from __future__ import annotations

import json
import os
import socket
import subprocess
import sys
import tempfile
from pathlib import Path


BACKEND_SOURCE_COMMIT = "c5e51fcc64c9a87a14b3cf1cbb0d2324045ca727"
FRONTEND_ROOT = Path(__file__).resolve().parents[1]
REPOSITORY_ROOT = FRONTEND_ROOT.parent
DEFAULT_OUTPUT = FRONTEND_ROOT / "contracts" / "openapi.json"


def _block_external_access(*_args: object, **_kwargs: object) -> None:
    raise RuntimeError("offline OpenAPI export attempted external access")


def _verify_backend_source() -> None:
    result = subprocess.run(
        [
            "git",
            "diff",
            "--quiet",
            BACKEND_SOURCE_COMMIT,
            "--",
            "src/api",
        ],
        cwd=REPOSITORY_ROOT,
        check=False,
    )
    if result.returncode == 1:
        raise RuntimeError("backend source differs from the recorded provenance commit")
    if result.returncode != 0:
        raise RuntimeError("backend provenance verification failed")


def _sanitize_process_environment() -> None:
    preserved = {
        name: os.environ[name]
        for name in ("PATH", "SYSTEMROOT", "WINDIR", "TEMP", "TMP")
        if name in os.environ
    }
    os.environ.clear()
    os.environ.update(preserved)


def _build_schema() -> dict[str, object]:
    _sanitize_process_environment()
    socket.create_connection = _block_external_access
    socket.socket.connect = _block_external_access
    sys.path.insert(0, str(REPOSITORY_ROOT))

    previous_cwd = Path.cwd()
    with tempfile.TemporaryDirectory(prefix="phase_7_5_openapi_") as temp_dir:
        try:
            os.chdir(temp_dir)

            import sqlalchemy

            sqlalchemy.create_engine = _block_external_access

            from src.api.core.config import AppEnvironment, Settings
            from src.api.main import create_app

            settings = Settings(
                _env_file=None,
                app_env=AppEnvironment.TEST,
                app_name="ecommerce-data-intelligence-api",
                app_version="0.1.0",
                database_url=None,
            )
            application = create_app(settings=settings)
            schema = application.openapi()
        finally:
            os.chdir(previous_cwd)

    schema["x-backend-source-commit"] = BACKEND_SOURCE_COMMIT
    schema["x-generation-method"] = "FastAPI app.openapi() without lifespan"
    return schema


def main() -> int:
    _verify_backend_source()
    output = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else DEFAULT_OUTPUT
    if len(sys.argv) > 2:
        raise SystemExit("usage: export_openapi.py [OUTPUT_PATH]")

    serialized = (
        json.dumps(
            _build_schema(),
            ensure_ascii=False,
            indent=2,
            sort_keys=True,
        )
        + "\n"
    ).encode("utf-8")
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_bytes(serialized)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
