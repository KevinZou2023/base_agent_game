import { Suspense, useMemo, useState } from 'react'
import { Canvas } from '@react-three/fiber'
import { Center, ContactShadows, OrbitControls, useGLTF, useTexture } from '@react-three/drei'
import * as THREE from 'three'
import { useNav } from '../app/nav'
import { useGame } from '../app/GameState'
import { scoreTotal, type ScoringReport } from '../api/types'
import './Showcase3DScene.css'

type Dimension = {
  name: string
  value: number
  note: string
}

type MemoryStep = {
  label: string
  title: string
  body: string
}

type SampleCase = {
  id: 'one' | 'two'
  name: string
  modelUrl: string
  dimensions: Dimension[]
  mentor: string
  warning: string
  knowledge: string
  memory: MemoryStep[]
}

const CASES: SampleCase[] = [
  {
    id: 'one',
    name: '一号样品',
    modelUrl: '/models/chenggong.glb',
    dimensions: [
      { name: '工艺', value: 94, note: '等待时间充分，黑亮面稳定形成' },
      { name: '纹样', value: 92, note: '三朵祥云结构清楚，疏密自然' },
      { name: '色彩', value: 91, note: '正面乌黑油润，背面红褐层次明确' },
      { name: '文化', value: 95, note: '祥云寓意完整，贴合岭南非遗叙事' },
      { name: '进步', value: 90, note: '工艺参数控制成熟，可练更细纹样' },
    ],
    mentor:
      '一号样品火候稳，等待时间够，黑亮面有油润感，三朵祥云也立得住。下一步可以练更细的边线，让云脚更轻。',
    warning: '优势项 · 过乌等待充分 · 黑亮面油润度达标',
    knowledge:
      '一号样品显示：等待时间充分时，河泥与薯莨单宁反应更完整，布面由红褐转为乌黑亮泽，祥云纹样边缘也更稳定。',
    memory: [
      {
        label: '第一站',
        title: '我先去了老师傅家',
        body: '我问老师傅，香云纱为什么被叫作“软黄金”。师傅从薯莨、太阳和河泥慢慢说起。',
      },
      {
        label: '采料',
        title: '我去山里找薯莨',
        body: '这一步让我知道，红褐底色不是颜料随便涂上去的，而是薯莨汁一遍遍吃进布里。',
      },
      {
        label: '我问了',
        title: '“浸染少几遍行不行？”',
        body: '师傅说不急，香云纱靠的是层层叠色。旁边的小助手也提醒我：单宁吃得够，后面的过乌才有基础。',
      },
      {
        label: '动手',
        title: '我完成了浸染、晒莨和过乌',
        body: '这一轮我等得比较稳，翻面观察也及时。布面慢慢从红褐转出黑亮感的时候，工艺终于有点“活”起来了。',
      },
      {
        label: '被提醒',
        title: '过乌前我检查了三个点',
        body: '小助手提醒我看泥浆厚度、等待时间和翻面状态。这个提醒让我没有太早收布。',
      },
      {
        label: '记住了',
        title: '黑亮面不是直接染出来的',
        body: '我记住了：红褐底色靠薯莨反复浸染，黑亮面靠河泥里的铁和布上的单宁慢慢反应。',
      },
    ],
  },
  {
    id: 'two',
    name: '二号样品',
    modelUrl: '/models/shibai.glb',
    dimensions: [
      { name: '工艺', value: 72, note: '染色工序正常，问题集中在过乌等待' },
      { name: '纹样', value: 84, note: '花束结构清楚，但浅色削弱了层次' },
      { name: '色彩', value: 78, note: '染色没大问题，过乌不足让花色偏浅' },
      { name: '文化', value: 80, note: '题材完整，但黑亮面还没形成非遗质感' },
      { name: '进步', value: 78, note: '染色控制有进步，下次重点补足过乌时长' },
    ],
    mentor:
      '这次香云纱前面的染色没有大问题，底色吃得住，说明染色工序是稳的。问题在过乌等待时间不够，泥和薯莨还没反应到位就收了，所以花的颜色显得偏浅，黑亮面也没完全起来。下次染色参数可以保留，重点把过乌时间等足。',
    warning: '风险项 · 染色工序正常 · 过乌等待不足 · 花色偏浅',
    knowledge:
      '二号样品显示：香云纱染色阶段基本正常，问题主要发生在过乌等待环节。等待时间不足会让河泥与薯莨单宁反应停在中段，导致花的颜色偏浅，黑亮油润感没有完全生成。',
    memory: [
      {
        label: '第一站',
        title: '我从老师傅家进了工坊',
        body: '这轮我想做出一束花的效果。师傅先让我记住：先把薯莨底色做好，再看过乌能不能把黑亮面带出来。',
      },
      {
        label: '采料',
        title: '我准备了薯莨和河泥',
        body: '采料时我才发现，河泥不是装饰材料，它会影响最后那层乌黑油亮的质感。',
      },
      {
        label: '我问了',
        title: '“为什么要反复浸染？”',
        body: '师傅说，薯莨汁要一层层吃进丝绸里。小助手在旁边补了一句：这是为了给后面的过乌留下反应基础。',
      },
      {
        label: '动手',
        title: '我完成了染色，但收布有点急',
        body: '前面的染色其实还算顺，底色也吃住了。问题出在过乌时，我等得不够久就收了布。',
      },
      {
        label: '被提醒',
        title: '小助手没有把问题怪到染色上',
        body: '它提醒我：这次不是染色坏了，而是过乌等待不够，所以花的颜色显得偏浅，黑亮面还没完全起来。',
      },
      {
        label: '记住了',
        title: '花色偏浅不一定是染色错了',
        body: '我这次学到：染色可以是对的，但过乌等不够，最后的花色还是会浅。下次要保留染色方法，把等待时间补足。',
      },
    ],
  },
]

