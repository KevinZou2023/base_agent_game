"""image_generation_tool — call 通义万相 (DashScope ImageSynthesis) to render the artwork."""

from __future__ import annotations

import time
import base64
from dataclasses import dataclass
from mimetypes import guess_type
from pathlib import Path
from typing import Any

import dashscope
import httpx
from dashscope import ImageSynthesis
from tenacity import retry, stop_after_attempt, wait_exponential

from app.config import settings
from app.utils.logger import logger


@dataclass(frozen=True)
class ImageGenerationResult:
    image_url: str
    model: str
    request_id: str | None
    prompt_used: str
    raw_meta: dict[str, Any]
    seed: int | None = None
    pattern_image_url: str | None = None
    status: str = "done"


class ImageGenerationError(RuntimeError):
    pass


_TURBO_SIZE = "1024*1024"  # the wanx-v1/v2 model accepts 1024*1024, 720*1280, etc.
_MULTIMODAL_ENDPOINT = "https://dashscope.aliyuncs.com/api/v1/services/aigc/multimodal-generation/generation"
_REFERENCE_MODEL = "wan2.6-image"


@retry(
    wait=wait_exponential(multiplier=1, min=2, max=15),
    stop=stop_after_attempt(2),
    reraise=True,
)
def _call_image_synthesis(
    prompt: str,
    negative_prompt: str,
    model: str,
    n: int,
    size: str,
    seed: int | None,
):
    """Single attempt at the synchronous DashScope ImageSynthesis call.

    Some Wanxiang models (e.g. wanx-v1) accept the sync API and will block for
    up to ~60 seconds. tenacity wraps the call so we get 2 attempts max.
    """
    kwargs = {
        "api_key": settings.dashscope_api_key,
        "model": model,
        "prompt": prompt,
        "negative_prompt": negative_prompt,
        "n": n,
        "size": size,
    }
    if seed is not None:
        kwargs["seed"] = seed
    try:
        return ImageSynthesis.call(**kwargs)
    except TypeError:
        kwargs.pop("seed", None)
        return ImageSynthesis.call(**kwargs)


def _resolve_local_image(path_or_url: str) -> Path | None:
    if path_or_url.startswith(("http://", "https://", "data:")):
        return None
    relative = Path(*path_or_url.lstrip("/").split("/"))
    candidates = [
        settings.project_root / "frontend" / "public" / relative,
        settings.project_root / "frontend" / "dist" / relative,
        settings.project_root / "dist" / relative,
        settings.project_root / relative,
    ]
    for candidate in candidates:
        if candidate.exists() and candidate.is_file():
            return candidate
    return None


def _image_input_value(path_or_url: str) -> str:
    if path_or_url.startswith(("http://", "https://", "data:")):
        return path_or_url
    local = _resolve_local_image(path_or_url)
    if local is None:
        raise ImageGenerationError(f"pattern image not found: {path_or_url}")
    mime = guess_type(local.name)[0] or "image/png"
    data = base64.b64encode(local.read_bytes()).decode("ascii")
    return f"data:{mime};base64,{data}"


def _extract_image_url(value: Any) -> str | None:
    if isinstance(value, dict):
        url = value.get("url") or value.get("image") or value.get("image_url")
        if isinstance(url, str) and url.startswith(("http://", "https://")):
            return url
        for child in value.values():
            found = _extract_image_url(child)
            if found:
                return found
    if isinstance(value, list):
        for child in value:
            found = _extract_image_url(child)
            if found:
                return found
    return None


