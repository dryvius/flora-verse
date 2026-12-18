<script setup lang="ts">
import { computed, ref } from 'vue'
import PartnerPortrait from './PartnerPortrait.vue'
import type { Companion } from '../prototype/cloud'
import { ability, type Action, type World } from './world'

const props = defineProps<{ world: World; cards: Companion[]; busy: boolean }>()
const emit = defineEmits<{ act: [action: Action]; collect: []; explore: []; inspect: [item: Companion] }>()
const chosen = ref<string[]>([])
const mature = computed(() => props.cards.filter(item => item.growth === 100))
const battle = computed(() => props.world.battle)
const actor = computed(() => battle.value?.team[battle.value.actor])
const target = computed(() => battle.value?.team[battle.value.target])
const leaf = computed(() => ['←', '↑', '→'][props.world.angle])
function toggle(id: string) {
  if (chosen.value.includes(id)) chosen.value = chosen.value.filter(c => c !== id)
  else if (chosen.value.length < 3) chosen.value.push(id)
}
function act(action: Action['action']) {
  emit('act', action === 'start' ? { action, ids: chosen.value.slice() } : { action })
}
</script>

<template>
  <view>
    <view class="chapter">第一章　/　万物之庭</view>
    <view class="title">初芽原野</view>
    <view v-if="battle?.result !== 'playing'" class="land" :class="{ faded: !world.stamp }">
      <view class="sun">☀</view>
      <view class="hill" />
      <view class="trail" />
      <view class="marker camp">营地</view>
      <view class="marker road">{{ world.stamp ? '🌱 初芽小径' : '褪色的路标' }}</view>
      <view class="marker garden">{{ world.cardBack ? '🌼 花圃复色' : '雾中的花圃' }}</view>
    </view>
    <view v-if="!cards.length" class="box">
      手札里夹着一张褪色地图。记录一株植物，带着幼苗就能出发。
      <button @tap="emit('explore')">发现第一位伙伴</button>
    </view>
    <template v-else-if="!world.stamp">
      <view v-if="!world.observed" class="box">
        <view class="heading">失去光的路标</view>
        向导青芽翻开手札。叶片接住了光，可是路标还藏在阴影里。观察伙伴的叶片，或借青芽的叶子试一试。
        <button class="pale" @tap="emit('inspect', cards[0]!)">观察{{ cards[0]?.species.chineseName }}的原照</button>
        <button class="pale" @tap="emit('collect')">采集日光 · 可选</button>
        <button :disabled="busy" @tap="act('observe')">跟向导观察叶片</button>
      </view>
      <view v-else class="box">
        <view class="heading">让光落在路标上</view>
        每次顺时针转动四分之一圈，让叶尖指向右侧的路标。
        <view class="puzzle">☀　{{ leaf }}　⚑</view>
        <button :disabled="busy" @tap="act('turn')">转动叶片</button>
      </view>
    </template>
    <template v-else>
      <view v-if="battle?.result !== 'playing'" class="box">
        <view class="heading">✦ 初芽邮戳 · 已收藏</view>
        光落在路标上，脚边长出了新芽。下次散步，看看树荫里哪些叶片伸向了阳光。
      </view>
      <view class="heading">雾中的花圃 · 可选挑战</view>
      <view v-if="world.cardBack" class="note">已解锁花圃纪念卡背，翻看原照时可见。</view>
      <view v-if="battle" class="box">
        <view class="heading">第 {{ battle.round }} 轮　污染 {{ battle.pollution }} / 18</view>
        <view class="track"><view class="level" :style="{ width: (battle.pollution / 18 * 100) + '%' }" /></view>
        <view>能量 {{ battle.energy }} / 5　{{ battle.thorn ? '荆棘生效中' : '' }}</view>
        <view class="row">
          <view v-for="(member,index) in battle.team" :key="member.id" class="member" :class="{ active: battle.actor === index && battle.result === 'playing' }">
            <PartnerPortrait :species="member.speciesId" :mature="true" />
            <view>{{ index + 1 }} · {{ member.name }}</view>
            <view>{{ member.focus ? '专注 ' + member.focus : '休息中' }}</view>
          </view>
        </view>
        <template v-if="battle.result === 'playing' && actor && target">
          <view class="alert">侵蚀预告 · {{ target.name }} 将受到侵蚀</view>
          <view>{{ actor.name }} 行动 · {{ ability(actor.speciesId) }}</view>
          <button :disabled="busy || !battle.energy" @tap="act('skill')">{{ actor.skill }} · 消耗 1 能量</button>
          <view class="row">
            <button :disabled="busy" class="pale" @tap="act('cleanse')">净化 3</button>
            <button :disabled="busy" class="pale" @tap="act('guard')">守护目标</button>
          </view>
          <view class="note">净化和守护各回复 1 能量。12 轮内清除污染，专注耗尽的伙伴本场休息。</view>
          <button class="pale" :disabled="busy" @tap="act('auto')">自动完成本场</button>
        </template>
        <view v-else class="heading">{{ battle.result === 'won' ? '花圃重现色彩' : '雾还未散，可以免费再试' }}</view>
        <view v-for="line in battle.log" :key="line" class="note">{{ line }}</view>
      </view>
      <template v-if="!battle || battle.result !== 'playing'">
        <view class="note">按选择顺序安排 1～3 位成熟伙伴。未满三位时青芽补一位，编队不会更改营地同行。</view>
        <view v-if="!mature.length" class="box">
          伙伴正在自然成长。可以先回手札查看技能，成熟后再来。
          <button class="pale" @tap="emit('inspect', cards[0]!)">查看伙伴</button>
        </view>
        <view v-for="item in mature" :key="item.id" class="box" @tap="toggle(item.id)">
          <view class="heading">{{ chosen.includes(item.id) ? '✓ ' + (chosen.indexOf(item.id) + 1) : '○' }}　{{ item.nickname || item.species.chineseName }}</view>
          <view class="note">{{ ability(item.speciesId) }}</view>
        </view>
        <button v-if="mature.length" :disabled="!chosen.length || busy" @tap="act('start')">{{ battle ? '免费再战' : '开始净化' }}</button>
      </template>
    </template>
  </view>
