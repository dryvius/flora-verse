<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import FriendCard from './FriendCard.vue'
import FriendsPage from './FriendsPage.vue'
import { useSocial } from './social'
import FirstMeadow from './FirstMeadow.vue'
import EmeraldForest from './EmeraldForest.vue'
import SunlightBag from './SunlightBag.vue'
import { dawnCard, seedlingHint, wearsDawn, type DawnCard, type DawnSwitch } from './dawn'
import { campForestLabel, campMeadowLabel, chapterTabs, forestLocked, shownChapter, type ChapterTab, type ForestChapter } from './forest'
import { ability, climate, climateOptions, perform, syncsHand, type Action } from './world'
import PartnerPortrait from './PartnerPortrait.vue'
import CampScene from './CampScene.vue'
import { destinations, recentDiscoveries, useJourney } from './journey'
import type { Destination } from './journey'
import { discardPlace, savePlace, takePlace } from './place'
import { journalPhase, LEDGER_COPY } from './ledger'
import { allowNewCapture, PENDING_BLOCK } from './capture-gate'
import { createHandSync } from './hand-sync'
import { nextGoal } from './goal'
import { trailCue } from './trail'
import { onLoad, onShow, onHide, onUnload } from '@dcloudio/uni-app'
import { useAuthState } from '@/composables/useAuthState'
import { AuthStatus } from '@/enums/auth-status'
import { useUserStore } from '@/stores/user-store'
import { openLogin, openExplorer } from '@/utils/navigation'
import { keepPolling } from '@/utils/session-poll'
import { readStorage, writeStorage } from '@/utils/storage'
import { catalogStorageKey, featureHints, filterSpecies, freshPages, keptChoice, medalVersions, publishedIds, seasonSpecies } from './catalog'
import { fetchJournal, pending, progress, readPhoto, saveName, saveTeam, submit, upload } from '../prototype/cloud'
import type { Journal, Pending, Species, Companion } from '../prototype/cloud'

const { authStatus, profile, sessionNotice } = useAuthState()
const authEpoch = (): number => useUserStore().currentAuthEpoch()
const owner = computed(() => authStatus.value === AuthStatus.Authenticated ? profile.value?.id : undefined)
const book = ref<Journal>()
const intent = ref<Pending | null>()
const busy = ref(false)
const error = ref('')
const path = ref('')
const asset = ref('')
const choice = ref('')
const target = ref('')
const selectedId = ref('')
const original = ref('')
const nickname = ref('')
const replacing = ref(false)
const { tab, exploring, section, scroll, position, visit, resetJourney } = useJourney()
const {social,problem,pending: socialBusy,preview,attention,wetlands,sync} = useSocial(owner,
  computed(() => tab.value === '好友' || tab.value === '冒险'))
const world = computed(() => book.value?.world)
const bag = ref(false)
const weatherOpen = ref(false)
const weatherSetting = ref<string>('随时段')
const clock = ref(new Date())
const weather = computed(() => climate(weatherSetting.value, clock.value.getHours()))
const chapter = ref<ForestChapter>('meadow')
const meadowLine = computed((): string => campMeadowLabel(world.value))
const forestLine = computed((): string | undefined => campForestLabel(world.value))
const chapters = computed((): ChapterTab[] => chapterTabs(world.value))
const shown = computed((): ForestChapter => shownChapter(chapter.value, world.value))
const forestWaiting = computed((): boolean => forestLocked(world.value))

function pickChapter(next: ForestChapter): void {
  chapter.value = shownChapter(next, world.value)
}
function openChapter(next: ForestChapter): void {
  pickChapter(next)
  navigate('冒险')
}

function openBag() {
  bag.value = true
  weatherOpen.value = false
  void run(refresh)
}

function act(input: Action) {
  const revision = world.value?.revision
  if (revision === undefined) return
  void run(async (id, current) => {
    const next = await perform(revision, input)
    if (!current() || !book.value) return
    book.value.world = next
    if (syncsHand(input.action)) await refresh(id, current)
  })
}

function inspect(item: Companion) {
  show(item)
  if (!world.value?.observed) flip()
}

const recent = computed(() => recentDiscoveries(book.value).filter(card =>
  book.value?.species.some(s => s.id === card.speciesId)))
