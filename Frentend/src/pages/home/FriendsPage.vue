<script setup lang="ts">
import { computed, ref } from 'vue'
import type { Companion } from '../prototype/cloud'
import FriendCard from './FriendCard.vue'
import { labels, type Social, type Preview, type Change } from './social'

const props=defineProps<{ social:Social; cards:Companion[]; busy:boolean; preview?:Preview }>()
const emit=defineEmits<{ sync:[path:string,data?:Record<string,unknown>]; train:[] }>()
const code=ref('')
const normalized=computed(()=>code.value.trim().toUpperCase())
function priority(c:Social['contacts'][number]){
  if(c.status==='incoming'||c.sessions.some(s=>s.status==='invited'&&!s.startedByMe))return 0
  if(c.sessions.some(s=>s.status==='active'))return 1
  return 2
}
const ordered=computed(()=>props.social.contacts.slice().sort((a,b)=>priority(a)-priority(b)))
function change(body:Change){emit('sync','change',body)}
const date=(value:string)=>new Date(value).toLocaleString()
function copy(){
  if(props.social.code)uni.setClipboardData({data:props.social.code.code})
}
</script>

<template>
  <view>
    <view class="heading">好友手札</view>
    <view v-if="!ordered.length" class="box">
      <view class="title">一起填满七色花语</view>
      <view>一人找红花，一人找黄花。成为好友后，可以用已经收录的伙伴合写第一张花页。</view>
      <view class="note" @tap="emit('train')">独自前往初芽原野 ›</view>
    </view>
    <FriendCard v-for="item in ordered" :key="item.id" :contact="item" :busy="busy" :cards="cards" @change="change" @train="emit('train')" />
    <view class="box">
      <view class="title">添加好友</view>
      <view class="note">邀请码限用一次，有效期 24 小时。收到申请后仍需你确认。重新生成会让旧码失效。</view>
      <template v-if="social.code">
        <view class="code"><text selectable>{{ social.code.code }}</text></view>
        <view class="note">截至 {{ date(social.code.expiresAt) }}</view>
        <button @tap="copy">复制邀请码</button>
      </template>
      <button class="light" :disabled="busy" @tap="emit('sync','code')">{{ social.code?'重新生成':'生成邀请码' }}</button>
      <input v-model="code" maxlength="32" placeholder="输入好友的邀请码" />
      <button :disabled="busy || !normalized" @tap="emit('sync','preview',{code:normalized})">核对名片</button>
      <view v-if="preview && normalized===preview.code">
        <view>来自 {{ preview.name }} · 截至 {{ date(preview.expiresAt) }}</view>
        <view class="note">申请仅向对方展示探索者名称。</view>
        <button :disabled="busy" @tap="emit('sync','apply',{code:normalized})">提交好友申请</button>
      </view>
    </view>
    <view v-if="social.rewards.length" class="box">
      <view class="title">合作纪念章</view>
      <view v-for="reward in social.rewards" :key="reward.sessionId">✦ {{ labels[reward.kind] }} · {{ date(reward.createdAt) }}</view>
    </view>
    <button class="light" :disabled="busy" @tap="emit('sync','')">刷新好友手札</button>
  </view>
</template>

<style scoped>
.heading { font-size:44rpx; font-weight:bold; }
.box { margin:24rpx 0; background:#fffcf4; padding:26rpx; border:2rpx solid #d8ceb4; border-radius:24rpx; overflow-wrap:anywhere; }
.title { font-size:32rpx; font-weight:bold; }
.note { color:#706348; font-size:26rpx; padding:12rpx 0; }
.code { text-align:center; background:#f7e7b8; padding:12rpx; letter-spacing:2rpx; border-radius:12rpx; }
button { background:#294c39; color:#fff9e7; font-size:28rpx; margin:16rpx 0; border-radius:44rpx; }
.light { background:#e1ead2; color:#254638; }
input { margin-top:36rpx; padding:20rpx; border:2rpx solid #d8ceb4; border-radius:14rpx; }
button[disabled] { background:#eee7d6; color:#635c47; }
</style>
