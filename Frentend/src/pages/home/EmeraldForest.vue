<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue'
import { onHide } from '@dcloudio/uni-app'
import {
  LEAVES,
  canopyStage,
  forestAct,
  forestComplete,
  forestGuide,
  forestPayload,
  forestReward,
  forestSceneCopy,
  forestStep,
  meadowReady,
  type CanopyStage,
  type ForestLight,
  type ForestReward,
  type LeafShape,
} from './forest'
import type { Action, World } from './world'

const props = defineProps<{ world: World; weather: string; busy: boolean }>()
const emit = defineEmits<{ act: [action: Action] }>()

const guided = ref(false)
const miss = ref('')
const playing = ref(false)
const quiet = ref('')

const ready = computed((): boolean => meadowReady(props.world))
const reward = computed((): ForestReward | undefined => forestReward(props.world))
const puzzle = computed((): boolean => ready.value && !forestComplete(props.world))
const stage = computed((): CanopyStage => canopyStage(props.world))
const step = computed((): 0 | 1 | 2 => forestStep(props.world))
const scene = computed((): ForestLight => forestSceneCopy(props.world, props.weather))
const sceneClass = computed((): string[] => [`stage-${stage.value}`, scene.value.mood])
const shadowClass = computed((): string => `cast-${step.value}`)
const stepTitle = computed((): string => `树荫里的第 ${step.value + 1} 片叶子`)
const guideText = computed((): string => forestGuide(props.world))
const listenLabel = computed((): string => playing.value ? '正在听鸟鸣' : '听鸟鸣')

watch(() => props.world.forestStep, (): void => {
  miss.value = ''
})

function choose(shape: LeafShape): void {
  if (props.busy || !puzzle.value) return
  const result = forestAct(props.world, shape)
  if (!result.accepted) {
    miss.value = result.explain
    return
  }
  miss.value = ''
  emit('act', forestPayload(result.action))
}

function ask(): void {
  guided.value = true
}

type Birds = UniNamespace.InnerAudioContext
let birds: Birds | undefined
let ticket = 0

function listen(): void {
  const rewardNow = reward.value
  if (!rewardNow) return
  release()
  quiet.value = ''
  const mine = ticket
  const ctx = uni.createInnerAudioContext()
  ctx.autoplay = false
  ctx.loop = false
  ctx.src = rewardNow.birds
  ctx.onEnded((): void => {
    if (mine !== ticket) return
    playing.value = false
  })
  ctx.onError((): void => {
    if (mine !== ticket) return
    playing.value = false
    quiet.value = '鸟鸣没有响起，可以再点一次。'
  })
  birds = ctx
  playing.value = true
  ctx.play()
}

function release(): void {
  ticket += 1
  playing.value = false
  const ctx = birds
  birds = undefined
  if (!ctx) return
  ctx.stop()
  ctx.destroy()
}

onHide(release)
onUnmounted(release)
</script>

