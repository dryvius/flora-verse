<script setup lang="ts">
import { computed } from 'vue'
import { wearsDawn } from './dawn'
import { portraitClass } from './portraits'

const props = defineProps<{ species: string; mature: boolean; dawn?: boolean }>()
const look = computed((): string | undefined => portraitClass(props.species))
const morning = computed((): boolean => wearsDawn({
  speciesId: props.species,
  growth: props.mature ? 100 : 0,
  dawnEquipped: props.dawn,
}))
</script>

<template>
  <view>
    <view class="bud" :class="[look, { bloom: mature, plain: !look, dawn: morning }]">
      <view v-if="morning" class="halo" />
      <view class="leaf left" /><view class="leaf right" />
      <view v-if="mature" class="crown">
        <view v-for="n in 12" :key="n" class="petal" :style="{transform:'rotate(' + (n * 30) + 'deg)'}" />
      </view>
      <view v-if="morning" class="dew one" /><view v-if="morning" class="dew two" />
      <view class="head"><view class="smile" /></view>
    </view>
    <view v-if="!look" class="hint">专属形象绘制中</view>
  </view>
</template>

<style scoped>
.bud { margin:0 auto 10rpx; width:128rpx; height:126rpx; position:relative; }
.plain .head { background:#e4ddd0; box-shadow:none; }
.plain .leaf { background:#b7c3ad; }
.plain .petal { background:#d9d3c6; box-shadow:none; }
.hint { margin-top:-8rpx; color:#706348; font-size:18rpx; line-height:1.2; text-align:center; white-space:nowrap; }
.head { position:absolute; bottom:0; left:16rpx; width:96rpx; height:84rpx; border-radius:49%; background:#ffe39c; box-shadow:0 5rpx 0 #75513055,inset 0 -8rpx 0 #cb854d36; }
.leaf { position:absolute; background:#659044; width:62rpx; height:42rpx; border-radius:100% 0; top:6rpx; }
.left { left:4rpx; transform:scaleX(-1); }.right { right:4rpx; }
.spc_rosa_rugosa .head { background:#f5958a; }.spc_opuntia_dillenii .head { background:#9dc684; }.spc_taraxacum_mongolicum .head { background:#fff7ce; }

.head::before,.head::after { content:''; position:absolute; width:10rpx; height:16rpx; top:34rpx; left:22rpx; background:#483726; border-radius:50%; }
.head::after { left:64rpx; }
.smile { position:absolute; width:18rpx; height:10rpx; left:39rpx; top:48rpx; border-bottom:4rpx solid #714937; border-radius:50%; }

.crown { position:absolute; bottom:42rpx; left:64rpx; }
.petal { position:absolute; width:32rpx; height:48rpx; left:-16rpx; top:-67rpx; border-radius:55%; transform-origin:16rpx 67rpx; background:#ffca48; box-shadow:inset 0 0 0 2rpx #ab61283d; }
.spc_rosa_rugosa .petal { background:#cf5860; border-radius:70% 35%; }
.spc_taraxacum_mongolicum .petal { background:#fffef1; box-shadow:0 0 6rpx #a79a7a; }
.dawn .petal { background:linear-gradient(#fff6d4,#ffb15a 48%,#e86b32); box-shadow:inset 0 8rpx 0 #fff8e4b8,inset 0 -7rpx 0 #c84e1840; }
.dawn .head { background:radial-gradient(circle at 36% 32%,#ffe7a8,#f09a45 72%); box-shadow:0 0 16rpx #ffd98a,0 5rpx 0 #75513055,inset 0 -8rpx 0 #cb854d36; }
.halo { position:absolute; left:6rpx; top:-34rpx; width:116rpx; height:116rpx; border-radius:50%; background:radial-gradient(circle,#fff6c8aa 0%,#ffe08a33 46%,#ffe08a00 72%); pointer-events:none; }
.dew { position:absolute; z-index:2; width:12rpx; height:14rpx; border-radius:50% 50% 50% 18%; background:linear-gradient(#ffffff,#c5e9f8); box-shadow:inset -2rpx -3rpx 0 #7eb6d866; }
.dew.one { left:22rpx; top:8rpx; }.dew.two { right:18rpx; top:28rpx; width:8rpx; height:10rpx; }
.spc_opuntia_dillenii .petal { width:8rpx; left:-4rpx; height:40rpx; top:-57rpx; transform-origin:4rpx 57rpx; background:#5a8650; }
.spc_opuntia_dillenii .leaf { background:#78ad70; border-radius:50%; width:43rpx; height:66rpx; transform:rotate(26deg); }
.spc_opuntia_dillenii .left { transform:rotate(-26deg); }
.guide .head { background:#abdfcb; }
.guide .petal { background:#72b09c; }
.bloom { margin-bottom:22rpx; }
</style>
