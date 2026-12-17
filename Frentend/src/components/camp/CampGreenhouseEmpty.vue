<script setup lang="ts">
const emit = defineEmits<{
  explore: []
}>()

function handleExplore(): void {
  emit('explore')
}
</script>

<template>
  <view class="scene">
    <image class="art" src="/static/conservatory.jpg" mode="aspectFill" />
    <view class="rim" />
    <text class="plate">GREENHOUSE　·　01</text>
    <view class="foreground">
      <text class="title">林间温室</text>
      <text class="desc">收录第一株植物，点亮温室。</text>
      <view class="cta" hover-class="pressed" @tap="handleExplore">◆　出发探索　◆</view>
    </view>
  </view>
</template>

<style scoped>
.scene {
  position: relative;
  border: 2rpx solid #b29153;
  border-radius: 18rpx;
  padding: 10rpx;
  background: linear-gradient(130deg,#605636,#14271c 25%,#0e1c15 70%,#5d4a29);
  box-shadow: 0 10rpx 24rpx #050d0999, inset 0 0 0 5rpx #102016;
  overflow: hidden;
}
.art { display: block; width: 100%; height: 492rpx; border-radius: 10rpx; }
.rim {
  position: absolute; inset: 10rpx; z-index: 2; border: 1px solid #e5c88180;
  border-radius: 10rpx; pointer-events: none;
  box-shadow: inset 0 0 70rpx #051009cc;
}
.plate {
  position: absolute; top: 28rpx; left: 30rpx; z-index: 3;
  color: #eed39a; background: #0c1812de; padding: 8rpx 16rpx;
  border: 1px solid #b19664; font: 20rpx/1.4 Georgia,serif; letter-spacing: 2rpx;
}
.foreground {
  position: relative; margin-top: -268rpx; padding: 90rpx 26rpx 34rpx;
  text-align: center; background: linear-gradient(transparent, #08170ee0 46%, #0c1b13 90%);
}
.title { font: bold 45rpx/1.3 'Songti SC',serif; letter-spacing: 8rpx; color: #fff0cc; text-shadow: 0 4rpx 10rpx #04150d; }
.desc { display: block; color: #cddbc9; font-size: 26rpx; margin: 10rpx 0 24rpx; }
.cta {
  position: relative; z-index: 3; width: 322rpx; margin: 0 auto; color: #ffdfa0;
  line-height: 82rpx; font-size: 29rpx; font-weight: bold; letter-spacing: 3rpx;
  border: 2rpx solid #d6b068; border-radius: 6rpx 18rpx;
  background: linear-gradient(170deg,#52472b,#222c1b 80%);
  box-shadow: inset 0 0 0 5rpx #20271a, inset 0 0 0 7rpx #9c814a, 0 6rpx 15rpx #0006;
}
.pressed { transform: translateY(3rpx); }
</style>