const player = computed(() => owner.value ? profile.value?.displayName || '探索者' : '游客')
const speciesId = ref('')
const speciesPage = computed(() => book.value?.species.find(s => s.id === speciesId.value))
const activeView = computed(() => bag.value ? '背包' : exploring.value ? '取景' : selected.value ? '伙伴' : speciesPage.value ? '物种' : position.value)

function remember(event: { detail: { scrollTop: number } }) {
  if (!bag.value && !exploring.value && !selected.value && !speciesPage.value) scroll.value[position.value] = event.detail.scrollTop
}
function blockCapture(): boolean {
  if (allowNewCapture(intent.value ?? null)) return false
  error.value = PENDING_BLOCK
  return true
}
function navigate(next: Destination): void {
  if (next === '探索') {
    if (blockCapture()) return
    pick('camera')
    return
  }
  target.value = nextGoal(target.value, false)
  speciesId.value = ''
  close()
  visit(next)
}
function collection(part: string) {
  section.value = part
  navigate('收藏')
}
function back(): void {
  close()
  exploring.value = false
  target.value = nextGoal(target.value, false)
}
onLoad(query => {
  if (query?.tab === 'friends') visit('好友')
  if (query?.tab === 'collection') visit('收藏')
})
const added = ref(0)
const reviewing = ref(false)
const query = ref('')
const searched = computed(() => query.value.trim().length > 0)
const candidates = computed(() => filterSpecies(book.value?.species ?? [], query.value))
const hints = computed(() => featureHints(book.value?.species ?? [], query.value))
const shelf = computed(() => {
  const species = book.value?.species ?? []
  return section.value === '套装' ? seasonSpecies(species) : filterSpecies(species, query.value)
})
watch(candidates, list => {
  const next = keptChoice(choice.value, list)
  if (next !== choice.value) choice.value = next
})
const sections = ['卡册', '图鉴', '套装', '相遇']
const found = computed(() => book.value ? progress(book.value) : [])
const pageIds = computed(() => book.value ? publishedIds(book.value) : [])
const medals = computed(() => medalVersions(book.value?.earnedCatalogVersions))
const cards = computed(() => book.value?.instances.slice().reverse() ?? [])
const selected = computed(() => cards.value.find(c => c.id === selectedId.value))
const team = computed(() => cards.value.filter(c => c.campSlot !== null).sort((a,b) => a.campSlot! - b.campSlot!))
const candidate = computed(() => book.value?.species.find(item => item.id === choice.value))
const submitted = computed(() => book.value?.species.find(item => item.id === intent.value?.speciesId))
const date = (value: string) => new Date(value).toLocaleString()
const known = (item: Species) => found.value.some(s => s.id === item.id)
const bySpecies = (item: Species) => cards.value.filter(c => c.speciesId === item.id)
const count = (item: Species) => bySpecies(item).length
const phase = computed(() => journalPhase({
  authenticated: Boolean(owner.value),
  loaded: Boolean(book.value),
  failed: error.value.length > 0,
  count: cards.value.length
}))
const cue = computed(() => book.value ? trailCue({
  plants: cards.value.length,
  observed: world.value?.observed,
  stamp: world.value?.stamp,
  forestOffered: forestLine.value !== undefined,
  forestStamp: world.value?.forestStamp,
  cardBack: world.value?.cardBack
}) : null)
let generation = 0
const hands = createHandSync()

function close() {
  reviewing.value = false
  path.value = asset.value = choice.value = original.value = selectedId.value = nickname.value = query.value = ''
  replacing.value = false
}

type Task = (id: string, current: () => boolean) => Promise<void>
function still(id: string, wave: number, epoch: number): () => boolean {
  const mark = generation
  return (): boolean => mark === generation && hands.fresh(wave) && owner.value === id && authEpoch() === epoch
}
async function pull(): Promise<void> {
  const id = owner.value
  const ticket = hands.background()
  if (!id || ticket === null) return
  const epoch = authEpoch()
  const mark = generation
  const current = (): boolean => mark === generation && hands.fresh(ticket) && owner.value === id && authEpoch() === epoch
  try {
    await refresh(id, current)
    if (current()) error.value = ''
  } catch (e) {
    if (current()) error.value = e instanceof Error ? e.message : '未能同步，请重试'
  }
}
async function run(task: Task): Promise<void> {
  const id = owner.value
  const ticket = hands.action()
  if (!id || ticket === null) return
  const epoch = authEpoch()
  const current = still(id, ticket, epoch)
  busy.value = true
  error.value = ''
  try { await task(id, current) }
  catch (e) {
    if (current()) {
      intent.value = pending(id)
      error.value = e instanceof Error ? e.message : '未能同步，请重试'
    }
  } finally {
    if (hands.end(ticket)) busy.value = false
  }
}

