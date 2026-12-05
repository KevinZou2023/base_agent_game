import { SceneRoot } from '../components/SceneRoot'
import { Abs } from '../components/Abs'
import { SceneChrome } from '../components/SceneChrome'
import { useNav } from '../app/nav'
import { useGame } from '../app/GameState'
import { CRAFT_PATTERNS } from '../app/patterns'
import './DyeScene.css'

// 染坊-挑花纹2 — Figma node 76:1679. 挑花纹 → 写入 target_pattern（生图用）→ 去浸染.
export function DyePatternScene() {
  const { go } = useNav()
  const { patchPlayer } = useGame()

  const pick = (pattern: (typeof CRAFT_PATTERNS)[number]) => {
    patchPlayer({
      target_pattern: pattern.name,
      target_pattern_id: pattern.id,
      pattern_image_url: pattern.referenceImageUrl ?? null,
    })
    go('dyeWait')
  }

  return (
    <SceneRoot paper paperColor="#EFE9D9">
      <Abs x={97} y={1019} w={655} h={620} className="dye-swatch-wrap">
        <img className="dye-swatch" src="/art/pattern-cloud.png" alt="当前花纹" />
      </Abs>

      <Abs x={758} y={1018} w={2025} h={90} className="dye-strip-tip">
        挑一个花纹 · 决定成品纹样
      </Abs>

      <Abs x={758} y={1141} w={2025} h={483} className="dye-strip">
        {CRAFT_PATTERNS.map((pattern) => (
          <button key={pattern.id} className="dye-strip-slot" onClick={() => pick(pattern)}>
            <img src={pattern.imageUrl} alt={pattern.name} />
            <span className="dye-strip-name">{pattern.name}</span>
          </button>
        ))}
      </Abs>

      <SceneChrome back="map" />
    </SceneRoot>
  )
}
