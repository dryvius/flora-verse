<script setup lang="ts">
import { onShow, onHide, onUnload } from '@dcloudio/uni-app'
import { useAuthState } from '@/composables/useAuthState'
import { AuthStatus } from '@/enums/auth-status'
import { readStorage, writeStorage } from '@/utils/storage'
import { retainPhoto } from './photos'
import StoredPhoto from './StoredPhoto.vue'
import type { Archive, Draft } from './journal'
import { computed, ref, watch } from 'vue'
import { plants, tabs, useJournal } from './journal'

const enabled = import.meta.env.DEV
const { authStatus, profile } = useAuthState()
const identity = computed(() => authStatus.value === AuthStatus.Guest ? 'guest'
  : authStatus.value === AuthStatus.Authenticated && profile.value ? 'user-' + profile.value.id : '')
const owner = ref('')
const key = computed(() => 'floraverse.p1.v1.' + owner.value)
const blocked = ref(false)
let snapshot = 'null'
const { tab, exploring, photo, cards, company, selected, replacing, recent,
  navigate, confirm, toggleCompany, replace, selectedId, drafts, restore, tick,
  error, saveDraft, rename } = useJournal(data => {
    if (blocked.value || !owner.value) throw new Error('不可写')
    if (JSON.stringify(readStorage(key.value)) !== snapshot) {
      blocked.value = true
      throw new Error('其他页面已更新手札')
    }
    const next = JSON.stringify(data)
    writeStorage(key.value, JSON.parse(next))
    snapshot = next
  })
watch(identity, id => {
  if (!enabled || blocked.value) return
  if (owner.value) {
    blocked.value = true
    return
  }
  if (!id) return
  owner.value = id
  try {
    const data = readStorage<Archive>(key.value)
    snapshot = JSON.stringify(data)
    if (data !== null) restore(data)
    tick()
  } catch { blocked.value = true }
}, { immediate: true, flush: 'sync' })
let timer: ReturnType<typeof setInterval> | undefined
function stop() { clearInterval(timer) }
onShow(() => {
  stop()
  if (!enabled || blocked.value) return
  tick()
  timer = setInterval(() => { if (!blocked.value) tick() }, 5000)
})
onHide(stop)
onUnload(() => { stop(); blocked.value = true })

const newest = computed(() => [...cards.value].reverse())
const nickname = ref('')
const reviewing = ref(false)
const saving = ref(false)
const retained = ref<Draft>()
const fromDraft = ref(false)
let pickedAt = 0
function date(time: number) { return new Date(time).toLocaleString() }
function resume(draft: Draft) {
  navigate('探索')
  retained.value = draft
  fromDraft.value = true
  photo.value = draft.photo
  candidate.value = '向日葵'
  cameraError.value = ''
}
const candidate = ref<string>('向日葵')
const flipped = ref(false)
const invitation = ref<'待回应' | '合写中' | '已婉拒' | '已点亮黄色'>('待回应')
const restored = ref(false)
const cameraError = ref('')
const inCompany = computed(() => company.value.some(item => item.id === selected.value?.id))
const yellow = computed(() => recent.value.some(item => ['蒲公英', '向日葵'].includes(item.name)))
watch(selectedId, () => {
  flipped.value = false
  reviewing.value = false
  nickname.value = selected.value?.nickname ?? ''
})

function choose(source: 'camera' | 'album') {
  cameraError.value = ''
  uni.chooseImage({
    count: 1,
    sourceType: [source],
    success: result => {
      if (!exploring.value || blocked.value) return
      retained.value = undefined
      fromDraft.value = false
      pickedAt = Date.now()
      const paths = result.tempFilePaths
      photo.value = typeof paths === 'string' ? paths : paths[0] ?? ''
    },
    fail: error => {
      if (!error.errMsg.includes('cancel')) cameraError.value = '无法取图，请检查权限或换一种方式。'
    }
  })
}

function explore() {
  retained.value = undefined
  fromDraft.value = false
  navigate('探索')
  candidate.value = '向日葵'
  choose('camera')
}