async function refresh(id: string, current: () => boolean) {
  const data = await fetchJournal(id)
  if (!current()) return
  const key = catalogStorageKey(id, data.catalogPreview === true)
  const pages = publishedIds(data)
  const incoming = freshPages(readStorage<string[]>(key), pages)
  if (incoming.length) added.value = incoming.length
  writeStorage(key, pages)
  book.value = data
  intent.value = pending(id)
  if (!selected.value) selectedId.value = ''
}

function reset() {
  bag.value = weatherOpen.value = false
  weatherSetting.value = '随时段'
  chapter.value = 'meadow'
  generation++
  hands.reset()
  busy.value = false
  close()
  book.value = undefined
  intent.value = null
  speciesId.value = ''
  resetJourney()
  added.value = 0
  target.value = error.value = ''
}
let timer: ReturnType<typeof setInterval> | undefined
let pageVisible = false
function stop(): void { clearInterval(timer); timer = undefined }
function arm(): void {
  stop()
  if (!keepPolling(owner.value, pageVisible)) return
  timer = setInterval(() => {
    clock.value = new Date()
    if (!keepPolling(owner.value, pageVisible)) { stop(); return }
    if (!path.value && !error.value && (cards.value.some(c => c.growth < 100) || bag.value)) void pull()
  }, 30000)
}
watch(owner, (id, old) => {
  if (old && old !== id) {
    if (!id && sessionNotice.value) {
      savePlace({ owner: old, tab: tab.value, section: section.value, chapter: chapter.value })
    } else discardPlace()
    reset()
  }
  if (!id) stop()
  else {
    const back = takePlace(id)
    if (back) {
      visit(back.tab)
      section.value = back.section
      chapter.value = back.chapter
    }
    arm()
    void pull()
  }
}, { immediate: true, flush: 'sync' })
onShow(() => {
  pageVisible = true
  clock.value = new Date()
  if (!path.value || !book.value) void pull()
  arm()
})
onHide(() => { pageVisible = false; stop() })
onUnload(() => { pageVisible = false; stop(); reset() })

function pick(source: 'album' | 'camera', goal = ''): void {
  if (blockCapture()) return
  exploring.value = true
  target.value = goal
  const ticket = generation
  uni.chooseImage({
    count: 1, sourceType: [source],
    success: result => {
      if (ticket !== generation) return
      close()
      path.value = typeof result.tempFilePaths === 'string' ? result.tempFilePaths : result.tempFilePaths[0] ?? ''
    },
    fail: err => {
      if (ticket !== generation) return
      if (err.errMsg.includes('cancel')) {
        if (!path.value) {
          exploring.value = false
          target.value = nextGoal(target.value, false)
        }
      } else error.value = '相机或相册不可用，请检查权限或更换取图方式'
    }
  })
}

function save(draft: boolean): void {
  if (blockCapture()) return
  const speciesId = choice.value
  void run(async (id, current) => {
    if (!asset.value) {
      const key = await upload(path.value, draft)
      if (!current()) return
      asset.value = key
    }
    let created = ''
    if (!draft) {
      const result = await submit(id, asset.value, speciesId)
      if (!current()) return
      created = result.instance.id
    }
    close()
    exploring.value = false
    target.value = nextGoal(target.value, false)
    await refresh(id, current)
    if (!current()) return
    if (created) selectedId.value = created
    else collection('相遇')
  })
}

function retry() {
  void run(async (id, current) => {
    await refresh(id, current)
    if (!current()) return
    const last = intent.value
    if (last) {
      await submit(id, last.sourceAssetId, last.speciesId)
      if (current()) await refresh(id, current)
    }
    if (current()) back()
  })
}

function resume(key: string): void {
  if (blockCapture()) return
  void run(async (_, current) => {
    const photo = await readPhoto(key)
    if (current()) {
      close()
      exploring.value = true
      path.value = photo.src
      asset.value = key
    }
  })
}

