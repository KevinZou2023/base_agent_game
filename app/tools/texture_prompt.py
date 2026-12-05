"""texture_prompt_tool — turn Xiangyunsha parameters into a Wanxiang-friendly prompt.

We force three things in every prompt:
  1) Lock the style as Xiangyunsha (黑亮面 + 红褐底色 + 丝绸纹理)
  2) Encode the *outcome* implied by parameters (which the rule engine just judged)
  3) Discourage off-style outputs (cartoon, neon, plastic, western dye)
"""

from __future__ import annotations

from dataclasses import dataclass

from app.data.rules import evaluate
from app.data.schemas import RuleCheckResult, XiangyunshaParameters


@dataclass(frozen=True)
class TexturePromptResult:
    prompt: str
    negative_prompt: str
    style_tags: list[str]
    quality_hint: str   # 'high' / 'medium' / 'low' (based on rule severity)


# Hard-locked style descriptors that must appear in every prompt.
STYLE_LOCK_CN = (
    "中国非遗香云纱真丝面料质感，"
    "正面具有自然黑亮光泽，背面为饱满的红褐底色，"
    "可见细腻的丝绸经纬纹理与轻微氧化纹路"
)

NEGATIVE_PROMPT = (
    "cartoon, anime, 3D render, plastic, neon color, western dye, "
    "random pattern, low resolution, blurry textile, extra text, watermark, "
    "folded cloth, crumpled fabric, draped fabric, garment, product photo, "
    "perspective object, hard shadow, background scene, floating fabric, "
    "印花贴纸, 数码印染感, 化纤布料, 油画质感, 卡通, 失真, 文字, 水印, "
    "褶皱布块, 立体布料照片, 服装, 衣服, 背景场景, 强投影"
)

PATTERN_DESCRIPTIONS = {
    "cloud": "祥云纹，云头圆润、云脚舒展，纹样节奏疏密有致",
    "bamboo": "竹纹，两组挺拔竹节位于画面中部，竹叶向左右舒展，留白充足，纹样清瘦有节气",
    "mountain": "山水纹，方形主构图内有层叠山形与弯曲水势，黑亮面面积较大，山水轮廓要稳重清楚",
    "floral": "花卉纹，花瓣和枝叶清晰，纹样柔和自然",
    "geometric": "几何纹，横向对称回纹结构，中间方形核心，两侧卷曲回环，边线干净、节奏稳定",
    "longevity": "福寿纹，回环结构清晰，寓意福寿绵长",
    "dragon_phoenix": "龙凤纹，主纹气势完整，线条有传统礼服纹样秩序",
    "lotus": "缠枝莲纹，藤蔓连续、花叶相生，边线柔和",
    "wave_cliff": "海水江崖纹，水浪层叠、山崖稳重，具有传统吉祥纹样结构",
}


def _color_phrase(params: XiangyunshaParameters, risks: list[str]) -> str:
    """Translate dye + sun params into a visual color description."""

    # This teaching build treats four dye-dry cycles as the complete baseline.
    base_strength = params.shuliang_concentration * (params.dye_cycles / 4.0) * (params.sun_total_days / 3.0)

    if "base_color_too_light" in risks or "shuliang_too_weak" in risks or base_strength < 0.4:
        return "底色偏浅、红褐不饱满，整体显得欠成熟"
    if "shuliang_too_strong" in risks or "dye_cycles_excessive" in risks or base_strength > 1.3:
        return "底色深沉饱满，红褐厚重，氧化层次丰富"
    return "底色匀称，红褐适中偏暖，层次自然"


def _gloss_phrase(params: XiangyunshaParameters, risks: list[str]) -> str:
    """Translate 过乌 params into a black-glossy-face description."""

    if "wu_missing" in risks:
        return "黑亮面没有形成，只有红褐底色和很弱的暗纹"
    if "wu_before_dye" in risks:
        return "黑亮面几乎未形成，仅在表面有零散黑灰斑块"
    if "wu_uneven" in risks:
        return "黑亮面出现可见花斑，深浅不一"
    if "wu_mud_too_thick" in risks:
        return "黑亮纹样局部糊成厚块，边缘不够清爽"
    if "wu_too_long" in risks:
        return "黑亮面发灰、缺乏光泽，丝绸质感变硬"
    if "wu_too_short" in risks or "wu_apply_too_few" in risks or "gloss_insufficient" in risks:
        return "黑亮面较弱，光泽度有限"
    if "wu_apply_excessive" in risks:
        return "黑亮面厚重发硬，丝绸悬垂感降低"
    return "黑亮面均匀油亮，犹如薄漆覆面"


