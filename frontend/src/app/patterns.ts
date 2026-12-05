export interface CraftPattern {
  id: string
  name: string
  imageUrl: string
  referenceImageUrl?: string
  referenceNote?: string
}

export const CRAFT_PATTERNS: CraftPattern[] = [
  {
    id: 'cloud',
    name: '云纹',
    imageUrl: '/art/pattern-cloud-effect.png',
    referenceImageUrl: '/art/pattern-cloud-guide.png',
    referenceNote: 'Unity 工坊云纹模具黑白引导图',
  },
  {
    id: 'bamboo',
    name: '竹纹',
    imageUrl: '/art/pattern-bamboo-effect.png',
    referenceImageUrl: '/art/pattern-bamboo-guide.png',
    referenceNote: 'Unity 工坊竹纹模具黑白引导图',
  },
  {
    id: 'mountain',
    name: '山水纹',
    imageUrl: '/art/pattern-mountain-effect.png',
    referenceImageUrl: '/art/pattern-mountain-guide.png',
    referenceNote: 'Unity 工坊山水纹模具黑白引导图',
  },
  {
    id: 'floral',
    name: '花卉纹',
    imageUrl: '/art/pattern-floral-effect.png',
    referenceImageUrl: '/art/pattern-floral-guide.png',
    referenceNote: 'Unity 工坊花卉模具黑白引导图',
  },
  {
    id: 'geometric',
    name: '几何纹',
    imageUrl: '/art/pattern-geometric-effect.png',
    referenceImageUrl: '/art/pattern-geometric-guide.png',
    referenceNote: 'Unity 工坊几何纹模具黑白引导图',
  },
  { id: 'longevity', name: '福寿纹', imageUrl: '/art/pattern-cloud.png' },
  { id: 'dragon_phoenix', name: '龙凤纹', imageUrl: '/art/pattern-cloud.png' },
  { id: 'lotus', name: '缠枝莲', imageUrl: '/art/pattern-cloud.png' },
  { id: 'wave_cliff', name: '海水江崖', imageUrl: '/art/pattern-cloud.png' },
]

export function findCraftPattern(nameOrId: string | null | undefined): CraftPattern {
  return (
    CRAFT_PATTERNS.find((p) => p.id === nameOrId || p.name === nameOrId) ??
    CRAFT_PATTERNS[0]
  )
}

export function getPatternReferenceImageUrl(nameOrId: string | null | undefined): string | null {
  return findCraftPattern(nameOrId).referenceImageUrl ?? null
}