function show(card: Companion) {
  close()
  selectedId.value = card.id
  nickname.value = card.nickname ?? ''
}

function flip() {
  if (original.value) { original.value = ''; return }
  const key = selected.value?.capture.sourceAssetId
  if (!key) { error.value = '没有原照'; return }
  void run(async (_, current) => {
    const result = await readPhoto(key)
    if (current() && key === selected.value?.capture.sourceAssetId) original.value = result.src
  })
}

function update(action: () => Promise<unknown>) {
  void run(async (id, current) => {
    await action()
    if (current()) {
      replacing.value = false
      await refresh(id, current)
    }
  })
}

const portrait = computed((): { mature: boolean; dawn: boolean } => {
  const card = selected.value
  if (!card) return { mature: false, dawn: false }
  return { mature: card.growth === 100 && !reviewing.value, dawn: wearsDawn(card, reviewing.value) }
})
const offline = computed((): string | undefined => selected.value ? seedlingHint(selected.value.growth) : undefined)
const morning = computed((): DawnCard | undefined => selected.value ? dawnCard(selected.value, world.value, reviewing.value) : undefined)

function wear(): void {
  const action: DawnSwitch | undefined = morning.value?.action
  const id = selected.value?.id
  if (!action || !id) return
  act({ action, ids: [id] })
}

function rename() { update(() => saveName(selectedId.value, nickname.value)) }
function travel(replaceId?: string) {
  const ids = team.value.map(c => c.id)
  const id = selectedId.value
  if (replaceId) ids[ids.indexOf(replaceId)] = id
  else if (ids.includes(id)) ids.splice(ids.indexOf(id), 1)
  else if (ids.length < 3) ids.push(id)
  else { replacing.value = true; return }
  update(() => saveTeam(ids))
}