def _wash_phrase(params: XiangyunshaParameters, risks: list[str]) -> str:
    if "wash_before_wu" in risks:
        return "水洗后只有浮色被洗淡，黑亮面没有稳定成型"
    if "wash_temp_too_high" in risks:
        return "水洗后光泽明显流失"
    if "wash_temp_too_low" in risks:
        return "浮泥清洗不够干净，局部残留灰斑"
    if "air_dry_insufficient" in risks:
        return "成品手感略潮"
    return "光泽稳定、手感干爽"


def _parameter_rule_lines(params: XiangyunshaParameters, risks: list[str]) -> list[str]:
    """Summarize how the current craft parameters should change the image."""

    lines: list[str] = []

    if params.dye_cycles < 4:
        lines.append("浸染未满 4 次：红褐底色要偏浅，黑亮纹样的反应基础不足")
    elif params.dye_cycles > 6:
        lines.append("浸染过多：红褐底色偏闷厚，布面质感略硬")
    else:
        lines.append("浸染达到 4 次：允许形成稳定红褐底色，纹样可以清楚显现")

    if params.shuliang_concentration < 0.3:
        lines.append("薯莨浓度低：底色淡、织纹显得干，整体成熟度下降")
    elif params.shuliang_concentration > 0.7:
        lines.append("薯莨浓度高：底色更厚重，红褐层次加深，但不要变成纯黑")
    else:
        lines.append("薯莨浓度适中：底色温润，红褐层次自然")

    if params.dye_water_temp > 50:
        lines.append("染液水温过高：底色略显闷灰，局部吸色不稳")
    elif params.dye_water_temp < 15:
        lines.append("染液水温偏低：吸色慢，红褐底色略淡")
    else:
        lines.append("染液水温合适：底色均匀，不出现突兀色块")

    if params.sun_hours < 4 or params.sun_total_days < 2:
        lines.append("晾晒不足：红褐氧化不充分，底色稳定感弱")
    elif params.sun_hours > 8:
        lines.append("单次暴晒过久：底色可略焦暗，丝绸柔和度下降")
    elif params.sun_hours >= 6 and params.sun_total_days >= 3:
        lines.append("晾晒充分：红褐底色稳定，织纹和氧化层次更清楚")
    else:
        lines.append("晾晒一般：保留轻微不均匀的氧化层次")

    if "wu_missing" in risks:
        lines.append("未过乌：不要生成完整黑亮面，只保留红褐底色和极弱暗纹")
    elif "wu_before_dye" in risks:
        lines.append("过乌早于足量浸染：黑亮面不能完整生成，只能有零散黑灰痕迹")
    elif "wu_uneven" in risks:
        lines.append("过乌泥太薄：黑亮区域深浅不一，边缘可有花斑")
    elif "wu_mud_too_thick" in risks:
        lines.append("过乌泥太厚：纹样边缘糊、黑色区域偏闷厚")
    elif "wu_too_long" in risks:
        lines.append("过乌等待过长：黑亮面转灰，光泽降低，布面偏硬")
    elif "wu_too_short" in risks or "wu_apply_too_few" in risks or "gloss_insufficient" in risks:
        lines.append("过乌等待或泥厚不足：黑亮面偏弱，纹样颜色偏浅")
    elif "wu_apply_excessive" in risks:
        lines.append("过乌涂抹过量：黑亮区域厚重发闷，悬垂感下降")
    else:
        lines.append("过乌参数稳定：黑亮纹样均匀油润，和红褐底色形成传统香云纱对比")

    if "wash_before_wu" in risks:
        lines.append("未过乌先水洗：黑亮面不应稳定出现，底色也可被洗淡")
    elif params.wash_water_temp > 35:
        lines.append("水洗水温过高：降低黑亮面光泽，边缘可轻微褪色")
    elif params.wash_water_temp < 10:
        lines.append("水洗水温太低：浮泥残留，局部有灰斑")
    else:
        lines.append("水洗水温合适：保留黑亮面，不破坏纹样边缘")

    if params.air_dry_hours < 4:
        lines.append("最终晾干不足：成品质感略潮，光泽不够干净")

    return lines


def _quality_hint(rule_result: RuleCheckResult) -> str:
    if rule_result.overall_severity.value == "high":
        return "low"
    if rule_result.overall_severity.value == "medium":
        return "medium"
    return "high"