function totalScore(sample: SampleCase): number {
  return Math.round(sample.dimensions.reduce((sum, item) => sum + item.value, 0) / sample.dimensions.length)
}

const SCORE_DIMENSIONS: Array<[keyof ScoringReport['scores'], string]> = [
  ['process_score', '工艺'],
  ['pattern_score', '纹样'],
  ['color_score', '色彩'],
  ['culture_score', '文化'],
  ['progress_score', '进步'],
]

function dimensionsFromScoring(report: ScoringReport): Dimension[] {
  return SCORE_DIMENSIONS.map(([key, name]) => {
    const deduction = report.deductions.find((d) => d.dimension.includes(name) || d.dimension === name)
    return {
      name,
      value: Math.round(report.scores[key]),
      note: deduction ? deduction.reason : '本轮参数表现稳定，符合香云纱工艺要求',
    }
  })
}

function RadarChart({ dimensions }: { dimensions: Dimension[] }) {
  const cx = 130
  const cy = 130
  const maxR = 96
  const axes = dimensions.map((item, i) => {
    const angle = -Math.PI / 2 + (Math.PI * 2 * i) / dimensions.length
    return {
      ...item,
      angle,
      x: cx + Math.cos(angle) * maxR,
      y: cy + Math.sin(angle) * maxR,
      px: cx + Math.cos(angle) * maxR * (item.value / 100),
      py: cy + Math.sin(angle) * maxR * (item.value / 100),
      lx: cx + Math.cos(angle) * (maxR + 24),
      ly: cy + Math.sin(angle) * (maxR + 24),
    }
  })
  const polygon = axes.map((item) => `${item.px},${item.py}`).join(' ')
  const rings = [0.25, 0.5, 0.75, 1].map((scale) =>
    axes.map((item) => `${cx + Math.cos(item.angle) * maxR * scale},${cy + Math.sin(item.angle) * maxR * scale}`).join(' '),
  )

  return (
    <div className="sample-radar">
      <svg viewBox="0 0 260 260" role="img" aria-label="五维评分雷达图">
        {rings.map((points, i) => (
          <polygon key={i} points={points} className="sample-radar-ring" />
        ))}
        {axes.map((item) => (
          <line key={`axis-${item.name}`} x1={cx} y1={cy} x2={item.x} y2={item.y} className="sample-radar-axis" />
        ))}
        <polygon points={polygon} className="sample-radar-fill" />
        <polygon points={polygon} className="sample-radar-line" />
        {axes.map((item) => (
          <g key={item.name}>
            <circle cx={item.px} cy={item.py} r="4" className="sample-radar-dot" />
            <text x={item.lx} y={item.ly} textAnchor={item.lx < cx - 8 ? 'end' : item.lx > cx + 8 ? 'start' : 'middle'} className="sample-radar-label">
              {item.name}
            </text>
          </g>
        ))}
      </svg>
    </div>
  )
}

