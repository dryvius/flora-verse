<script setup lang="ts">
import { computed } from 'vue'
import { CampWeather } from '@/enums/camp-weather'
import type { CampWeatherStation } from '@/types/views'

const props = defineProps<{
  station: CampWeatherStation
}>()

const weatherGlyph = computed((): string => {
  switch (props.station.weather) {
    case CampWeather.Sunny:
      return '☀'
    case CampWeather.Rainy:
      return '☂'
    case CampWeather.Mist:
      return '☁'
    case CampWeather.Cloudy:
    default:
      return '☁'
  }
})

const summary = computed((): string => {
  return `${props.station.seasonLabel} · ${props.station.weatherLabel} · ${props.station.temperatureC}℃`
})
</script>

<template>
  <view class="station">
    <view class="line">
      <text class="summary">{{ weatherGlyph }}　{{ summary }}</text>
      <text class="bonus">温室战力 +{{ station.bonusPercent }}%</text>
    </view>
    <text class="hint">{{ station.atmosphereHint }}</text>
  </view>
</template>

<style scoped>
.station { margin: 24rpx 0; padding: 22rpx 24rpx;
  background: linear-gradient(140deg,#1d3024,#0f1e16); border: 1px solid #7e673e;
  border-radius: 12rpx; box-shadow: inset 0 0 0 4rpx #0c1813; }
.line { display: flex; align-items: center; justify-content: space-between; }
.summary { color: #f5deb1; font-size: 27rpx; font-weight: 600; }
.bonus { color: #aed7ad; font-size: 25rpx; }
.hint { display: block; margin-top: 12rpx; color: #aec2b6; font-size: 26rpx; line-height: 1.55; }
</style>
