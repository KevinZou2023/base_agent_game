/**
 * Typed API client for the FastAPI backend.
 * Strategy: try the real endpoint; on any failure fall back to mock data so the
 * frontend always runs. A /health probe drives an online/offline status badge.
 */
import type {
  AgentResponse,
  ArtworkGenerateRequest,
  ArtworkGenerateResponse,
  MasterChatRequest,
  ScoringReport,
  UserStateResponse,
  UserStateUpdate,
} from './types'

const BASE = '/api/v1'
const TIMEOUT_MS = 8000
const IMAGE_GENERATION_TIMEOUT_MS = 120000

export type BackendStatus = 'unknown' | 'online' | 'offline'
let status: BackendStatus = 'unknown'
const listeners = new Set<(s: BackendStatus) => void>()

export function getBackendStatus(): BackendStatus {
  return status
}
export function onBackendStatus(fn: (s: BackendStatus) => void): () => void {
  listeners.add(fn)
  fn(status)
  return () => listeners.delete(fn)
}
function setStatus(s: BackendStatus) {
  if (s !== status) {
    status = s
    listeners.forEach((l) => l(s))
  }
}

/** Probe the backend; updates status. Safe to call on app start. */
export async function checkBackend(): Promise<boolean> {
  try {
    const res = await fetch('/health', { signal: AbortSignal.timeout(3000) })
    setStatus(res.ok ? 'online' : 'offline')
    return res.ok
  } catch {
    setStatus('offline')
    return false
  }
}

async function http<T>(path: string, init?: RequestInit, timeoutMs: number = TIMEOUT_MS): Promise<T> {
  const res = await fetch(BASE + path, {
    ...init,
    signal: AbortSignal.timeout(timeoutMs),
    headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
  })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  setStatus('online')
  return (await res.json()) as T
}

/** Whether the last/most-recent call used mock data. */
export interface Result<T> {
  data: T
  mocked: boolean
}

export async function masterChat(req: MasterChatRequest): Promise<Result<AgentResponse>> {
  // Safety timeout: if the request takes > 12s, treat as offline fallback
  const safetyTimeout = new Promise<never>((_, reject) =>
    setTimeout(() => reject(new Error('safety timeout')), 12000)
  )
  try {
    const result = await Promise.race([
      http<AgentResponse>('/master/chat', { method: 'POST', body: JSON.stringify(req) }),
      safetyTimeout,
    ])
    return { data: result, mocked: false }
  } catch {
    setStatus('offline')
    return { data: mockMasterChat(req), mocked: true }
  }
}

export async function generateArtwork(
  req: ArtworkGenerateRequest,
): Promise<Result<ArtworkGenerateResponse>> {
  try {
    return {
      data: await http<ArtworkGenerateResponse>(
        '/artwork/generate',
        { method: 'POST', body: JSON.stringify(req) },
        IMAGE_GENERATION_TIMEOUT_MS,
      ),
      mocked: false,
    }
  } catch {
    setStatus('offline')
    return { data: mockGenerate(req), mocked: true }
  }
}

export async function getScoring(artworkId: string): Promise<Result<ScoringReport>> {
  if (artworkId.startsWith('art_mock_')) {
    return { data: mockScoring(artworkId), mocked: true }
  }
  try {
    return { data: await http<ScoringReport>(`/scoring/${artworkId}`), mocked: false }
  } catch {
    setStatus('offline')
    return { data: mockScoring(artworkId), mocked: true }
  }
}

export async function evaluateScoring(
  artwork: ArtworkGenerateResponse,
  taskTheme?: string | null,
  recentRiskTags: string[] = [],
): Promise<Result<ScoringReport>> {
  try {
    return {
      data: await http<ScoringReport>('/scoring/evaluate', {
        method: 'POST',
        body: JSON.stringify({
          artwork_id: artwork.artwork_id,
          parameters: artwork.parameters,
          task_theme: taskTheme ?? null,
          recent_risk_tags: recentRiskTags,
        }),
      }),
      mocked: false,
    }
  } catch {
    return { data: mockScoring(artwork.artwork_id), mocked: true }
  }
}

export async function getUserState(playerId: string): Promise<Result<UserStateResponse>> {
  try {
    return { data: await http<UserStateResponse>(`/user/${playerId}/state`), mocked: false }
  } catch {
    setStatus('offline')
    return { data: mockUserState(playerId), mocked: true }
  }
}

export async function updateUserState(
  playerId: string,
  body: UserStateUpdate,
): Promise<Result<UserStateResponse>> {
  try {
    return { data: await http<UserStateResponse>(`/user/${playerId}/state`, { method: 'PUT', body: JSON.stringify(body) }), mocked: false }
  } catch {
    setStatus('offline')
    const s = mockUserState(playerId)
    return { data: { ...s, nickname: body.nickname ?? s.nickname, level: body.level ?? s.level }, mocked: true }
  }
}

