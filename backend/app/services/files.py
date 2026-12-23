"""Private file storage. The content is checked, not only the name."""

import io
import secrets
from pathlib import Path

from PIL import Image

from app.config import settings
from app.errors import field_error

MAX_BYTES = 5 * 1024 * 1024
MAX_FILES = 3
SUFFIX = {"application/pdf": ".pdf", "image/jpeg": ".jpg", "image/png": ".png"}


def _detect(data: bytes) -> str | None:
    if data.startswith(b"%PDF-") and b"%%EOF" in data[-2048:]:
        return "application/pdf"
    for magic, fmt, kind in ((b"\xff\xd8\xff", "JPEG", "image/jpeg"), (b"\x89PNG\r\n\x1a\n", "PNG", "image/png")):
        if data.startswith(magic):
            try:
                with Image.open(io.BytesIO(data), formats=[fmt]) as image:
                    image.verify()
                return kind
            except Exception:
                return None
    return None


def store(data: bytes) -> tuple[str, str]:
    if len(data) > MAX_BYTES:
        raise field_error("file", "Choose a file of 5 MB or less.")
    kind = _detect(data)
    if kind is None:
        raise field_error("file", "Choose a PDF, JPG or PNG file that opens correctly.")
    name = secrets.token_hex(16) + SUFFIX[kind]
    folder = Path(settings.upload_dir)
    folder.mkdir(parents=True, exist_ok=True)
    (folder / name).write_bytes(data)
    return name, kind


def path(stored_name: str) -> Path:
    return Path(settings.upload_dir) / stored_name


def remove(stored_name: str) -> None:
    path(stored_name).unlink(missing_ok=True)
