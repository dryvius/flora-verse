<script setup lang="ts">
import { onLoad } from '@dcloudio/uni-app'
onLoad(() => uni.reLaunch({ url: '/pages/home/index?tab=friends' }))
</script>
<template><view>正在返回好友页…</view></template>
