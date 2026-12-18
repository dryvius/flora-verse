<script setup lang="ts">
import PartnerPortrait from './PartnerPortrait.vue'
import type { Companion } from '../prototype/cloud'
import { wearsDawn } from './dawn'
defineProps<{ team: Companion[]; empty: boolean; weather: string }>()
defineEmits<{ select: [item: Companion]; open: [] }>()
function morning(item: Companion): boolean {
  return wearsDawn(item)
}
</script>

<template>
  <view class="landscape" :class="{ night: weather === '夜间', rainy: weather === '雨景' }">
    <view class="sun" />
    <view class="ridge far" /><view class="ridge near" />
    <view v-for="n in 7" :key="n" class="pine" :class="'pine-' + n" />
    <view class="meadow" /><view class="trail" />
    <view class="tent"><view class="door" /></view>
    <view class="weather" />
    <view class="party">
      <view v-for="item in team" :key="item.id" class="friend" @tap="$emit('select',item)">
        <PartnerPortrait :species="item.speciesId" :mature="item.growth === 100" :dawn="morning(item)" />
        <view class="name">{{ item.nickname || item.species.chineseName }}</view>
      </view>
      <view v-if="!team.length" class="book" @tap="$emit('open')">
        <view class="page">{{ empty ? '✧' : '❧' }}</view><view class="page other">＋</view>
      </view>
    </view>
  </view>
</template>

<style scoped>
.landscape { height:450rpx; position:relative; overflow:hidden; border-radius:34rpx; background:linear-gradient(#aed9da,#fff3cc 58%); }
.sun { position:absolute; right:23%; top:9%; width:86rpx; height:86rpx; border-radius:50%; background:#fff3be; box-shadow:0 0 0 22rpx #fff9d336,0 0 70rpx #fff5bb; }
.ridge { position:absolute; width:78%; height:80%; border-radius:35% 35% 0; transform:rotate(27deg); }
.far { top:30%; left:-10%; background:#92b9a8; }
.near { top:37%; right:-17%; transform:rotate(-25deg); background:#739e84; }
.pine { position:absolute; top:26%; border:50rpx solid transparent; border-top:0; border-bottom:145rpx solid #3d7865; }
.pine-1 { left:4%; }.pine-2 { left:15%; top:34%; }.pine-3 { left:27%; top:40%; }
.pine-4 { right:15%; top:32%; }.pine-5 { right:6%; top:20%; }
.pine-6 { right:-6%; top:16%; }.pine-7 { left:-7%; top:15%; }
.meadow { position:absolute; width:130%; left:-15%; top:49%; height:80%; border-radius:55% 55% 0 0; background:linear-gradient(#aec68a,#789759); }
.trail { position:absolute; top:54%; left:50%; height:81%; width:32%; background:#ead399; transform:skew(39deg); border-radius:60% 0 0; }
.tent,.door { position:absolute; border:108rpx solid transparent; border-top:0; border-bottom:132rpx solid #e69e54; }
.tent { left:50%; top:28%; transform:translateX(-50%); filter:drop-shadow(0 8rpx 0 #6c613c44); }
.door { left:-60rpx; top:36rpx; border-width:0 60rpx 96rpx; border-bottom-color:#714937; }
.party { position:absolute; bottom:25rpx; left:0; right:0; display:flex; justify-content:center; align-items:flex-end; gap:12rpx; }
.friend { width:29%; text-align:center; }
.name { color:#fcf7e7; background:#244737e0; font-size:24rpx; padding:4rpx 12rpx; border-radius:24rpx; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.book { display:flex; margin-bottom:18rpx; transform:rotate(-6deg); box-shadow:0 12rpx 0 #835f40; }
.page { width:110rpx; height:128rpx; line-height:128rpx; text-align:center; font-size:54rpx; background:#fff9df; color:#9b7634; border:5rpx solid #b78b53; border-radius:16rpx 4rpx 4rpx 16rpx; }
.other { background:#f5e9bf; border-radius:4rpx 16rpx 16rpx 4rpx; }
.rainy .weather,.night .weather { position:absolute; inset:0; pointer-events:none; }
.rainy .weather { background:repeating-linear-gradient(105deg,#54798a50 0 18rpx,#d7f3ff66 19rpx 21rpx,#54798a50 22rpx 42rpx); }
.night .weather { background:#12224688; }
.night .sun { background:#fffbe2; box-shadow:0 0 38rpx white; z-index:1; }
.night .party { z-index:2; }
</style>
