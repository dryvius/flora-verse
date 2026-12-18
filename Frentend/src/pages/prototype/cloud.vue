<script setup lang="ts">
import { onLoad } from '@dcloudio/uni-app'
onLoad(() => uni.reLaunch({ url: '/pages/home/index?tab=collection' }))
</script>
<template><view>正在打开收藏…</view></template>