</script>
<template>
  <view class="shell">
    <scroll-view :key="activeView" scroll-y class="viewport" :scroll-top="scroll[activeView] || 0" @scroll="remember">
      <view class="paper">
        <view class="header">
          <view class="profile" @tap="openExplorer"><text class="badge">{{ player.slice(0,1) }}</text>{{ player }}　›</view>
          <text class="label">{{ busy ? '同步中…' : '自然观察手札' }}</text>
        </view>
        <view v-if="sessionNotice" class="warning">
          <text>{{ sessionNotice }}</text>
          <button @tap="openLogin">重新登录</button>
        </view>
        <view v-if="error" class="warning">{{ error }} · 数据可能未同步</view>
        <button v-if="error && owner && !intent" :disabled="busy" @tap="pull">{{ LEDGER_COPY.retry }}</button>
        <view v-if="intent" class="warning">
          <text>待核对 · {{ submitted?.chineseName || '上次收录' }}</text>
          <button :disabled="busy" @tap="retry">核对并重试上次收录</button>
        </view>
        <SunlightBag v-if="bag && world" :world="world" :cards="cards" :busy="busy"
          :partner="selectedId" :initial="asset ? '' : path" @act="act" @close="bag = false" />
        <view v-else-if="exploring">
          <button v-if="world && !asset" class="light" @tap="openBag">采集自然 · 日光</button>
          <view class="title">{{ path ? '确认这次相遇' : '探索 · 发现植物' }}</view>
          <view v-if="!path" class="panel">把花朵与叶片一起放进画面，方便观察特征。</view>
          <view v-if="path">
          <image class="photo" :src="path" mode="aspectFit" />
          <view v-if="target">套装线索 · {{ target }}，也可以收录其他植物</view>
          </view>
          <view v-if="owner && (phase === 'loading' || phase === 'failed')" class="panel">
            <text>{{ phase === 'loading' ? LEDGER_COPY.frameLoading : LEDGER_COPY.frameFailed }}</text>
            <button v-if="phase === 'failed'" :disabled="busy" @tap="pull">{{ LEDGER_COPY.retry }}</button>
          </view>
          <template v-if="path && owner && book">
          <view>按观察特征推荐候选，也可直接改选。未启用自动识别。</view>
          <input v-model="query" placeholder="搜索中文名、别名、学名或特征" />
          <view v-for="feature in hints" :key="feature[1] + feature[0]" class="label" @tap="!busy && (choice = feature[1])">◇ {{ feature[0] }} ›</view>
          <view class="grid">
            <button v-for="item in candidates" :key="item.id" :disabled="busy"
              :class="{ gold: choice === item.id }" @tap="choice = item.id">{{ item.chineseName }}</button>
          </view>
          <view v-if="searched && !candidates.length" class="panel">{{ asset ? '没有相符的物种。' : '没有相符的物种，可先暂存待鉴定。' }}</view>
          <view v-if="candidate" class="panel">{{ candidate.description }}　{{ known(candidate) ? '再次遇见' : '首次发现' }}</view>
          <view class="label">确认或暂存会上传原照，仅本人可见。</view>
          <button :disabled="busy || !candidate" @tap="save(false)">确认收录</button>
          <button v-if="!asset" class="light" :disabled="busy" @tap="save(true)">暂存待鉴定</button>
          </template>
          <button v-if="path && !owner" @tap="openLogin">登录后确认或暂存</button>
          <view class="grid">
            <button :disabled="busy" @tap="pick('camera', target)">拍照</button>
            <button :disabled="busy" @tap="pick('album', target)">从相册选择</button>
          </view>
          <button class="light" :disabled="busy" @tap="back">取消，返回{{ tab }}</button>
        </view>
        <view v-else-if="selected">
          <view class="title">{{ selected.species.chineseName }} · {{ selected.nickname || '新伙伴' }}</view>
          <view class="panel" :class="{ commemorative: original && world?.cardBack }" @tap="flip">
            <view v-if="original && world?.cardBack" class="label">✦ 雾中的花圃 · 净化纪念</view>
            <image v-if="original" class="photo" mode="aspectFit" :src="original" />
            <view v-else class="spirit"><PartnerPortrait :species="selected.speciesId" :mature="portrait.mature" :dawn="portrait.dawn" /></view>
            <view>{{ original ? '翻回正面' : '翻看原照' }} · {{ date(selected.capturedAt) }}</view>
          </view>
          <view>{{ selected.growth === 100 ? '成熟体' : '幼苗体' }} · 成长 {{ selected.growth }}%</view>
          <view v-if="offline" class="label">{{ offline }}</view>
          <button v-if="selected.growth === 100 && !original" class="light" @tap="reviewing = !reviewing">{{ reviewing ? '返回成熟体' : '回看幼苗' }}</button>
          <view class="label">{{ ability(selected.speciesId) }}</view>
          <view v-if="morning" class="panel">
            <view>{{ morning.title }}</view>
            <view>{{ morning.progress }}</view>
            <view class="label">{{ morning.remaining }}</view>
            <view class="label">{{ morning.alternate }}</view>
            <view class="label">{{ morning.permanence }}</view>
            <view class="label">{{ morning.note }}</view>
            <button v-if="morning.action" class="light" :disabled="busy" @tap="wear">{{ morning.actionLabel }}</button>
          </view>
          <button v-if="world" class="light" :disabled="busy" @tap="openBag">采光与滋养 · 背包 {{ world.sunlight }}</button>
          <input v-model="nickname" placeholder="伙伴昵称" maxlength="12" />
          <button :disabled="busy" @tap="rename">保存昵称</button>
          <template v-if="replacing">
            <button v-for="item in team" :key="item.id" :disabled="busy" @tap="travel(item.id)">替换 {{ item.nickname || item.species.chineseName }} · {{ date(item.capturedAt) }}</button>
            <button @tap="replacing = false">取消替换</button>
          </template>
          <button v-else :disabled="busy" @tap="travel()">{{ selected.campSlot === null ? '设为同行' : '取消同行' }}</button>
          <button :disabled="busy" class="light" @tap="pick('camera')">继续拍摄</button>
          <button :disabled="busy" @tap="collection('卡册')">查看收藏</button>
          <button :disabled="busy" class="light" @tap="back">返回{{ speciesPage ? '物种档案' : tab === '收藏' ? section : tab }}</button>
        </view>

        <view v-else-if="speciesPage">
          <view class="title">{{ speciesPage.chineseName }} · 物种档案</view>
          <view>{{ speciesPage.description }}</view>
          <view v-for="item in bySpecies(speciesPage)" :key="item.id" class="panel" @tap="show(item)">
            {{ item.nickname || item.species.chineseName }} · {{ date(item.capturedAt) }} ›
          </view>
          <button @tap="speciesId = ''">返回营地</button>
        </view>
        <view v-else-if="tab === '营地'">
          <view class="title">{{ book?.catalogPreview ? '预演 · 探索者营地' : '探索者营地' }}</view>
          <view class="line">
            <view class="link" @tap="weatherOpen = !weatherOpen">模拟天气 · {{ weather }} ﹀</view>
            <view v-if="world" class="link" @tap="openBag">背包 · 日光 {{ world.sunlight }} ›</view>
          </view>
          <view v-if="weatherOpen" class="panel">
            <view class="label">本机时间 {{ clock.getHours() }} 时 · 场景模拟，不读取定位或改变战斗数值。</view>
            <view class="grid">
              <button v-for="mode in climateOptions" :key="mode" :class="weatherSetting === mode ? 'gold' : 'light'" @tap="weatherSetting = mode">{{ mode }}</button>
            </view>
          </view>
          <CampScene :weather="weather" :team="team" :empty="phase === 'empty'" @select="show" @open="cards.length ? collection('卡册') : navigate('探索')" />
          <template v-if="phase === 'loading' || phase === 'failed'">
            <view class="panel">{{ phase === 'loading' ? LEDGER_COPY.loading : LEDGER_COPY.failed }}</view>
            <button v-if="phase === 'failed'" :disabled="busy" @tap="pull">{{ LEDGER_COPY.retry }}</button>
          </template>
          <template v-else-if="phase === 'empty' && book?.drafts.length">
            <button @tap="collection('相遇')">继续鉴定 · {{ book.drafts.length }} 份草稿</button>
          </template>
          <template v-else-if="phase === 'empty' || (!owner && !cards.length)">
            <button @tap="navigate('探索')">{{ LEDGER_COPY.emptyCamp }}</button>
            <view class="link centered" @tap="pick('album')">从相册选择 ›</view>
          </template>
          <button v-else @tap="collection('卡册')">{{ team.length ? '更换同行' : '选择同行' }}</button>
          <view class="panel">
            <view v-if="book && pageIds.length" class="line" @tap="collection('图鉴')">
              <text>{{ book.catalogPreview ? '预演 · ' : '' }}物种收藏　{{ found.length }} / {{ pageIds.length }}</text><text>图鉴 ›</text>
            </view>
            <view v-else-if="!owner" class="link" @tap="openLogin">登录后同步你的收藏 ›</view>
            <view v-else>{{ book ? '图鉴准备中' : '正在读取手札' }}</view>
            <view v-if="recent.length" class="discoveries">
              <text class="label">最近发现</text>
              <text v-for="card in recent" :key="card.speciesId" class="link" @tap="speciesId = card.speciesId">{{ card.species.chineseName }}</text>
            </view>
            <view v-else class="label">记录身边的花草，翻开卡片就能找回原照。</view>
          </view>
          <view v-if="cue && phase !== 'loading' && phase !== 'failed'" class="label">{{ cue.next }}{{ cue.reward }}</view>
          <view class="line link" @tap="openChapter('meadow')"><text>第一章 · 初芽原野</text><text>{{ meadowLine }} ›</text></view>
          <view v-if="forestLine" class="line link" @tap="openChapter('forest')"><text>第二章 · 翡翠森林</text><text>{{ forestLine }} ›</text></view>
          <view v-if="attention.length" class="link" @tap="navigate('好友')">好友邀请与待办 · {{ attention.length }} ›</view>
        </view>
        <view v-else-if="tab === '冒险'">
          <view v-if="wetlands.length" class="title">双人秘境</view>
          <FriendCard v-for="contact in wetlands" :key="contact.id" :contact="contact" :cards="cards" :busy="socialBusy" map @change="sync('change',$event)" />
          <view v-if="problem" class="link" @tap="sync()">合作进度未同步，点此重试</view>
          <view v-if="chapters.length > 1" class="grid">
            <button v-for="item in chapters" :key="item.id" :disabled="!item.open" :class="shown === item.id ? 'gold' : 'light'" @tap="pickChapter(item.id)">{{ item.title }}</button>
          </view>
          <view v-if="forestWaiting" class="label">第二章在初芽邮戳之后开放，不必先完成花圃净化。</view>
          <view v-if="cue && world" class="label">{{ cue.next }}{{ cue.reward }}</view>
          <EmeraldForest v-if="shown === 'forest' && world" :world="world" :weather="weather" :busy="busy" @act="act" />
          <FirstMeadow v-else-if="world" :world="world" :cards="cards" :busy="busy" @act="act"
            @collect="openBag" @explore="navigate('探索')" @inspect="inspect" />
          <template v-else-if="phase === 'loading' || phase === 'failed'">
            <view class="title">初芽原野</view>
            <view class="panel">{{ phase === 'loading' ? LEDGER_COPY.adventureLoading : LEDGER_COPY.adventureFailed }}</view>
            <button v-if="phase === 'failed'" :disabled="busy" @tap="pull">{{ LEDGER_COPY.retry }}</button>
          </template>
          <template v-else>
            <view class="title">初芽原野</view>
            <view class="map faded">远山　　☀<view class="path">┈┈┈ ⚑ ┈┈┈</view>营地　　　林间小径</view>
            <view class="panel">第一章 · 失去光的路标。带上第一位伙伴，跟随向导修复小径。</view>
            <button v-if="!owner" @tap="openLogin">登录后继续冒险</button>
          </template>
        </view>
        <view v-else-if="tab === '好友'">
          <template v-if="!owner">
            <view class="title">好友手札</view>
            <view class="panel">邀请朋友合写花页、探索湿地，或和预设阵容切磋。收藏默认仅自己可见。</view>
            <button @tap="openLogin">登录后添加好友</button>
            <button class="light" @tap="navigate('冒险')">前往单人冒险</button>
          </template>
          <view v-else-if="problem" class="warning">
            {{ problem }}
            <button @tap="sync()">重新读取好友手札</button>
          </view>
          <FriendsPage v-else-if="social" :social="social" :cards="cards" :busy="socialBusy" :preview="preview"
            @sync="sync" @train="navigate('冒险')" />
          <view v-else>正在读取好友手札…</view>
        </view>
        <view v-else-if="phase === 'loading' || phase === 'failed'">
          <view class="title">伙伴卡册</view>
          <view class="panel">{{ phase === 'loading' ? LEDGER_COPY.loading : LEDGER_COPY.failed }}</view>
          <button v-if="phase === 'failed'" :disabled="busy" @tap="pull">{{ LEDGER_COPY.retry }}</button>
        </view>
        <view v-else-if="!owner">
          <view class="title">伙伴卡册</view>
          <view class="panel">每次相遇都会留下独立的伙伴和原照。</view>
          <button v-if="authStatus === AuthStatus.Guest" @tap="openLogin">登录后同步手札</button>
          <button v-else @tap="openExplorer">查看账号状态</button>
        </view>
        <view v-else-if="book">
          <view v-if="pageIds.length" class="title">{{ book.catalogPreview ? '预演 · ' : '' }}物种收藏　{{ found.length }} / {{ pageIds.length }}</view>
          <view v-else class="title">{{ book.catalogPreview ? '预演 · ' : '' }}图鉴准备中</view>
          <view v-if="book.catalogVersion !== undefined" class="label">目录第 {{ book.catalogVersion }} 版</view>
          <view v-if="medals.length" class="label"><text v-for="version in medals" :key="version">✦ 第 {{ version }} 版纪念章　</text></view>
          <view v-if="added">{{ book.catalogPreview ? '预演图鉴' : '图鉴' }}新增 {{ added }} 页</view>
          <view class="grid">
            <button :disabled="busy" @tap="pick('camera')">拍下植物</button>
            <button :disabled="busy" @tap="pick('album')">从相册选择</button>
          </view>
          <view class="tabs">
            <button v-for="name in sections" :key="name" :class="name === section ? 'gold' : 'light'" @tap="section = name">{{ name }}</button>
          </view>
          <template v-if="section === '套装' || section === '图鉴'">
            <view v-if="section === '套装'">初遇四季 · 集齐四种植物</view>
            <input v-if="section === '图鉴'" v-model="query" placeholder="搜索中文名、别名、学名或特征" />
            <view v-if="section === '图鉴' && searched && !shelf.length" class="panel">没有匹配的物种。</view>
            <view v-for="item in shelf" :key="item.id" class="panel">
              {{ known(item) ? '✦' : '◇' }} {{ item.chineseName }} · {{ count(item) }} 次相遇
              <view>{{ item.description }}</view>
              <template v-if="section === '图鉴'">
                <view v-for="partner in bySpecies(item)" :key="partner.id" class="link" @tap="show(partner)">{{ partner.nickname || item.chineseName }} · {{ date(partner.capturedAt) }} ›</view>
              </template>
              <button v-if="!known(item)" class="light" :disabled="busy" @tap="pick('camera', item.chineseName)">补上这一页</button>
            </view>
          </template>
          <template v-else>
            <view v-if="section === '相遇'">
              <button v-for="draft in book.drafts" :key="draft.id" :disabled="busy" @tap="resume(draft.id)">继续鉴定 · {{ date(draft.createdAt) }}</button>
            </view>
            <view v-if="phase === 'empty'" class="panel">{{ LEDGER_COPY.emptyBook }}</view>
            <view v-for="item in cards" :key="item.id" class="panel" @tap="show(item)">
              {{ item.species.chineseName }}　{{ item.nickname }}　{{ item.growth }}%
              <view class="label">{{ date(item.capturedAt) }}　查看伙伴与原照 ›</view>
            </view>
          </template>
          <button class="light" :disabled="busy" @tap="run(refresh)">同步手札</button>

        </view>
      </view>
    </scroll-view>
    <view v-if="!bag && !exploring && !selected && !speciesPage" class="dock">
      <button v-for="name in destinations" :key="name" :class="{ current: name === tab, camera: name === '探索' }" @tap="navigate(name)">{{ name }}{{ name === '好友' && attention.length ? ' •' : '' }}</button>
    </view>
  </view>