@retry(
    wait=wait_exponential(multiplier=1, min=2, max=15),
    stop=stop_after_attempt(2),
    reraise=True,
)
def _call_reference_generation(
    prompt: str,
    pattern_image_url: str,
    model: str,
    n: int,
    size: str,
    seed: int | None,
) -> dict[str, Any]:
    image_value = _image_input_value(pattern_image_url)
    payload: dict[str, Any] = {
        "model": model,
        "input": {
            "messages": [
                {
                    "role": "user",
                    "content": [
                        {"text": prompt},
                        {"image": image_value},
                    ],
                }
            ]
        },
        "parameters": {
            "prompt_extend": False,
            "watermark": False,
            "n": n,
            "enable_interleave": False,
            "size": "1K" if size == _TURBO_SIZE else size,
        },
    }
    if seed is not None:
        payload["parameters"]["seed"] = seed

    with httpx.Client(timeout=90) as client:
        resp = client.post(
            _MULTIMODAL_ENDPOINT,
            headers={
                "Authorization": f"Bearer {settings.dashscope_api_key}",
                "Content-Type": "application/json",
            },
            json=payload,
        )
    if resp.status_code != 200:
        raise ImageGenerationError(f"DashScope reference image gen failed: HTTP {resp.status_code} {resp.text[:300]}")
    data = resp.json()
    image_url = _extract_image_url(data)
    if not image_url:
        raise ImageGenerationError(f"reference image gen returned no image URL: {data}")
    data["_extracted_image_url"] = image_url
    return data


def generate_image(
    prompt: str,
    *,
    negative_prompt: str = "",
    model: str | None = None,
    n: int = 1,
    size: str = _TURBO_SIZE,
    seed: int | None = None,
    pattern_image_url: str | None = None,
) -> ImageGenerationResult:
    """Generate one or more images via 通义万相. Returns the first one."""

    chosen_model = model or settings.image_model
    if not settings.dashscope_api_key:
        raise ImageGenerationError("DASHSCOPE_API_KEY is not set")

    if pattern_image_url:
        reference_model = chosen_model if chosen_model.startswith("wan2.") else _REFERENCE_MODEL
        logger.info(
            "Calling 通义万相 reference model={} n={} size={} seed={} prompt_len={}",
            reference_model,
            n,
            size,
            seed,
            len(prompt),
        )
        try:
            start = time.time()
            data = _call_reference_generation(prompt, pattern_image_url, reference_model, n, size, seed)
            elapsed = time.time() - start
            first_url = data["_extracted_image_url"]
            logger.info("通义万相 reference ok in {:.1f}s → {}", elapsed, first_url[:80])
            return ImageGenerationResult(
                image_url=first_url,
                model=reference_model,
                request_id=data.get("request_id"),
                prompt_used=prompt,
                seed=seed,
                pattern_image_url=pattern_image_url,
                raw_meta={
                    "elapsed_seconds": round(elapsed, 2),
                    "mode": "image_reference",
                    "response": data,
                },
            )
        except Exception as e:
            logger.warning("Reference image generation failed, falling back to text-only: {}", e)

    logger.info(
        "Calling 通义万相 model={} n={} size={} seed={} prompt_len={}",
        chosen_model,
        n,
        size,
        seed,
        len(prompt),
    )
    start = time.time()
    resp = _call_image_synthesis(prompt, negative_prompt, chosen_model, n, size, seed)
    elapsed = time.time() - start

    if resp.status_code != 200:
        logger.error(
            "Image generation failed: status={} code={} msg={}",
            resp.status_code,
            getattr(resp, "code", "?"),
            getattr(resp, "message", "?"),
        )
        raise ImageGenerationError(
            f"DashScope image gen failed: {getattr(resp, 'message', resp.status_code)}"
        )

    output = resp.output or {}
    results = output.get("results") or []
    if not results:
        raise ImageGenerationError(f"Image gen returned no results: {output}")

    first_url = results[0].get("url")
    if not first_url:
        raise ImageGenerationError(f"Image gen result missing URL: {results[0]}")

    logger.info("通义万相 ok in {:.1f}s → {}", elapsed, first_url[:80])

    return ImageGenerationResult(
        image_url=first_url,
        model=chosen_model,
        request_id=getattr(resp, "request_id", None),
        prompt_used=prompt,
        seed=seed,
        pattern_image_url=pattern_image_url,
        raw_meta={
            "elapsed_seconds": round(elapsed, 2),
            "result_count": len(results),
            "mode": "text_only",
            "usage": getattr(resp, "usage", None),
        },
    )


__all__ = ["ImageGenerationResult", "ImageGenerationError", "generate_image"]
