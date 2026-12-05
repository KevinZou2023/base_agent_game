"""香云纱工艺规则矩阵 (Xiangyunsha craft rule engine).

每条规则把可观测的玩家参数组合映射到风险标签 + 原因 + 修正建议。
规则纯 Python 计算，不依赖 LLM —— Agent 只在生成口语化反馈时调用 LLM。

新增规则只需要在 RULES 列表里加一个 Rule(...) 即可，无需改其他地方。
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Callable

from .schemas import (
    RiskFinding,
    RiskSeverity,
    RuleCheckResult,
    XiangyunshaParameters,
)


# ---------------------------------------------------------------------------
# Rule dataclass
# ---------------------------------------------------------------------------


@dataclass(frozen=True)
class Rule:
    """A single deterministic check over XiangyunshaParameters."""

    rule_id: str
    risk_tag: str
    condition: Callable[[XiangyunshaParameters], bool]
    cause: str
    correction: str
    severity: RiskSeverity = RiskSeverity.MEDIUM


# ---------------------------------------------------------------------------
# Rules (8–12 core rules covering the main failure modes of Xiangyunsha)
# ---------------------------------------------------------------------------


RULES: list[Rule] = [
    # ----- 薯莨浸染 (shuliang dyeing) -----
    Rule("R001", "base_color_too_light", lambda p: p.shuliang_concentration < 0.3 and p.sun_hours < 4, "薯莨汁浓度不足，且单次日晒时长不够，底色无法充分氧化为红褐色", "将薯莨汁浓度提高到 0.5 以上，或延长单次日晒至 6 小时以上", RiskSeverity.MEDIUM),
    Rule("R002", "dye_cycles_insufficient", lambda p: p.dye_cycles < 4, "薯莨浸染次数过少，单宁未在丝绸上充分沉积", "完成 4 次浸染和染晒循环，让底色由浅及深逐层叠加", RiskSeverity.HIGH),
    Rule("R003", "shuliang_too_weak", lambda p: p.shuliang_concentration < 0.3, "薯莨汁浓度偏低，丝绸吃进去的单宁不够，后面底色和黑亮面都会发虚", "把薯莨浓度调到 0.4–0.7，教学工坊里用 0.5 最稳", RiskSeverity.MEDIUM),
    Rule("R004", "shuliang_too_strong", lambda p: p.shuliang_concentration > 0.75, "薯莨汁太浓，布面容易发闷发硬，红褐底色会厚得不透气", "把浓度降到 0.5 左右，宁可多做染晒循环，不要一次下得太猛", RiskSeverity.LOW),
    Rule("R005", "dye_cycles_excessive", lambda p: p.dye_cycles > 6, "浸染次数过多，薯莨沉积过厚，布面会暗沉发硬，后面过乌也容易发灰", "教学任务只要求 4 次浸染，做到 4 次后就该进入晒莨和过乌", RiskSeverity.LOW),
    Rule("R006", "dye_temp_too_high", lambda p: p.dye_water_temp > 50.0, "染液温度过高，薯莨中的单宁分子结构受损，沉积效率下降", "将染液水温控制在 25–35°C 之间，常温浸染最稳定", RiskSeverity.MEDIUM),
    Rule("R007", "dye_temp_too_low", lambda p: p.dye_water_temp < 15.0, "染液温度过低，单宁活性不足，吸色速度过慢", "略微提高水温到 25°C 左右，但不要超过 35°C", RiskSeverity.LOW),

    # ----- 晒莨 (sun-drying cycles) -----
    Rule("R008", "sun_dry_insufficient", lambda p: p.sun_total_days < 2, "累计晒莨天数不足，薯莨在丝绸上未完成多轮氧化", "至少进行 3 天循环染晒，让红褐底色稳定沉积", RiskSeverity.MEDIUM),
    Rule("R009", "single_sun_too_short", lambda p: p.sun_hours < 4.0, "单次晾晒时间偏短，薯莨氧化不透，布面会湿闷、底色不稳", "每次晾晒控制在 4–8 小时，教学里选 6 小时比较稳", RiskSeverity.MEDIUM),
    Rule("R010", "single_sun_too_long", lambda p: p.sun_hours > 8.0, "单次暴晒太久，丝纤维容易干硬，底色会显得焦暗不柔和", "一次晒到 6–8 小时就收，靠多轮染晒叠色，不靠一口气暴晒", RiskSeverity.LOW),

    # ----- 过乌 (the wu / mud-iron reaction) -----
    Rule("R011", "wu_missing", lambda p: p.dye_cycles >= 4 and p.wu_apply_count <= 0, "浸染已经够了但还没有过乌，铁单宁反应没有发生，黑亮面不会形成", "把布放到过乌工位，用泥浆均匀涂抹 2–4 次，再等待 60–90 分钟", RiskSeverity.HIGH),
    Rule("R012", "wu_before_dye", lambda p: p.dye_cycles < 4 and p.wu_apply_count > 0, "未完成基础浸染就开始过乌，丝绸单宁不足，无法与河泥铁离子反应出黑亮面", "先把薯莨浸染做满 4 次，再进入过乌工序", RiskSeverity.HIGH),
    Rule("R013", "wu_apply_too_few", lambda p: p.wu_apply_count == 1 and p.wu_mud_thickness <= 0.5, "过乌只涂一遍，泥层覆盖不够，纹样边缘容易发浅、发虚", "按模具分 2–4 次薄而均匀地涂，让黑亮纹样吃得住", RiskSeverity.MEDIUM),
    Rule("R014", "wu_uneven", lambda p: p.wu_apply_count > 0 and p.wu_mud_thickness < 0.3, "过乌泥浆涂抹太薄，铁单宁反应不均匀，会出现花斑", "泥浆厚度至少 0.5，且单方向均匀涂抹一遍", RiskSeverity.HIGH),
    Rule("R015", "wu_mud_too_thick", lambda p: p.wu_mud_thickness > 0.85, "泥浆堆得太厚，布面透气差，纹样容易糊成一片，手感也会发硬", "泥厚控制在 0.5 左右，宁可多次均匀涂，不要一次堆太厚", RiskSeverity.MEDIUM),
    Rule("R016", "wu_too_short", lambda p: 0 < p.wu_duration_minutes < 30.0, "过乌停留时间过短，铁单宁反应不充分，黑亮面发不出来", "过乌停留时间至少 60 分钟，标准范围 60–90 分钟", RiskSeverity.MEDIUM),
    Rule("R017", "wu_too_long", lambda p: p.wu_duration_minutes > 120.0, "过乌时间过长，铁离子过量反应，黑亮面发灰、丝绸纤维变脆", "过乌时间控制在 60–90 分钟，最长不超过 120 分钟", RiskSeverity.MEDIUM),
    Rule("R018", "gloss_insufficient", lambda p: p.wu_apply_count > 0 and p.wu_mud_thickness < 0.4 and p.wu_duration_minutes < 60.0, "过乌泥薄且停留时间不足，黑亮面光泽起不来", "涂抹厚度至少 0.5，停留 60 分钟以上，可重复涂抹 2–3 次", RiskSeverity.HIGH),
    Rule("R019", "wu_apply_excessive", lambda p: p.wu_apply_count > 5 and p.wu_mud_thickness > 0.7, "过乌涂抹次数过多且每次太厚，布料发硬、影响触感和悬垂感", "涂抹次数控制在 2–4 次，单次厚度 0.5 左右即可", RiskSeverity.LOW),

    # ----- 水洗 + 晾晒 -----
    Rule("R020", "wash_before_wu", lambda p: p.dye_cycles >= 4 and p.wu_apply_count <= 0 and p.wu_duration_minutes <= 0 and p.wash_water_temp > 0, "布还没过乌就去水洗，只能洗掉表面浮色，洗不出香云纱的黑亮面", "先完成过乌反应，再用常温水轻洗浮泥", RiskSeverity.HIGH),
    Rule("R021", "wash_temp_too_high", lambda p: p.wash_water_temp > 35.0, "水洗温度过高，已成型的黑亮面会脱落，光泽流失", "使用常温或冷水水洗，水温控制在 30°C 以下", RiskSeverity.MEDIUM),
    Rule("R022", "wash_temp_too_low", lambda p: p.wash_water_temp < 10.0, "水洗水温太低，浮泥不容易洗净，布面会残留泥腥和灰斑", "用 15–25°C 的清水轻洗，既能洗净浮泥，也不伤黑亮面", RiskSeverity.LOW),
    Rule("R023", "air_dry_insufficient", lambda p: p.air_dry_hours < 4.0, "晾晒时间不足，残留水分会影响后续工序的稳定性", "晾晒至少 6 小时，最好选择通风背阴处自然晾干", RiskSeverity.LOW),
    Rule("R024", "air_dry_excessive", lambda p: p.air_dry_hours > 24.0, "最后晾得太久，布面会过干发涩，黑亮面的柔和光泽会变钝", "成品晾到干爽即可，通常 6–12 小时合适，不必拖到隔天很久", RiskSeverity.LOW),
]


# ---------------------------------------------------------------------------
# Public API
# ---------------------------------------------------------------------------


SEVERITY_RANK = {
    RiskSeverity.LOW: 1,
    RiskSeverity.MEDIUM: 2,
    RiskSeverity.HIGH: 3,
}


def evaluate(parameters: XiangyunshaParameters) -> RuleCheckResult:
    """Run all rules against the given parameters and aggregate results."""

    findings: list[RiskFinding] = []
    for rule in RULES:
        try:
            if rule.condition(parameters):
                findings.append(
                    RiskFinding(
                        risk_tag=rule.risk_tag,
                        cause=rule.cause,
                        correction=rule.correction,
                        severity=rule.severity,
                        rule_id=rule.rule_id,
                    )
                )
        except Exception:
            # A bad rule should never crash the evaluator
            continue

    if not findings:
        return RuleCheckResult(risks=[], overall_severity=RiskSeverity.LOW, passed=True)

    overall = max(findings, key=lambda f: SEVERITY_RANK[f.severity]).severity
    return RuleCheckResult(
        risks=findings,
        overall_severity=overall,
        passed=overall == RiskSeverity.LOW,
    )


def get_rule(rule_id: str) -> Rule | None:
    for r in RULES:
        if r.rule_id == rule_id:
            return r
    return None


__all__ = ["Rule", "RULES", "evaluate", "get_rule"]
