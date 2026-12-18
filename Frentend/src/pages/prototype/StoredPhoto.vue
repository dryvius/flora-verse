<script setup lang="ts">
import { ref, watch } from 'vue'
import { displayPhoto, releasePreview } from './photos'

const props = defineProps<{ asset: string }>()
const src = ref('')
const failed = ref(false)
watch(() => props.asset, async (key, _, cleanup) => {
  let active = true
  src.value = ''
  failed.value = false
  cleanup(() => {
    active = false
    releasePreview(src.value)
  })
  try {
    const path = await displayPhoto(key)
    if (active) src.value = path
    else releasePreview(path)
  } catch {
    if (active) failed.value = true
  }
}, { immediate: true })
</script>

<template>
  <view v-if="failed">本机原照不可用</view>
  <image v-else-if="src" style="width:100%;height:480rpx" mode="aspectFit" :src="src" @error="failed = true" />
  <view v-else>读取原照中…</view>
</template>