</template>

<style scoped>
.title { font-size:46rpx; font-weight:bold; margin-bottom:16rpx; }
.chapter,.note { font-size:25rpx; color:#675f44; line-height:1.7; }
.land { position:relative; overflow:hidden; height:310rpx; background:linear-gradient(#b5dad6,#ffefc4); border-radius:28rpx; }
.faded { filter:grayscale(1); }
.hill,.trail,.sun,.marker { position:absolute; }
.hill { width:140%; height:130%; left:-20%; top:26%; background:linear-gradient(#c6dc8f,#548e6c); border-radius:50%; }
.trail { width:88%; height:58rpx; top:46%; left:4%; background:#f6d495; transform:rotate(-21deg); border-radius:50%; }
.sun { top:0; left:12%; color:#99621d; font-size:64rpx; }
.marker { font-size:24rpx; color:#234335; background:#fff9e6; padding:6rpx 16rpx; border-radius:24rpx; }
.camp { left:6%; bottom:10%; }.road { top:44%; left:33%; }.garden { top:12%; right:5%; }
.heading { font-size:32rpx; font-weight:bold; overflow-wrap:anywhere; }
.box { background:#fffcf4; padding:26rpx; margin:22rpx 0; border:2rpx solid #d8ceb4; border-radius:24rpx; overflow-wrap:anywhere; }
button { background:#294c39; color:#fff9e7; font-size:27rpx; margin:16rpx 0; border-radius:44rpx; }
button[disabled] { background:#ece7da; color:#655e52; }
.pale { background:#e1ead2; color:#254638; }
.puzzle { font-size:62rpx; text-align:center; color:#8e5623; }
.row { display:flex; gap:14rpx; }.row button { flex:1; margin-top:0; }
.track { background:#e6e4d9; height:14rpx; border-radius:10rpx; margin:14rpx 0; }
.level { height:100%; background:#8b6791; border-radius:10rpx; }
.alert { color:#843f24; background:#ffebd2; padding:12rpx; margin:14rpx 0; }
.member { flex:1; min-width:0; padding:10rpx 0; font-size:24rpx; text-align:center; }
.active { border-radius:14rpx; background:#eef1d6; }
</style>