function SampleModel({ url }: { url: string }) {
  const gltf = useGLTF(url) as { scene: THREE.Group }
  const model = useMemo(() => gltf.scene.clone(true), [gltf.scene])

  return (
    <Center>
      <primitive object={model} rotation={[0, 0, Math.PI]} scale={1.8} />
    </Center>
  )
}

function GeneratedArtworkModel({ textureUrl }: { textureUrl: string }) {
  const gltf = useGLTF('/models/chenggong.glb') as { scene: THREE.Group }
  const texture = useTexture(textureUrl)
  const model = useMemo(() => {
    texture.colorSpace = THREE.SRGBColorSpace
    texture.wrapS = THREE.ClampToEdgeWrapping
    texture.wrapT = THREE.ClampToEdgeWrapping
    texture.anisotropy = 8
    texture.needsUpdate = true

    const clone = gltf.scene.clone(true)
    const clothMaterial = new THREE.MeshBasicMaterial({
      map: texture,
      color: '#ffffff',
      side: THREE.DoubleSide,
      toneMapped: false,
    })
    const edgeMaterial = new THREE.MeshBasicMaterial({
      color: '#5f2f1b',
      side: THREE.DoubleSide,
      toneMapped: false,
    })

    clone.traverse((child) => {
      const mesh = child as THREE.Mesh
      if (!mesh.isMesh) return
      mesh.castShadow = true
      mesh.receiveShadow = true
      const hasUv = !!mesh.geometry?.attributes?.uv
      mesh.material = hasUv ? clothMaterial : edgeMaterial
    })

    return clone
  }, [gltf.scene, texture])

  return (
    <Center>
      <primitive object={model} rotation={[0, 0, Math.PI]} scale={1.8} />
    </Center>
  )
}

useGLTF.preload('/models/chenggong.glb')
useGLTF.preload('/models/shibai.glb')