def build_texture_prompt(
    parameters: XiangyunshaParameters,
    task_theme: str | None = None,
    target_pattern: str | None = None,
    target_pattern_id: str | None = None,
    has_pattern_reference: bool = False,
) -> TexturePromptResult:
    """Compose a Tongyi Wanxiang prompt + negative prompt from parameters.

    The prompt encodes *the visual outcome implied by the current parameters*,
    not just the player's intent. So if they got the parameters wrong, the AI
    will (correctly) produce a visually flawed piece.
    """

    rule_result = evaluate(parameters)
    risk_tags = [r.risk_tag for r in rule_result.risks]

    color_part = _color_phrase(parameters, risk_tags)
    gloss_part = _gloss_phrase(parameters, risk_tags)
    wash_part = _wash_phrase(parameters, risk_tags)
    parameter_part = (
        "工艺参数："
        f"薯莨浓度 {parameters.shuliang_concentration:.2f}，"
        f"浸染次数 {parameters.dye_cycles} 次，"
        f"染液温度 {parameters.dye_water_temp:.0f}°C，"
        f"单次日晒 {parameters.sun_hours:.1f} 小时，"
        f"累计日晒 {parameters.sun_total_days} 天，"
        f"过乌泥厚 {parameters.wu_mud_thickness:.2f}，"
        f"过乌等待 {parameters.wu_duration_minutes:.0f} 分钟，"
        f"过乌涂抹 {parameters.wu_apply_count} 次，"
        f"水洗温度 {parameters.wash_water_temp:.0f}°C。"
    )

    theme_part = ""
    if task_theme:
        theme_part = f"，主题：{task_theme}"
    pattern_part = ""
    if target_pattern:
        pattern_desc = PATTERN_DESCRIPTIONS.get(target_pattern_id or "", target_pattern)
        reference_note = (
            "，输入参考图只是工坊模具的黑白结构引导图；只参考纹样题材、主要轮廓和疏密节奏，"
            "不要复制参考图的像素、底色、织纹噪点、精确位置或完全相同的构图"
            if has_pattern_reference
            else ""
        )
        pattern_part = f"，纹样取向：{target_pattern}（{pattern_desc}{reference_note}）"
    reference_part = (
        "参考图使用规则：把输入图当作模具结构参考，而不是最终成品样本；"
        "保留纹样类别和核心识别特征，但允许 35% 到 55% 的自然再设计，"
        "可以改变主纹位置、大小、边缘细节和局部疏密，让每次生成不是参考图的复印。"
        "颜色、材质、底色深浅、黑亮面强弱、纹样边缘稳定度、织纹粗细和氧化斑驳必须由工艺参数决定。"
        if has_pattern_reference
        else "无参考图时，以文字纹样描述生成传统香云纱贴图，但仍保持可铺展的材质图。"
    )
    visual_rules = "参数视觉规则：" + "；".join(_parameter_rule_lines(parameters, risk_tags)) + "。"

    prompt = (
        STYLE_LOCK_CN
        + theme_part
        + pattern_part
        + f"。{parameter_part}"
        + visual_rules
        + f"这些参数对应的视觉结果：{color_part}；{gloss_part}；{wash_part}。"
        + reference_part
        + "必须忠实表现这些工艺参数带来的差异：参数不足时保留偏浅、发灰、光泽不足或纹样不稳等缺陷，"
        "不要自动美化成完美香云纱。"
        "输出必须是用于 3D 模型贴图的正交平铺材质图：整张画面都是面料表面，"
        "没有背景、没有折叠成团的布块、没有透视摆拍、没有服装版型、没有强投影。"
        "纹样要自然融入香云纱材质，不要像贴上去的现代数码印花。"
        "不要直接复制输入参考图，不要生成与参考图完全相同的布局、边框、噪点或局部纹理。"
        "强调真丝的天然经纬纹理、氧化纹路和可重复铺展的纹样结构，"
        "光线为均匀自然散射光，避免强反光与塑料感。"
    )

    style_tags = [
        "xiangyunsha",
        "black_glossy_surface",
        "red_brown_base",
        "silk_grain_texture",
        "traditional_chinese_craft",
    ]
    # Add risk-derived visual tags so caller can store them on the artwork record
    for tag in risk_tags:
        style_tags.append(f"risk_{tag}")
    if target_pattern:
        style_tags.append(f"pattern_{target_pattern}")
    if target_pattern_id:
        style_tags.append(f"pattern_id_{target_pattern_id}")
    if has_pattern_reference:
        style_tags.append("pattern_reference_image")

    return TexturePromptResult(
        prompt=prompt,
        negative_prompt=NEGATIVE_PROMPT,
        style_tags=style_tags,
        quality_hint=_quality_hint(rule_result),
    )


__all__ = ["TexturePromptResult", "build_texture_prompt"]