async function save(asDraft: boolean) {
  const plant = plants.find(item => item.name === candidate.value)
  if (!plant || !photo.value || saving.value || blocked.value) return
  saving.value = true
  cameraError.value = ''
  try {
    if (!retained.value) retained.value = { photo: await retainPhoto(photo.value), pickedAt }
    if (blocked.value) return
    if (asDraft) saveDraft(retained.value)
    else confirm(plant, retained.value)
  } catch {
    cameraError.value = '照片未保存，请检查本机空间后重试。'
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <view v-if="enabled" class="paper">
    <view class="kicker">FLORAVERSE　/　P1 · {{ owner === 'guest' ? '本机游客手札' : '本机个人手札' }}</view>
    <view v-if="error">{{ error }}</view>
    <view v-if="blocked">账号或存档已变化，请从营地重新打开手札。</view>
    <view v-else-if="authStatus === AuthStatus.Unavailable">账号暂不可用，请返回营地重试。</view>
    <view v-else-if="!owner">正在读取本机手札…</view>
    <template v-else>
    <view v-if="exploring">
      <view class="title">探索 · 记录植物</view>
      <template v-if="photo">
        <StoredPhoto v-if="retained" :asset="retained.photo" />
        <image v-else class="photo" mode="aspectFit" :src="photo" />
        <view>手选模拟候选 · 仅存本机</view>
        <view v-if="candidate === '向日葵'">观察线索 · 宽大粗糙的叶片，花盘外围有黄色舌状花。</view>
        <view>{{ recent.some(item => item.name === candidate) ? '已发现，确认将新增一位伙伴' : '尚未收录' }}</view>
        <view class="row">
          <button v-for="plant in plants" :key="plant.name" :class="{ active: candidate === plant.name }"
            @tap="candidate = plant.name">{{ plant.name }}</button>
        </view>
        <button class="active" :disabled="saving" @tap="save(false)">确认收录 · {{ candidate }}</button>
        <button v-if="!fromDraft" :disabled="saving" @tap="save(true)">不确定，暂存待鉴定</button>
      </template>
      <view v-else class="panel">让花朵和叶片都留在画面里。</view>
      <view>{{ cameraError }}</view>
      <view class="row">
        <button :disabled="saving" @tap="choose('camera')">拍照</button>
        <button :disabled="saving" @tap="choose('album')">从相册选择</button>
      </view>
      <button :disabled="saving" @tap="navigate(tab)">取消，返回{{ tab }}</button>
    </view>

    <view v-else-if="selected">
      <view class="title">{{ selected.name }} · № {{ selected.number }}</view>
      <view class="card" @tap="flipped = !flipped">
        <template v-if="flipped">
          <StoredPhoto :asset="selected.photo" />
          <view>收录于 {{ date(selected.confirmedAt) }}</view>
          <view>相遇原照 · 翻回正面 ↻</view>
        </template>
        <template v-else>
          <view>{{ selected.sequence === 1 ? '首次发现' : '第 ' + selected.sequence + ' 次遇见' }}</view>
          <view class="portrait">{{ reviewing || selected.growth < 100 ? '🌱' : selected.icon }}</view>
          <view>{{ selected.nickname }} · {{ reviewing ? '幼苗回顾' : selected.growth === 100 ? '成熟体' : '幼苗体' }} · 翻看原照 ↻</view>
          <view>专属形象绘制中</view>
        </template>
      </view>
      <view class="line"><view class="fill" :style="{width: selected.growth + '%'}" /></view>
      <view>成长 {{ selected.growth }}% · 离线也会自然成长</view>
      <button v-if="selected.growth === 100 && !flipped" @tap="reviewing = !reviewing">{{ reviewing ? '查看成熟体' : '回看幼苗' }}</button>
      <view class="row">
        <input v-model="nickname" maxlength="12" placeholder="给伙伴取名" />
        <button @tap="rename(nickname)">保存昵称</button>
      </view>
      <template v-if="replacing">
        <view>同行已满，选择要换下的伙伴</view>
        <button v-for="item in company" :key="item.id" @tap="replace(item.id)">
          {{ item.icon }} {{ item.name }} № {{ item.id }}
        </button>
        <button @tap="replacing = false">取消替换</button>
      </template>
      <template v-else>
        <button class="active" @tap="toggleCompany">{{ inCompany ? '取消同行' : '设为同行' }}</button>
        <view class="row">
          <button @tap="explore">继续拍摄</button>
          <button @tap="navigate('收藏')">查看收藏</button>
        </view>
        <button @tap="navigate(tab)">返回{{ tab }}</button>
      </template>
    </view>

    <template v-else>
      <view v-if="tab === '营地'">
        <view class="title">探索者营地</view>
        <view class="scene">
          <view class="tent">⛺</view>
          <view class="party">
            <view v-for="item in company" :key="item.id" class="partner" @tap="selected = item">
              <view class="icon">{{ item.growth === 100 ? item.icon : '🌱' }}</view>{{ item.nickname || item.name }}
            </view>
            <view v-if="!company.length" class="icon">{{ cards.length ? '📕' : '📖' }}</view>
          </view>
        </view>
        <button v-if="!cards.length" class="active" @tap="explore">拍下第一株植物</button>
        <button v-else class="active" @tap="navigate('收藏')">{{ company.length ? '更换同行' : '选择同行' }}</button>
        <view class="panel" @tap="navigate('收藏')">
          物种收藏　{{ recent.length }} / {{ plants.length }}　　 卡册 ›
          <view class="line"><view class="fill" :style="{ width: recent.length / plants.length * 100 + '%' }" /></view>
          <view v-if="!cards.length">手札还是空的，去发现第一位伙伴吧。</view>
          <view v-else>最近发现　<text v-for="item in recent.slice(0, 3)" :key="item.name"
            @tap.stop="selected = item">{{ item.icon }} {{ item.name }}　</text></view>
        </view>
        <button @tap="navigate('冒险')">初芽原野 · {{ restored ? '小径已复绿' : '褪色的路标' }} ›</button>
        <button v-if="invitation === '待回应'" @tap="navigate('好友')">小满邀请你合写七色花页 ›</button>
      </view>

      <view v-else-if="tab === '收藏'">
        <view class="title">伙伴卡册 · {{ cards.length }} 次相遇</view>
        <view v-if="!cards.length" class="panel">还没有卡片。拍下植物，确认后就能在这里翻看原照。</view>
        <view class="grid">
          <view v-for="item in newest" :key="item.id" class="panel" @tap="selected = item">
            <view class="icon">{{ item.growth === 100 ? item.icon : '🌱' }}</view>{{ item.nickname || item.name }} · 第 {{ item.sequence }} 次相遇
          </view>
        </view>
        <view v-if="drafts.length" class="panel">
          待鉴定 · {{ drafts.length }}
          <button v-for="draft in drafts" :key="draft.photo" @tap="resume(draft)">继续鉴定 · {{ date(draft.pickedAt) }}</button>
        </view>
        <button @tap="explore">再去探索</button>
      </view>

      <view v-else-if="tab === '冒险'">
        <view class="title">第一章 · 初芽原野</view>
        <view class="scene map" :class="{ faded: !restored }">
          <view>⛰️　🌲　☀️</view>
          <view>　　　 ⋰　</view>
          <view>　{{ restored ? '🌱' : '🪧' }}　🌳</view>
          <view>　⋰　　　　</view>
          <view>⛺　　　　</view>
        </view>
        <view v-if="restored" class="panel">光落在路标上，小径冒出了新芽。下次散步，找找朝向太阳的叶片吧。</view>
        <button v-else-if="!cards.length" @tap="explore">收录第一位伙伴，开启小径</button>
        <template v-else>
          <view class="panel">向导举起一片叶子。路标褪了色，试着把阳光引过去。</view>
          <button class="active" @tap="restored = true">转动叶片，照亮路标</button>
        </template>
      </view>

      <view v-else>
        <view class="title">好友 · 七色花页</view>
        <view class="panel">
          小满的模拟邀请 · {{ invitation }}
          <view class="colors">🔴 🟠 {{ invitation === '已点亮黄色' ? '🟡' : '⚪' }} 🟢 🔵 🟦 🟣</view>
          <view v-if="invitation === '待回应'">「我找到了红花，一起补上黄色吧！」只记录颜色贡献，不分享原照。</view>
        </view>
        <template v-if="invitation === '待回应'">
          <button class="active" @tap="invitation = '合写中'">接受邀请</button>
          <button @tap="invitation = '已婉拒'">婉拒</button>
        </template>
        <template v-if="invitation === '合写中'">
          <button v-if="yellow" @tap="invitation = '已点亮黄色'">用收藏点亮黄色</button>
          <button v-else @tap="explore">去寻找向日葵或蒲公英</button>
        </template>
      </view>
      <view class="dock">
        <button v-for="name in tabs" :key="name" :class="{ active: name === tab, shutter: name === '探索' }"
          @tap="name === '探索' ? explore() : navigate(name)">{{ name }}</button>
      </view>
    </template>
    </template>
  </view>
  <view v-else>试玩仅在开发模式开放</view>
</template>

<style scoped>
.paper { min-height: 100vh; padding: 40rpx 36rpx calc(165rpx + env(safe-area-inset-bottom)); box-sizing: border-box;
  background: linear-gradient(#f6ebd0,#faf4e5 45%); color: #29452e; font-size: 28rpx; line-height: 1.7; }
.kicker { font-size: 22rpx; letter-spacing: 3rpx; color: #69674d; }
.title { font-size: 46rpx; font-weight: bold; margin: 10rpx 0 26rpx; }
.scene { border-radius: 36rpx; text-align: center; padding: 36rpx 0;
  background: radial-gradient(circle at 75% 18%,#ffe5a1 6%,transparent 6.5%),
    radial-gradient(ellipse 95% 57% at 25% 96%,#bacc89 99%,transparent),
    radial-gradient(ellipse 90% 65% at 96% 90%,#8aac87 99%,transparent),linear-gradient(#aed6d2,#fff0c8); }
.tent { font-size: 106rpx; line-height: 1.2; }
.partner,.grid .panel { overflow-wrap:anywhere; }
.row input { min-width:0; flex:1; padding:12rpx; background:#fffaf0; }
.party,.row,.dock { display:flex; align-items:center; justify-content:center; gap: 12rpx; }
.partner { width: 30%; font-weight: bold; }
.icon { font-size: 98rpx; line-height: 1.4; }
.partner:only-child .icon { font-size: 136rpx; }
.panel,.card { border: 2rpx solid #c6c6a4; padding: 28rpx; background: #fffaf0; border-radius: 24rpx; margin: 22rpx 0; }
.line { height: 10rpx; background:#ece5d2; margin: 20rpx 0; }
.fill { height: 100%; background:#d9a347; }
button { background:#e3e8d2; color:#29452e; margin: 18rpx 0; font-size: 28rpx; border-radius: 40rpx; }
button::after { border: 0; }
.active { background:#29452e; color:#faf4e5; }
.row button,.dock button { flex:1; padding:0; font-size:25rpx; }
.dock { position:fixed; bottom:0; left:0; right:0; background:#fffaf0; padding: 10rpx 24rpx calc(10rpx + env(safe-area-inset-bottom)); box-shadow:0 -8rpx 24rpx #29452e12; }
.shutter { background:#f2c16c; font-weight:bold; line-height:3.5; border-radius:50rpx; }
.grid { display:grid; grid-template-columns:1fr 1fr; gap:18rpx; text-align:center; }
.grid .panel { margin:0; }
.card { text-align:center; border: 8rpx double #d9a347; }
.photo,.portrait { width:100%; height:480rpx; }
.portrait { line-height:480rpx; font-size:210rpx; }
.map { font-size:46rpx; line-height:1.35; }
.faded { filter:grayscale(1); }
.colors { margin:24rpx 0; font-size:32rpx; }
</style>

