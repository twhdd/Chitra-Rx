"""Reads the multipart body of POST /extract by hand, so every failure maps to the contract's status code."""
from email import policy
from email.parser import BytesParser

from fastapi import HTTPException, Request

ALLOWED_IMAGE_TYPES = {"image/jpeg", "image/png", "image/webp"}
MAX_UPLOAD_BYTES = 10 * 1024 * 1024
MODES = {"pharmacist": "pharmacist_upload", "patient": "patient_upload"}


async def read_upload(request: Request) -> tuple[bytes, str, str]:
    """Returns (image bytes, mime type, source). Raises HTTPException 400, 413, 415 or 422."""
    content_type = request.headers.get("content-type", "")
    if not content_type.lower().startswith("multipart/form-data;"):
        raise HTTPException(status_code=415, detail="Upload the image as multipart form data.")
    declared = request.headers.get("content-length", "")
    if declared.isdigit() and int(declared) > MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=413, detail="Image uploads must be 10 MiB or smaller.")

    body = bytearray()
    async for chunk in request.stream():
        body.extend(chunk)
        if len(body) > MAX_UPLOAD_BYTES:
            raise HTTPException(status_code=413, detail="Image uploads must be 10 MiB or smaller.")

    head = f"Content-Type: {content_type}\r\nMIME-Version: 1.0\r\n\r\n".encode("latin-1")
    message = BytesParser(policy=policy.default).parsebytes(head + bytes(body))
    if not message.is_multipart():
        raise HTTPException(status_code=400, detail="The multipart upload is invalid.")
    parts = [p for p in message.iter_parts() if p.get_content_disposition() == "form-data"]

    def named(name):
        return [p for p in parts if p.get_param("name", header="content-disposition") == name]

    images, modes = named("image"), named("mode")
    if len(images) != 1:
        raise HTTPException(status_code=400, detail="Send exactly one image in the image field.")
    image_bytes = images[0].get_payload(decode=True) or b""
    if not image_bytes:
        raise HTTPException(status_code=400, detail="The uploaded image is empty.")
    mode = modes[0].get_payload(decode=True).decode("utf-8", "replace").strip() if len(modes) == 1 else None
    if mode not in MODES:
        raise HTTPException(status_code=422, detail="mode must be pharmacist or patient.")
    mime_type = images[0].get_content_type()
    if mime_type not in ALLOWED_IMAGE_TYPES:
        raise HTTPException(status_code=415, detail="Upload a JPEG, PNG, or WebP image.")
    return image_bytes, mime_type, MODES[mode]
