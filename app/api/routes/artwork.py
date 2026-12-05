"""POST /api/v1/artwork/generate — generate Xiangyunsha texture artwork."""

from __future__ import annotations

import json
import hashlib
import uuid
from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.api.deps import get_db
from app.data.rules import evaluate
from app.data.schemas import ArtworkGenerateRequest, ArtworkGenerateResponse
from app.storage.db import Artwork, User
from app.storage.file_store import save_remote_image
from app.tools.image_generation import ImageGenerationError, generate_image
from app.tools.texture_prompt import build_texture_prompt
from app.utils.logger import logger


router = APIRouter(prefix="/api/v1/artwork", tags=["artwork"])


def _stable_seed(body: ArtworkGenerateRequest) -> int:
    if body.generation_seed is not None:
        return body.generation_seed
    payload = {
        "player_id": body.player_id,
        "parameters": body.parameters.model_dump(),
        "target_pattern": body.target_pattern,
        "target_pattern_id": body.target_pattern_id,
    }
    digest = hashlib.sha256(json.dumps(payload, sort_keys=True, ensure_ascii=False).encode("utf-8")).hexdigest()
    return int(digest[:8], 16) % 2_147_483_647


@router.post(
    "/generate",
    response_model=ArtworkGenerateResponse,
    summary="触发 AI 生成作品贴图",
    description=(
        "根据玩家参数构造通义万相 prompt，生成扎染风格贴图，下载到本地后返回静态 URL。"
        "贴图反映**参数对应的实际工艺效果**（参数错误时生成的贴图也会有相应缺陷）。"
        "调用耗时约 30–60 秒。"
    ),
)
def generate_artwork(
    body: ArtworkGenerateRequest,
    db: Session = Depends(get_db),
) -> ArtworkGenerateResponse:
    # ---- 1) Resolve user (auto-create if missing) ----
    db_available = True
    try:
        user = db.get(User, body.player_id)
        if user is None:
            user = User(player_id=body.player_id)
            db.add(user)
            db.flush()
    except SQLAlchemyError as e:
        db.rollback()
        db_available = False
        logger.warning("Artwork DB unavailable; continue without persistence: {}", e)

    # ---- 2) Run rule check so we capture risk_tags at generation time ----
    rule_result = evaluate(body.parameters)

    # ---- 3) Build prompt ----
    prompt_result = build_texture_prompt(
        body.parameters,
        task_theme=body.task_theme,
        target_pattern=body.target_pattern,
        target_pattern_id=body.target_pattern_id,
        has_pattern_reference=bool(body.pattern_image_url),
    )
    seed = _stable_seed(body)

    # ---- 4) Persist the pending artwork row first (so failures still leave a record) ----
    artwork_id = f"art_{uuid.uuid4().hex[:10]}"
    artwork: Artwork | None = None
    if db_available:
        try:
            artwork = Artwork(
                artwork_id=artwork_id,
                player_id=body.player_id,
                task_theme=body.task_theme,
                parameters_json=body.parameters.model_dump(),
                prompt_used=prompt_result.prompt,
                status="pending",
            )
            db.add(artwork)
            db.commit()
        except SQLAlchemyError as e:
            db.rollback()
            db_available = False
            artwork = None
            logger.warning("Artwork pending row skipped; DB unavailable: {}", e)

    # ---- 5) Call 通义万相 + download ----
    try:
        gen = generate_image(
            prompt=prompt_result.prompt,
            negative_prompt=prompt_result.negative_prompt,
            seed=seed,
            pattern_image_url=body.pattern_image_url,
        )
        stored = save_remote_image(artwork_id, gen.image_url)
    except ImageGenerationError as e:
        if db_available and artwork is not None:
            try:
                artwork.status = "failed"
                db.commit()
            except SQLAlchemyError:
                db.rollback()
        raise HTTPException(status_code=502, detail=f"image generation failed: {e}")
    except Exception as e:
        if db_available and artwork is not None:
            try:
                artwork.status = "failed"
                db.commit()
            except SQLAlchemyError:
                db.rollback()
        logger.exception("Artwork generation crashed: {}", e)
        raise HTTPException(status_code=500, detail=f"artwork pipeline error: {e}")

    # ---- 6) Update artwork with final URL ----
    created_at = datetime.utcnow()
    if db_available and artwork is not None:
        try:
            artwork.image_path = str(stored.local_path)
            artwork.image_url = stored.static_url
            artwork.status = "done"
            db.commit()
            created_at = artwork.created_at or created_at
        except SQLAlchemyError as e:
            db.rollback()
            logger.warning("Artwork final row update skipped; DB unavailable: {}", e)

    return ArtworkGenerateResponse(
        artwork_id=artwork_id,
        image_url=stored.static_url,
        original_image_url=gen.image_url,
        prompt_used=prompt_result.prompt,
        negative_prompt=prompt_result.negative_prompt,
        style_tags=prompt_result.style_tags,
        quality_hint=prompt_result.quality_hint,
        model=gen.model,
        seed=seed,
        pattern_image_url=body.pattern_image_url,
        status="done",
        parameters=body.parameters,
        rule_check_passed=rule_result.passed,
        risk_tags=[r.risk_tag for r in rule_result.risks],
        created_at=created_at,
    )