<template>
  <view>
    <view class="chapter">第二章　/　万物之庭</view>
    <view class="title">翡翠森林</view>
    <view class="grove" :class="sceneClass">
      <view class="sky" />
      <view class="sun" />
      <view class="moon" />
      <view class="shaft a" />
      <view class="shaft b" />
      <view class="mist" />
      <view class="canopy back" />
      <view class="canopy middle" />
      <view class="sprig one" />
      <view class="sprig two" />
      <view class="sprig three" />
      <view class="trunk one" />
      <view class="trunk two" />
      <view class="trunk three" />
      <view class="canopy front" />
      <view class="rain" />
      <view class="floor" />
      <view class="fern left" />
      <view class="fern right" />
      <view class="sprout a" />
      <view class="sprout b" />
      <view class="sprout c" />
      <view v-if="puzzle" class="cast" :class="shadowClass" />
      <view class="drop one" />
      <view class="drop two" />
      <view class="drop three" />
      <view class="flock">
        <view class="bird" />
        <view class="bird far" />
      </view>
      <view class="shade" />
      <view class="badge">{{ scene.mark }}</view>
    </view>
    <view class="note">{{ scene.clue }}</view>

    <view v-if="!ready" class="box">
      <view class="heading">林缘还关着</view>
      初芽原野的小径复绿后就可以进来。花圃净化不是这一章的门槛。
      <button class="pale" @tap="ask">请向导解答</button>
      <view v-show="guided" class="note">{{ guideText }}</view>
    </view>

    <view v-else-if="reward" class="box">
      <view class="heading">{{ reward.stamp }}</view>
      林冠重新合上，鸟鸣回到叶隙里。这枚邮戳留在账号上，再次进入仍然在。
      <view class="heading">散步线索</view>
      <view class="note">{{ reward.walk }}</view>
      <button :disabled="busy" @tap="listen">{{ listenLabel }}</button>
      <view v-show="quiet" class="note">{{ quiet }}</view>
      <button class="pale" @tap="ask">请向导解答</button>
      <view v-show="guided" class="note">{{ guideText }}</view>
    </view>

    <view v-else class="box">
      <view class="heading">{{ stepTitle }}</view>
      点中和地上叶影相符的叶片。认错只留在这一页，不消耗日光，也不改动伙伴。
      <view class="leaves">
        <view v-for="leaf in LEAVES" :key="leaf.shape" class="pick" :class="{ idle: busy }" @tap="choose(leaf.shape)">
          <view v-if="leaf.shape === 'broad'" class="glyph broad"><view class="plate" /><view class="rib" /></view>
          <view v-else-if="leaf.shape === 'needle'" class="glyph needle"><view class="quill" /><view class="quill" /><view class="quill" /></view>
          <view v-else class="glyph split"><view class="finger" /><view class="finger" /><view class="finger" /><view class="stem" /></view>
          <text>{{ leaf.name }}</text>
        </view>
      </view>
      <view v-show="miss" class="explain">{{ miss }}</view>
      <button class="pale" @tap="ask">请向导解答</button>
      <view v-show="guided" class="note">{{ guideText }}</view>
    </view>
  </view>
</template>