</template>
<style scoped>
.paper {  box-sizing:border-box; background:#faf4e5; color:#29452e; font-size:28rpx; line-height:1.8; padding:26rpx 36rpx calc(160rpx + env(safe-area-inset-bottom)); }
.label { color:#706348; font-size:24rpx; }
.title { font-weight:bold; font-size:44rpx; margin:20rpx 0; }
.panel,input { background:#fffaf0; border:2rpx solid #d3cbb3; padding:24rpx; border-radius:22rpx; margin:22rpx 0; overflow-wrap:anywhere; }
button { background:#29452e; color:#fffaf0; border-radius:50rpx; font-size:28rpx; margin:16rpx 0; }
.grid { display:grid; grid-template-columns:1fr 1fr; gap:0 18rpx; }
.tabs { display:flex; gap:8rpx; }
.tabs button { flex:1; padding:0; }
.light { background:#dfe7cf; color:#29452e; }
.gold { background:#efc477; color:#29452e; }
.warning { color:#963b20; }
.photo { width:100%; height:440rpx; }
.spirit { margin:84rpx auto; transform:scale(1.8); width:170rpx; pointer-events:none; }
.shell { position:relative; background:#faf4e5; height:100%; }
.viewport { height:100%; }
.header,.profile,.line,.discoveries,.dock { display:flex; align-items:center; justify-content:space-between; }
.profile { max-width:65%; overflow:hidden; white-space:nowrap; }
.badge { display:inline-block; width:60rpx; line-height:60rpx; border-radius:50%; background:#264c3e; color:#fff5cf; text-align:center; margin-right:16rpx; }
.link { padding:12rpx 0; color:#336549; font-weight:600; }
.centered { text-align:center; }
.dock { position:absolute; left:0; right:0; bottom:0; padding:12rpx 20rpx calc(12rpx + env(safe-area-inset-bottom)); background:#fffaf0; border-top:2rpx solid #e1dac8; }
.dock button { margin:0; padding:0; flex:1; background:transparent; color:#53685a; line-height:84rpx; font-size:28rpx; }
button::after { border:0; }
.dock .current { font-weight:bold; background:#dfe9d5; color:#254936; }
.dock .camera { background:#efc477; color:#29452e; margin:0 10rpx; font-weight:bold; }
.map { background:linear-gradient(#c3e7de,#b4cf8e); border-radius:32rpx; text-align:center; padding:60rpx; }
.path { text-align:center; font-size:50rpx; color:#815731; }
.faded { filter:grayscale(1); }
.colors { font-size:34rpx; text-align:center; padding:40rpx 0; }
.commemorative { border:8rpx double #a58136; background:linear-gradient(#fff7d9,#d9e9cf); }
button[disabled] { color:#665f52; background:#e9e5d4; }
</style>