export function Showcase3DScene() {
  const { go } = useNav()
  const { player, currentArtwork, currentScoring, generating, generationProgress, genError, genMocked } = useGame()
  const [activeId, setActiveId] = useState<SampleCase['id']>('one')
  const [showScore, setShowScore] = useState(false)

  const activeSample = CASES.find((sample) => sample.id === activeId) ?? CASES[0]
  const hasGeneratedWork = !!currentArtwork && !!currentScoring
  const isMockArtwork = !!currentArtwork && (
    genMocked ||
    currentArtwork.artwork_id.startsWith('art_mock_') ||
    !!currentArtwork.model?.toLowerCase().includes('mock')
  )
  const generatedDimensions = currentScoring ? dimensionsFromScoring(currentScoring) : []
  const generatedScore = currentScoring ? Math.round(scoreTotal(currentScoring.scores)) : 0
  const active = hasGeneratedWork
    ? {
        name: `我的${player.target_pattern ?? '云纹'}香云纱`,
        dimensions: generatedDimensions,
        mentor: currentScoring!.master_feedback,
        warning: currentArtwork!.risk_tags.length
          ? `风险项 · ${currentArtwork!.risk_tags.join(' · ')}`
          : '优势项 · 工艺参数稳定 · 成品质感达标',
        knowledge:
          currentScoring!.next_task_recommendation ??
          `本次成品由工坊参数生成：花纹「${player.target_pattern ?? '云纹'}」，过乌 ${currentArtwork!.parameters.wu_duration_minutes} 分钟，晾晒 ${currentArtwork!.parameters.sun_hours} 小时。`,
        memory: [
          {
            label: '花纹',
            title: `我选择了${player.target_pattern ?? '云纹'}`,
            body: currentArtwork!.pattern_image_url
              ? 'AI 生成时参考了我选择的花纹图，让纹样结构和工坊选择保持一致。'
              : 'AI 生成时使用花纹名称和传统纹样描述控制结构。',
          },
          {
            label: '工艺',
            title: '我完成了染色、晾晒、过乌和水洗',
            body: `本轮参数被带入成品生成：浸染 ${currentArtwork!.parameters.dye_cycles} 道，薯莨浓度 ${currentArtwork!.parameters.shuliang_concentration}，过乌泥厚 ${currentArtwork!.parameters.wu_mud_thickness}。`,
          },
          {
            label: '生成',
            title: isMockArtwork ? '当前显示的是离线 mock 成品' : 'AI 根据工坊结果生成成品',
            body: isMockArtwork
              ? `后端生成不可用时前端用了 mock 图，模型 ${currentArtwork!.model ?? 'mock'}，seed ${currentArtwork!.seed ?? '自动'}。这不能代表真实 AI 生图质量。`
              : `模型 ${currentArtwork!.model ?? '默认万相模型'}，seed ${currentArtwork!.seed ?? '自动'}，同一套参数会保持相近的视觉水平。`,
          },
        ],
      }
    : activeSample
  const score = hasGeneratedWork ? generatedScore : totalScore(activeSample)

  return (
    <div className="sample-review-root">
      <header className="sample-review-top">
        <button className="sample-review-back" type="button" onClick={() => go('weaving')}>
          ‹ 返回工坊
        </button>
        <div className="sample-review-brand">
          <h1>香云纱</h1>
          <p>GAMBIERED CANTON GAUZE · 非遗学习成品回顾</p>
        </div>
        <button className="sample-review-log-button" type="button" onClick={() => setShowScore(true)}>
          五维评分
        </button>
      </header>

      <main className="sample-review-layout">
        <aside className="sample-score-panel">
          <div className="sample-panel-title">
            <span>{hasGeneratedWork ? '本次成品' : '当前样品'}</span>
            <strong>{active.name}</strong>
          </div>

          <div className="sample-total">
            <span>{score}</span>
            <small>总评</small>
          </div>

          {hasGeneratedWork ? (
            <div className="sample-generated-card">
              <span>{isMockArtwork ? '离线 mock' : '真实 AI 生成'}</span>
              <strong>{currentArtwork!.artwork_id}</strong>
              <small>{currentArtwork!.quality_hint} · seed {currentArtwork!.seed ?? 'auto'}</small>
            </div>
          ) : (
            <div className="sample-case-list" aria-label="样品选择">
              {CASES.map((sample) => (
                <button
                  className="sample-case-card"
                  type="button"
                  key={sample.id}
                  aria-pressed={sample.id === activeId}
                  onClick={() => setActiveId(sample.id)}
                >
                  <span>{sample.id === 'one' ? '样品一号' : '样品二号'}</span>
                  <strong>{sample.name}</strong>
                  <small>{totalScore(sample)} 分</small>
                </button>
              ))}
            </div>
          )}

          <div className="sample-inline-radar">
            <RadarChart dimensions={active.dimensions} />
          </div>

          <div className="sample-dimensions">
            {active.dimensions.map((item) => (
              <article className="sample-dimension" key={item.name}>
                <div>
                  <span>{item.name}</span>
                  <strong>{item.value}</strong>
                </div>
                <i>
                  <b style={{ width: `${item.value}%` }} />
                </i>
                <p>{item.note}</p>
              </article>
            ))}
          </div>

          <button className="sample-primary" type="button" onClick={() => setShowScore(true)}>
            查看师父点评
          </button>
        </aside>

        <section className={`sample-model-stage${hasGeneratedWork ? ' has-generated' : ''}`} aria-label="3D 样品展示">
          <div className="sample-stage-rail">
            <span>{hasGeneratedWork ? 'AI TEXTURE' : 'DEMO MODEL'}</span>
            <strong>{hasGeneratedWork ? currentArtwork!.model ?? 'wanxiang' : 'sample library'}</strong>
          </div>

          {hasGeneratedWork && (
            <figure className="sample-artwork-preview">
              <img src={currentArtwork!.image_url} alt={`${active.name} AI 贴图`} />
              <figcaption>{isMockArtwork ? 'mock 贴图' : 'AI 贴图'}</figcaption>
            </figure>
          )}
          <Canvas
            shadows
            dpr={[1, 1.5]}
            camera={{ position: [0, 0.8, 6.2], fov: 38 }}
            gl={{ alpha: true, antialias: true, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.08 }}
          >
            {!hasGeneratedWork && <color attach="background" args={['#efe7d2']} />}
            <fog attach="fog" args={['#efe7d2', 9, 24]} />
            <ambientLight intensity={0.85} />
            <hemisphereLight color="#fff4d8" groundColor="#8aa58a" intensity={1.6} />
            <directionalLight position={[4, 5, 3]} intensity={3.1} color="#ffddb0" castShadow />
            <directionalLight position={[-3, 2, -4]} intensity={1.25} color="#b6d6c2" />
            <Suspense fallback={null}>
              {hasGeneratedWork ? (
                <GeneratedArtworkModel textureUrl={currentArtwork!.image_url} />
              ) : (
                <SampleModel url={activeSample.modelUrl} />
              )}
              <ContactShadows position={[0, -1.75, 0]} opacity={0.22} scale={8} blur={2.6} far={4} color="#7d6d4e" />
            </Suspense>
            <OrbitControls enablePan={false} autoRotate autoRotateSpeed={0.65} minDistance={3.2} maxDistance={8} />
          </Canvas>

          <div className="sample-model-label">
            <span>360 度查看</span>
            <strong>{active.name}</strong>
          </div>

          <div className="sample-stage-notes" aria-label="成品生成信息">
            <span>{hasGeneratedWork ? `seed ${currentArtwork!.seed ?? 'auto'}` : '精选样品'}</span>
            <span>{hasGeneratedWork ? currentArtwork!.quality_hint : activeSample.warning.split(' · ')[0]}</span>
            <span>{hasGeneratedWork ? player.target_pattern ?? '云纹' : activeSample.name}</span>
          </div>

          {generating && (
            <div className="sample-generation-overlay">
              <div className="sample-generation-card">
                <span>{generationProgress.phase}</span>
                <i>
                  <b style={{ width: `${Math.max(3, Math.min(100, generationProgress.value))}%` }} />
                </i>
                <strong>{Math.round(generationProgress.value)}%</strong>
              </div>
            </div>
          )}
        </section>

        <aside className="sample-side-stack">
          <section className="sample-mentor-panel">
            <div className="sample-memory-title">
              <span />
              <h2>师父点评</h2>
              <b>REVIEW</b>
            </div>
            <p>{active.mentor}</p>
            <div className="sample-warning">{active.warning}</div>
            <div className="sample-summary-tags">
              {active.dimensions.map((item) => (
                <span key={item.name}>
                  {item.name} {item.value}
                </span>
              ))}
            </div>
          </section>

          <section className="sample-memory-panel">
            <div className="sample-memory-title">
              <span />
              <h2>学习回忆</h2>
              <b>LOG</b>
            </div>

            <div className="sample-memory-list">
              {active.memory.map((step) => (
                <article className="sample-memory-step" key={`${step.label}-${step.title}`}>
                  <em>{step.label}</em>
                  <h3>{step.title}</h3>
                  <p>{step.body}</p>
                </article>
              ))}
            </div>
          </section>
        </aside>
      </main>

      <section className="sample-review-summary">
        <article className="sample-summary-copy">
          <div className="sample-summary-head">
            <span>{hasGeneratedWork ? '生成依据' : '知识卡'}</span>
            <strong>{active.warning}</strong>
          </div>
          <p>{active.knowledge}</p>
          {generating && <p className="sample-status">成品仍在生成中，请稍候……</p>}
          {genError && <p className="sample-status is-error">{genError}</p>}
        </article>
      </section>

      {showScore && (
        <div className="sample-score-modal" role="dialog" aria-modal="true" aria-labelledby="sample-score-title">
          <button className="sample-modal-backdrop" type="button" aria-label="关闭评分" onClick={() => setShowScore(false)} />
          <section className="sample-modal-card">
            <button className="sample-modal-close" type="button" aria-label="关闭五维评分" onClick={() => setShowScore(false)}>
              ×
            </button>
            <div className="sample-modal-head">
              <div>
                <h2 id="sample-score-title">样品复盘</h2>
                <span>{active.name} · AI 复盘评分</span>
              </div>
              <strong>
                总评 <b>{score}</b>
              </strong>
            </div>

            <div className="sample-modal-grid">
              <div className="sample-modal-score">
                <span>{score}</span>
                <small>总评</small>
              </div>
              <div className="sample-modal-dims">
                {active.dimensions.map((item) => (
                  <article className="sample-modal-row" key={item.name}>
                    <span>{item.name}</span>
                    <i>
                      <b style={{ width: `${item.value}%` }} />
                    </i>
                    <strong>{item.value}</strong>
                  </article>
                ))}
              </div>
            </div>

            <article className="sample-mentor">
              <span>师父点评</span>
              <p>{active.mentor}</p>
            </article>

            <div className="sample-warning">{active.warning}</div>
            <button className="sample-primary sample-modal-action" type="button" onClick={() => setShowScore(false)}>
              退出查看模型 ›
            </button>
          </section>
        </div>
      )}
    </div>
  )
}