<style scoped>
.title { font-size:46rpx; font-weight:bold; margin-bottom:16rpx; }
.chapter,.note { font-size:25rpx; color:#675f44; line-height:1.7; }
.heading { font-size:32rpx; font-weight:bold; overflow-wrap:anywhere; }
.box { background:#fffcf4; padding:26rpx; margin:22rpx 0; border:2rpx solid #d8ceb4; border-radius:24rpx; overflow-wrap:anywhere; }
button { background:#294c39; color:#fff9e7; font-size:27rpx; margin:16rpx 0; border-radius:44rpx; }
button::after { border:0; }
button[disabled] { background:#ece7da; color:#655e52; }
.pale { background:#e1ead2; color:#254638; }
.explain { color:#8a3e24; background:#fff1df; padding:16rpx 18rpx; border-radius:16rpx; font-size:25rpx; line-height:1.6; }

.grove { position:relative; height:460rpx; overflow:hidden; border-radius:32rpx; background:#d5ebe3; }
.sky,.sun,.moon,.shaft,.mist,.canopy,.sprig,.trunk,.rain,.floor,.fern,.sprout,.cast,.drop,.flock,.bird,.shade,.badge,.plate,.rib,.quill,.finger,.stem { position:absolute; }
.sky { left:0; right:0; top:0; bottom:0; }
.sunny .sky { background:linear-gradient(#7ec3be 0%, #d7f0c2 52%, #f4e4b4 100%); }
.rainy .sky { background:linear-gradient(#607f8d 0%, #9eb8b8 55%, #c5d4c6 100%); }
.night .sky { background:linear-gradient(#10192f 0%, #1d3554 58%, #163333 100%); }
.sun { width:74rpx; height:74rpx; right:48rpx; top:34rpx; border-radius:50%; background:#fff3c4; box-shadow:0 0 0 16rpx #fff6cf40, 0 0 36rpx #ffe7a2; opacity:0; }
.sunny .sun { opacity:1; }
.moon { width:52rpx; height:52rpx; right:70rpx; top:46rpx; border-radius:50%; background:#f7f9ff; box-shadow:16rpx -8rpx 0 -8rpx #10192f, 0 0 26rpx #d7e6ff; opacity:0; }
.night .moon { opacity:1; }
.shaft { top:-20rpx; width:34rpx; height:280rpx; background:linear-gradient(#fff4c4d0, #fff4c400); transform:skewX(-18deg); opacity:0; }
.shaft.a { left:30%; }
.shaft.b { left:62%; width:18rpx; }
.sunny .shaft { opacity:.9; }
.night .shaft { opacity:.22; background:linear-gradient(#d5e4ffcc, #d5e4ff00); }
.mist { left:0; right:0; top:150rpx; height:90rpx; background:linear-gradient(#ffffff00, #ffffff55, #ffffff00); opacity:.35; }
.rainy .mist { opacity:.8; background:linear-gradient(#d5e4e600, #e7f1eeaa, #d5e4e600); }

.canopy { left:-12%; width:124%; border-radius:50%; }
.back { top:86rpx; height:210rpx; }
.middle { top:150rpx; height:180rpx; }
.front { top:214rpx; height:150rpx; }
.stage-0 .back { background:#8d9288; }
.stage-0 .middle { background:#767c72; }
.stage-0 .front { background:#626860; }
.stage-1 .back { background:linear-gradient(#43b57a, #1c7348); }
.stage-1 .middle { background:#7b8476; }
.stage-1 .front { background:#626860; }
.stage-2 .back { background:linear-gradient(#5ecf8e, #1a7a4c); }
.stage-2 .middle { background:linear-gradient(#2f9d64, #176844); }
.stage-2 .front { background:#7c8676; }
.stage-3 .back { background:linear-gradient(#6ee0a0, #12824a); }
.stage-3 .middle { background:linear-gradient(#34b072, #0d6840); }
.stage-3 .front { background:linear-gradient(#1f8f58, #0b5734); }

.sprig { width:26rpx; height:16rpx; border-radius:0 80% 0 80%; background:#c5d2b8; opacity:.2; }
.sprig.one { left:22%; top:168rpx; transform:rotate(18deg); }
.sprig.two { left:48%; top:132rpx; transform:rotate(-12deg); }
.sprig.three { right:18%; top:156rpx; transform:rotate(24deg); }
.stage-1 .sprig { opacity:.55; background:#8dcea0; }
.stage-2 .sprig { opacity:.8; background:#b7ebc4; }
.stage-3 .sprig { opacity:1; background:#d8ffe4; }

.trunk { bottom:78rpx; width:26rpx; border-radius:14rpx 14rpx 0 0; background:linear-gradient(#6d4b33, #3c291c); }
.trunk.one { left:16%; height:168rpx; }
.trunk.two { left:47%; width:34rpx; height:230rpx; }
.trunk.three { right:14%; height:150rpx; }
.night .trunk { background:linear-gradient(#3a2a20, #1b120e); }

.rain { left:0; right:0; top:0; bottom:0; opacity:0; background:repeating-linear-gradient(108deg, transparent 0 14rpx, #e9f7ff73 15rpx 17rpx, transparent 18rpx 34rpx); }
.rainy .rain { opacity:1; }
.floor { left:-8%; right:-8%; bottom:-30rpx; height:150rpx; border-radius:50% 50% 0 0; }
.stage-0 .floor { background:linear-gradient(#8d907c, #55594e); }
.stage-1 .floor { background:linear-gradient(#83986a, #465c40); }
.stage-2 .floor { background:linear-gradient(#6f9456, #3b5a36); }
.stage-3 .floor { background:linear-gradient(#5f9a48, #23482c); }
.night .floor { filter:brightness(.72); }
.fern { bottom:92rpx; border-left:16rpx solid transparent; border-right:16rpx solid transparent; border-bottom:42rpx solid #68745c; }
.fern.left { left:8%; }
.fern.right { right:10%; border-bottom-width:54rpx; }
.stage-2 .fern,.stage-3 .fern { border-bottom-color:#2f8a4e; }
.sprout { bottom:108rpx; width:16rpx; border-radius:16rpx 16rpx 4rpx 4rpx; background:#9aaa86; opacity:.35; }
.sprout.a { left:28%; height:28rpx; }
.sprout.b { left:70%; height:36rpx; }
.sprout.c { left:58%; height:22rpx; }
.stage-1 .sprout { opacity:.7; background:#8ec87a; }
.stage-2 .sprout { opacity:.9; background:#49a864; }
.stage-3 .sprout { opacity:1; background:#1f8a4c; height:48rpx; }

.cast { bottom:96rpx; left:36%; background:#14241ccc; }
.sunny .cast { opacity:.85; }
.rainy .cast { opacity:.5; }
.night .cast { opacity:.32; }
.cast-0 { width:150rpx; height:42rpx; margin-left:-20rpx; border-radius:50%; }
.cast-1 { width:14rpx; height:78rpx; border-radius:12rpx; box-shadow:26rpx 8rpx 0 #14241ccc, 52rpx -4rpx 0 #14241ccc; }
.cast-2 { width:30rpx; height:64rpx; border-radius:40% 40% 46% 46%; transform:rotate(-8deg); box-shadow:-32rpx 12rpx 0 #14241ccc, 32rpx 14rpx 0 #14241ccc; }
.drop { width:12rpx; height:16rpx; border-radius:50%; background:#f4fbff; opacity:0; }
.drop.one { left:40%; bottom:118rpx; }
.drop.two { left:52%; bottom:104rpx; }
.drop.three { left:63%; bottom:122rpx; }
.rainy .drop { opacity:.95; box-shadow:0 8rpx 0 #ffffff88; }
.flock { left:24%; top:48rpx; opacity:0; }
.stage-3 .flock { opacity:1; }
.bird { width:22rpx; height:8rpx; border-top:4rpx solid #16382c; border-radius:50%; transform:rotate(-12deg); }
.bird.far { left:46rpx; top:16rpx; transform:rotate(10deg) scale(.8); }
.night .bird { border-top-color:#d7e7ff; }
.shade { left:0; right:0; top:0; bottom:0; background:linear-gradient(#0000 55%, #10201824); }
.night .shade { background:linear-gradient(#0000 20%, #060b1490); }
.badge { left:16rpx; top:16rpx; background:#fffaf0eb; color:#3c4a38; font-size:22rpx; padding:4rpx 14rpx; border-radius:20rpx; }
.night .badge { background:#101820d0; color:#e7eef4; }

.leaves { display:flex; gap:12rpx; }
.pick { flex:1; display:flex; flex-direction:column; align-items:center; margin:12rpx 0; padding:12rpx 0 8rpx; background:#f3f7ec; color:#234033; border:2rpx solid #c9d6be; border-radius:24rpx; line-height:1.4; }
.idle { opacity:.55; }
.glyph { position:relative; width:100%; height:128rpx; }
.plate { width:76rpx; height:104rpx; left:50%; margin-left:-38rpx; top:8rpx; border-radius:72% 78% 68% 60%; background:linear-gradient(#8ed48a, #1d6b40); transform:rotate(-14deg); }
.rib { width:4rpx; height:86rpx; left:50%; top:18rpx; background:#e7f6d6; }
.quill { width:10rpx; height:104rpx; top:12rpx; border-radius:12rpx; background:linear-gradient(#b7d98a, #245c38); }
.needle .quill:nth-child(1) { left:30%; transform:rotate(-16deg); }
.needle .quill:nth-child(2) { left:47%; }
.needle .quill:nth-child(3) { left:62%; transform:rotate(18deg); }
.finger { width:26rpx; height:74rpx; top:10rpx; border-radius:40rpx 40rpx 12rpx 12rpx; background:linear-gradient(#8bc97e, #1c693c); }
.split .finger:nth-child(1) { left:16%; transform:rotate(-28deg); }
.split .finger:nth-child(2) { left:50%; margin-left:-13rpx; height:90rpx; }
.split .finger:nth-child(3) { right:16%; transform:rotate(28deg); }
.stem { width:8rpx; height:34rpx; left:50%; margin-left:-4rpx; bottom:4rpx; background:#2c5a34; }
</style>