export async function checkEvents(req: {
  player_state: unknown
  current_weather: string | null
  quest_step: number
  arrived_location: string | null
}): Promise<Result<{ fired: boolean; pending_events: unknown[]; event_messages: string[] }>> {
  try {
    return { data: await http<{ fired: boolean; pending_events: unknown[]; event_messages: string[] }>('/events/check', { method: 'POST', body: JSON.stringify(req) }), mocked: false }
  } catch {
    setStatus('offline')
    return { data: { fired: false, pending_events: [], event_messages: [] }, mocked: true }
  }
}

export async function getPendingEvents(): Promise<Result<unknown[]>> {
  try {
    return { data: await http<unknown[]>('/events/pending'), mocked: false }
  } catch {
    setStatus('offline')
    return { data: [], mocked: true }
  }
}

export async function dismissEvent(eventId: string): Promise<Result<{ ok: boolean }>> {
  try {
    return { data: await http<{ ok: boolean }>(`/events/${eventId}/dismiss`, { method: 'POST' }), mocked: false }
  } catch {
    return { data: { ok: false }, mocked: true }
  }
}

export async function markGameStart(): Promise<Result<{ status: string }>> {
  try {
    return { data: await http<{ status: string }>('/events/game/start', { method: 'POST' }), mocked: false }
  } catch {
    return { data: { status: 'ok' }, mocked: true }
  }
}

// ---------------------------------------------------------------------------
// Mock data (used when the backend is unreachable)
// ---------------------------------------------------------------------------

function mockMasterChat(req: MasterChatRequest): AgentResponse {
  const eventChanges =
    req.operation_event?.type === 'param_change' && req.operation_event.changes
      ? (req.operation_event.changes as Partial<typeof req.player_state.parameters>)
      : {}
  const p = { ...req.player_state.parameters, ...eventChanges }
  const findings = mockRuleFindings(p)
  const risks = findings.map((r) => r.tag)
  const msg = req.message?.trim()
  const main = findings[0]
  const reply = msg
    ? `（离线示范）你问「${msg}」。香云纱讲究薯莨浸染、晒莨氧化、河泥过乌。${main ? `${main.cause}，先${main.fix}。` : '你这套参数稳，可以照这个节奏做。'}`
    : risks.length
      ? `（离线示范）后生，这一步我看到 ${risks.slice(0, 3).join('、')}。${main.cause}，先${main.fix}。`
      : '（离线示范）后生，这一步参数稳，照这个节奏继续。'
  return {
    master_reply: reply,
    risk_tags: risks,
    hint_type: risks.length ? 'warn' : 'encourage',
    intervention_level: risks.length ? 2 : 1,
    recommended_actions: risks.length ? ['按师傅提醒调整工艺参数'] : ['保持当前节奏'],
    knowledge_used: ['craft_step:shuliang_dye', 'failure_case:晒莨不足'],
    operation_summary: '离线 mock 反馈',
    stage: req.player_state.current_stage,
    debug: { mocked: true },
  }
}

