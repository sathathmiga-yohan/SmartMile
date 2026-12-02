from io import BytesIO
import logging
import re
from uuid import uuid4

from fastapi import HTTPException
from PIL import Image, ImageOps, UnidentifiedImageError

from .config import UPLOADS


MAX_IMAGE_BYTES = 5 * 1024 * 1024
FORMATS = {"image/jpeg": "JPEG", "image/png": "PNG", "image/webp": "WEBP"}
Image.MAX_IMAGE_PIXELS = 16_000_000
logger = logging.getLogger("velora")


def store_image(upload):
    data = upload.file.read(MAX_IMAGE_BYTES + 1)
    if len(data) > MAX_IMAGE_BYTES:
        raise HTTPException(413, "Images must be at most 5 MB")
    try:
        with Image.open(BytesIO(data), formats=list(FORMATS.values())) as image:
            if FORMATS.get(upload.content_type) != image.format or getattr(image, "n_frames", 1) != 1:
                raise ValueError
            if min(image.size) < 64 or max(image.size) > 4096 or image.width * image.height > 16_000_000:
                raise ValueError
            clean = ImageOps.exif_transpose(image).convert("RGB")
    except (UnidentifiedImageError, OSError, ValueError, Image.DecompressionBombError):
        raise HTTPException(422, "Upload a valid still JPEG, PNG or WebP between 64 and 4096 pixels per side") from None
    UPLOADS.mkdir(exist_ok=True)
    path = UPLOADS / f"{uuid4().hex}.webp"
    try:
        with path.open("xb") as out:
            clean.save(out, format="WEBP", quality=85)
    except OSError:
        path.unlink(missing_ok=True)
        raise
    return path




def purge_image(public_path):
    match = re.fullmatch(r"/uploads/([0-9a-f]{32}\.webp)", public_path)
    if match:
        try:
            (UPLOADS / match[1]).unlink(missing_ok=True)
        except OSError:
            logger.warning("Unable to remove an unreferenced vehicle photo")
