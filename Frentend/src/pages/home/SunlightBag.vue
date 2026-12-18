<script setup lang="ts">
import { computed, getCurrentInstance, ref, onUnmounted, watch } from 'vue'
import { brightness, type World, type Action } from './world'
import type { Companion } from '../prototype/cloud'

const props = defineProps<{ world: World; cards: Companion[]; busy: boolean; partner: string; initial: string }>()
const emit = defineEmits<{ act: [input: Action]; close: [] }>()
const selected = ref(props.partner)
const target = computed(() => props.cards.find(c => c.id === selected.value))
const light = ref<number>()
const checking = ref(false)
const message = ref('')
const page = getCurrentInstance()?.proxy
let live = true
onUnmounted(() => { live = false })

watch(() => props.world.sunlight, (value, previous) => {
  light.value = undefined
  message.value = value > previous ? '日光已收入背包，可稍后使用。' : '已使用一份日光。'
})

async function measure(path: string) {
  checking.value = true
  message.value = ''
  light.value = undefined
  try {
    const score = await new Promise<number>((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('timeout')), 8000)
      function done(data: ArrayLike<number>) {
        clearTimeout(timeout)
        resolve(brightness(data))
      }
      // #ifdef H5
      const image = new Image()
      image.onerror = reject
      image.onload = () => {
        const canvas = document.createElement('canvas')
        canvas.width = canvas.height = 32
        const ctx = canvas.getContext('2d')
        if (!ctx) { reject(); return }
        ctx.drawImage(image, 0, 0, 32, 32)
        done(ctx.getImageData(0, 0, 32, 32).data)
      }
      image.src = path
      // #endif
      // #ifdef MP-WEIXIN
      const context = uni.createCanvasContext('sample', page)
      context.drawImage(path, 0, 0, 32, 32)
      context.draw(false, () => {
        uni.canvasGetImageData({
          canvasId: 'sample', x: 0, y: 0, width: 32, height: 32,
          success: res => done(res.data), fail: reject
        }, page)
      })
      // #endif
    })
    if (!live) return
    light.value = score
    message.value = score >= 110 ? '找到一束光，可以收入背包。' : '画面偏暗，试试窗边地面上的光斑。'
  } catch {
    message.value = '无法读取光线，请换一张照片。'
  } finally { checking.value = false }
}

function choose(source: 'album' | 'camera') {
  uni.chooseImage({
    count: 1, sourceType: [source],
    success: res => {
      const file = typeof res.tempFilePaths === 'string' ? res.tempFilePaths : res.tempFilePaths[0]
      if (file && live) void measure(file)
    },
    fail: err => { if (!err.errMsg.includes('cancel')) message.value = '取图失败，可改用相册。' }
  })
}

function storeLight() {
  if (light.value !== undefined && light.value >= 110) emit('act', {action:'collect',light:light.value})
}
</script>

<template>
  <view>
    <view class="heading">日光背包 · {{ world.sunlight }} 份</view>
    <view class="sample"><view class="glow" /><view class="shadow" /></view>
    <view>观察地面的光斑或透光的树叶。不要直视或拍摄太阳。</view>
    <view class="note">只在本机判断亮度，入包时仅提交亮度值。今天还可采集 {{ world.remaining }} 次。</view>
    <view v-if="world.remaining">
      <button v-if="initial && light === undefined && !message" :disabled="checking || busy" @tap="measure(initial)">检测刚才选的照片</button>
      <view class="row">
        <button :disabled="checking || busy" @tap="choose('camera')">拍摄光斑</button>
        <button class="pale" :disabled="checking || busy" @tap="choose('album')">从相册选择</button>
      </view>
    </view>
    <view class="note">{{ checking ? '观察光线中…' : message }}</view>
    <button v-if="world.remaining && light !== undefined && light >= 110" :disabled="busy" @tap="storeLight">收入背包</button>
    <view v-if="target && target.growth === 100">这位伙伴已成熟，剩余日光会留在背包。</view>
    <template v-if="world.sunlight && cards.length">
      <view class="heading">选择滋养对象</view>
      <button v-for="card in cards" :key="card.id" :disabled="card.growth === 100 || busy"
        :class="{ pale: selected !== card.id }" @tap="selected = card.id">
        {{ card.nickname || card.species.chineseName }} · {{ card.growth }}%
      </button>
      <button v-if="target && target.growth < 100" :disabled="busy" @tap="emit('act', { action:'nourish', ids:[selected] })">确认使用 1 份 · 成长加快 60 秒</button>
    </template>
    <button class="pale" :disabled="busy" @tap="emit('close')">{{ partner ? '返回伙伴' : '返回' }}</button>
    <!-- #ifdef MP-WEIXIN -->
    <canvas canvas-id="sample" style="position:fixed;left:-100px;top:0;width:32px;height:32px" />
    <!-- #endif -->
  </view>
</template>

<style scoped>
.heading { font-size:36rpx; font-weight:bold; margin:22rpx 0; }
.sample { background:linear-gradient(130deg,#567b5b,#acb87b); position:relative; height:180rpx; border-radius:24rpx; margin-bottom:20rpx; overflow:hidden; }
.glow,.shadow { position:absolute; height:85rpx; width:240rpx; transform:rotate(-16deg); border-radius:50%; }
.glow { top:42rpx; left:23%; background:#ffe899; box-shadow:0 0 36rpx #fff1a2; }
.shadow { top:-25rpx; left:8%; background:#395e42; border-radius:90% 0; box-shadow:338rpx 156rpx 0 #486545; }
.note { font-size:26rpx; color:#785625; margin:14rpx 0; }
.row { display:flex; gap:12rpx; }.row button { flex:1; }
button { background:#294c39; color:#fff9e7; font-size:28rpx; margin:16rpx 0; border-radius:44rpx; }
.pale { background:#e1ead2; color:#254638; }
button[disabled] { background:#eee7d6; color:#635c47; }
</style>