function mockRuleFindings(p: MasterChatRequest['player_state']['parameters']) {
  const findings: Array<{ tag: string; cause: string; fix: string; weight: number }> = []
  const add = (tag: string, cause: string, fix: string, weight = 1) => findings.push({ tag, cause, fix, weight })
  if (p.shuliang_concentration < 0.3 && p.sun_hours < 4) add('base_color_too_light', '薯莨浓度和日晒都不足，红褐底色会发浅', '把浓度调到 0.5，单次晒到 6 小时', 2)
  if (p.dye_cycles < 4) add('dye_cycles_insufficient', '浸染没满 4 次，底色根基不够', '先把 4 次浸染做满', 3)
  if (p.shuliang_concentration < 0.3) add('shuliang_too_weak', '薯莨汁太淡，单宁吃不进布里', '把浓度调到 0.4 到 0.7', 2)
  if (p.shuliang_concentration > 0.75) add('shuliang_too_strong', '薯莨汁太浓，布面会闷厚发硬', '降到 0.5 左右', 1)
  if (p.dye_cycles > 6) add('dye_cycles_excessive', '浸染太多，布面会暗沉发硬', '4 次后就转入过乌', 1)
  if (p.dye_water_temp > 50) add('dye_temp_too_high', '染液水温太高，会伤薯莨沉积', '控在 25 到 35°C', 2)
  if (p.dye_water_temp < 15) add('dye_temp_too_low', '染液水温太低，吸色太慢', '提到 25°C 左右', 1)
  if (p.sun_total_days < 2) add('sun_dry_insufficient', '累计晒莨不足，氧化层次不稳', '至少做 3 天染晒循环', 2)
  if (p.sun_hours < 4) add('single_sun_too_short', '单次晾晒太短，布面会湿闷', '单次晒 4 到 8 小时', 2)
  if (p.sun_hours > 8) add('single_sun_too_long', '单次暴晒太久，丝纤维会干硬', '6 到 8 小时就收', 1)
  if (p.dye_cycles >= 4 && p.wu_apply_count <= 0) add('wu_missing', '还没过乌，黑亮面不会形成', '用泥浆涂 2 到 4 次再等 60 到 90 分钟', 3)
  if (p.dye_cycles < 4 && p.wu_apply_count > 0) add('wu_before_dye', '没染够就过乌，铁单宁反应起不来', '先染满 4 次', 3)
  if (p.wu_apply_count === 1 && p.wu_mud_thickness <= 0.5) add('wu_apply_too_few', '过乌只涂一遍，纹样边缘会发虚', '分 2 到 4 次均匀涂', 2)
  if (p.wu_apply_count > 0 && p.wu_mud_thickness < 0.3) add('wu_uneven', '泥太薄，黑亮面容易花斑', '泥厚调到 0.5 左右', 3)
  if (p.wu_mud_thickness > 0.85) add('wu_mud_too_thick', '泥太厚，纹样会糊、手感会硬', '薄而均匀地多次涂', 2)
  if (p.wu_duration_minutes > 0 && p.wu_duration_minutes < 30) add('wu_too_short', '过乌时间太短，黑亮面发不出来', '至少等 60 分钟', 2)
  if (p.wu_duration_minutes > 120) add('wu_too_long', '过乌时间太长，黑亮面会发灰', '控在 60 到 90 分钟', 2)
  if (p.wu_apply_count > 0 && p.wu_mud_thickness < 0.4 && p.wu_duration_minutes < 60) add('gloss_insufficient', '泥薄又等得短，光泽起不来', '泥厚 0.5，等满 60 分钟', 3)
  if (p.wu_apply_count > 5 && p.wu_mud_thickness > 0.7) add('wu_apply_excessive', '涂得太多太厚，布料会发硬', '涂抹控制在 2 到 4 次', 1)
  if (p.dye_cycles >= 4 && p.wu_apply_count <= 0 && p.wu_duration_minutes <= 0 && p.wash_water_temp > 0) add('wash_before_wu', '未过乌先水洗，洗不出黑亮面', '先过乌再轻洗浮泥', 3)
  if (p.wash_water_temp > 35) add('wash_temp_too_high', '水洗水温太高，会洗掉光泽', '用 15 到 25°C 清水', 2)
  if (p.wash_water_temp < 10) add('wash_temp_too_low', '水温太低，浮泥不易洗净', '用 15 到 25°C 清水', 1)
  if (p.air_dry_hours < 4) add('air_dry_insufficient', '最后晾干不足，布面会返潮', '晾到 6 小时以上', 1)
  if (p.air_dry_hours > 24) add('air_dry_excessive', '晾太久会过干发涩', '6 到 12 小时干爽即可', 1)
  return findings.sort((a, b) => b.weight - a.weight)
}

const MOCK_CLOTHS = ['/art/cloth-brown.png', '/art/cloth-tan.png', '/art/cloth-fine.png']

function mockGenerate(req: ArtworkGenerateRequest): ArtworkGenerateResponse {
  const id = 'art_mock_' + Math.random().toString(36).slice(2, 8)
  const img = req.pattern_image_url ?? MOCK_CLOTHS[Math.floor(Math.random() * MOCK_CLOTHS.length)]
  return {
    artwork_id: id,
    image_url: img,
    original_image_url: null,
    prompt_used: `香云纱 ${req.target_pattern ?? '云纹'}，红褐底黑亮面，浸染${req.parameters.dye_cycles}次`,
    negative_prompt: '现代元素, 文字, 水印',
    style_tags: ['xiangyunsha', 'ink', '红褐'],
    quality_hint: 'high',
    model: 'mock-wanx',
    seed: req.generation_seed ?? null,
    pattern_image_url: req.pattern_image_url ?? null,
    status: 'done',
    parameters: req.parameters,
    rule_check_passed: true,
    risk_tags: [],
    created_at: new Date().toISOString(),
  }
}

function mockScoring(artworkId: string): ScoringReport {
  const r = (base: number) => Math.round(base + Math.random() * 12)
  return {
    artwork_id: artworkId,
    scores: {
      process_score: r(78),
      pattern_score: r(80),
      color_score: r(75),
      culture_score: r(82),
      progress_score: r(70),
    },
    deductions: [{ dimension: '色彩协调度', points: 6, reason: '黑亮面不够油亮', risk_tag: '过乌不足' }],
    master_feedback: '（离线示范）底色红褐到位，黑亮面再油润些就更地道了。下回过乌多刷一遍。',
    next_task_recommendation: '尝试「端午 · 红褐黑亮方巾」',
  }
}

function mockUserState(playerId: string): UserStateResponse {
  const now = new Date().toISOString()
  return {
    player_id: playerId,
    nickname: '学徒',
    level: 'beginner',
    created_at: now,
    artworks: [
      { artwork_id: 'art_seed_1', task_theme: '初染方巾', image_url: '/art/cloth-tan.png', status: 'done', created_at: now },
      { artwork_id: 'art_seed_2', task_theme: '云纹围巾', image_url: '/art/cloth-brown.png', status: 'done', created_at: now },
    ],
    recent_risk_tags: ['晒莨不足'],
  }
}
