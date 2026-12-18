<script setup lang="ts">
import {computed,ref,watch} from 'vue'
import type { Companion } from '../prototype/cloud'
import { compare, labels, type Change, type Contact, type Operation, type Session } from './social'
import PartnerPortrait from './PartnerPortrait.vue'

const props=defineProps<{ contact:Contact; cards:Companion[]; busy:boolean; map?:boolean }>()
const emit=defineEmits<{ change:[body:Change]; train:[] }>()
const mode=ref<Operation['action']>()
const sessionId=ref('')
const selected=ref<string[]>([])
const details=ref(false)
const history=ref('')
const diff=computed(()=>compare(props.contact,props.cards))
const live=computed(()=>props.contact.sessions.filter(s=>['invited','active'].includes(s.status)&&(!props.map||s.kind==='marsh')))
const past=computed(()=>props.contact.sessions.filter(s=>!['invited','active'].includes(s.status)))
const mature=computed(()=>props.cards.filter(c=>c.growth===100))
const required=computed(()=>mode.value==='display'?12:mode.value==='fill'?1:mode.value==='marsh'||mode.value==='join'?2:3)
const options=computed(()=>{
  if(mode.value==='display')return props.cards
  if(mode.value!=='fill')return mature.value
  const used=live.value.find(s=>s.id===sessionId.value)?.flowers.map(f=>f.color)??[]
  return props.cards.filter(c=>color(c)&&!used.includes(color(c)))
})
const chosen=computed(()=>selected.value.map(id=>props.cards.find(c=>c.id===id)?.species.chineseName).join('、'))
const state:Record<string,string>={done:'已完成',declined:'已婉拒',cancelled:'已退出',expired:'已过期'}
const title:Record<string,string>={display:'选择展示的伙伴正面',defense:'授权好友挑战防守队',duel:'挑战好友预设阵容',fill:'选择一位贡献花色',marsh:'邀请探索迷雾湿地',join:'接受邀请并锁定阵容'}
const date=(t:string)=>new Date(t).toLocaleString()
const isOpen=(kind:string)=>live.value.some(s=>s.kind===kind)
function color(c:Companion){
  if(c.speciesId==='spc_rosa_rugosa')return '红色'
  return ['spc_helianthus_annuus','spc_taraxacum_mongolicum'].includes(c.speciesId)?'黄色':''
}
function result(s:Session){
  if(!s.report)return ''
  if(s.report.winner===-1)return '平局'
  return (s.report.winner===0)===s.startedByMe?'你获胜了':'对方获胜'
}
function change(action:Operation['action'],ids:string[]=[],session='',choice=''){
  const body={action,ids,linkId:props.contact.id,revision:props.contact.revision,sessionId:session,choice}
  if(['remove','block','report','exit'].includes(action)){
    uni.showModal({
      title: action==='report'?'提交举报？':action==='exit'?'退出本次合作？':action==='block'?'屏蔽这位好友？':'删除这位好友？',
      content: action==='report'?'将向服务端登记这段好友关系。':action==='exit'?'合作将结束，个人收藏不变。':'合作与展示会关闭，保留已获得的纪念奖励。',
      success: r=>{if(r.confirm)emit('change',body)}
    })
  }else emit('change',body)
}
function select(action:Operation['action'],session=''){
  sessionId.value=session
  selected.value=action==='display'||action==='defense'?[...props.contact.mine[action]]:[]
  mode.value=action
}
function toggle(id:string){
  if(selected.value.includes(id))selected.value=selected.value.filter(i=>i!==id)
  else if(required.value===1)selected.value=[id]
  else if(selected.value.length<required.value)selected.value.push(id)
}
function save(){
  if(mode.value)change(mode.value,selected.value,sessionId.value)
}
watch(()=>props.contact.revision,()=>{mode.value=undefined})
</script>

<template>
  <view class="sheet">
    <view class="heading">{{ contact.name }}</view>
    <template v-if="contact.status!=='friends'">
      <view>{{ contact.status==='incoming'?'希望与你成为好友':'等待对方确认' }} · 截至 {{ date(contact.expiresAt) }}</view>
      <view class="note">成为好友不会自动分享收藏或阵容。</view>
      <button v-if="contact.status==='incoming'" :disabled="busy" @tap="change('accept')">同意申请</button>
      <button class="light" :disabled="busy" @tap="change('reject')">{{ contact.status==='incoming'?'婉拒':'撤回申请' }}</button>
      <button class="light" :disabled="busy" @tap="change('block')">屏蔽</button>
    </template>
    <template v-else>
      <view v-for="s in live" :key="s.id" class="task">
        <view class="heading">{{ labels[s.kind] }} · {{ s.status==='invited'?(s.startedByMe?'等待接受':'邀请你加入'):s.myTurn?'轮到你':'等待好友' }}</view>
        <view class="note">可错时完成 · 截至 {{ date(s.expiresAt) }}</view>
        <view v-if="s.kind==='flowers'">
          可用已有收藏，每人一格。玫瑰填红色，向日葵或蒲公英填黄色。完成各得一枚花语纪念章。
          <view v-for="f in s.flowers" :key="f.color">{{ f.color }} ✦ {{ f.mine?'你':contact.name }} · {{ f.face.name }}</view>
        </view>
        <view v-else>
          每人锁定两位成熟伙伴，轮流走两步。完成各得一枚湿地纪念章。
          <view v-for="(team,i) in s.teams" :key="i" class="note">
            <text v-for="(unit,n) in team" :key="n">{{ unit.name }}　</text>
          </view>
          <view>{{ s.steps.join(' → ') }}</view>
        </view>
        <template v-if="s.status==='invited' && !s.startedByMe">
          <button :disabled="busy" @tap="s.kind==='flowers'?change('join',[],s.id):select('join',s.id)">接受邀请</button>
          <button class="light" :disabled="busy" @tap="change('decline',[],s.id)">婉拒邀请</button>
        </template>
        <template v-else>
          <button v-if="s.myTurn && s.kind==='flowers'" @tap="select('fill',s.id)">贡献花色</button>
          <template v-if="s.myTurn && s.kind==='marsh'">
            <button v-for="step in (s.steps.length?['木栈道','石桥']:['点亮雾灯','拨开芦苇'])" :key="step" :disabled="busy" @tap="change('move',[],s.id,step)">{{ step }}</button>
          </template>
          <button class="light" :disabled="busy" @tap="change('exit',[],s.id)">退出合作</button>
        </template>
      </view>

      <view v-if="!map && !mode">
        <button class="light" @tap="details=!details">{{ details?'收起名片':'查看名片与合作' }}</button>
        <template v-if="details">
          <view class="heading">好友展示营地</view>
          <view v-if="contact.display.length" class="faces">
            <view v-for="(face,i) in contact.display" :key="i">
              <PartnerPortrait :species="face.speciesId" :mature="face.mature" />
              {{ face.name }}
            </view>
          </view>
          <view v-if="!diff" class="note">未开放对比 · 双方都选择展示后可比较</view>
          <view v-else class="note">
            仅比较已展示收藏
            <view>共同发现　{{ diff.common.join('、') || '暂无' }}</view>
            <view>仅你展示　{{ diff.mine.join('、') || '暂无' }}</view>
            <view>仅好友展示　{{ diff.theirs.join('、') || '暂无' }}</view>
          </view>
          <button @tap="select('display')">管理我的展示</button>
          <button v-if="contact.mine.display.length" class="light" :disabled="busy" @tap="change('display')">撤销展示</button>
          <view class="heading">异步合作 · 72 小时</view>
          <button v-if="!isOpen('flowers')" :disabled="busy" @tap="change('flowers')">邀请合写七色花语</button>
          <button v-if="!isOpen('marsh')" @tap="select('marsh')">邀请探索迷雾湿地</button>
          <view class="heading">好友切磋</view>
          <view class="note">好友预设阵容 · 自动应战。三位成熟伙伴按顺序行动，专注耗尽的一方落败，36 步后平局，不扣资源。</view>
          <button v-if="contact.canDuel" @tap="select('duel')">选择挑战队</button>
          <view v-else class="note">对方未开放应战</view>
          <button class="light" @tap="select('defense')">设置我的防守队</button>
          <button v-if="contact.mine.defense.length" class="light" :disabled="busy" @tap="change('defense')">关闭自动应战</button>
          <button class="light" :disabled="busy" @tap="change('mute')">{{ contact.mine.muted?'开启提醒':'关闭提醒' }}</button>
          <view class="row">
            <button :disabled="busy" class="light" @tap="change('remove')">删除</button>
            <button :disabled="busy" class="light" @tap="change('block')">屏蔽</button>
            <button :disabled="busy" class="light" @tap="change('report')">举报</button>
          </view>
        </template>
      </view>

      <view v-if="mode" class="task">
        <view class="heading">{{ title[mode] }}</view>
        <view class="note">{{ mode==='display'?'最多展示 12 位':'需选择 '+required+' 位伙伴' }} · 对方可见所选伙伴的物种与形态，不包含昵称和原照。</view>
        <view v-if="!options.length">还没有符合条件的伙伴</view>
        <button v-for="card in options" :key="card.id" :class="{light:!selected.includes(card.id)}" @tap="toggle(card.id)">
          {{ selected.includes(card.id)?(selected.indexOf(card.id)+1)+' · ':'' }}{{ card.nickname||card.species.chineseName }} {{ mode==='fill'?color(card):'' }} · {{ date(card.capturedAt) }}
        </button>
        <view v-if="chosen">展示预览 · {{ chosen }}</view>
        <button v-if="mode!=='display' && mode!=='fill' && options.length<required" @tap="emit('train')">去单人冒险</button>
        <button :disabled="busy || (mode!=='display' && selected.length!==required)" @tap="save">确认{{ mode==='duel'?'切磋':mode==='fill'?'贡献':'选择' }}</button>
        <button class="light" @tap="mode=undefined">取消</button>
      </view>

      <view v-if="!map">
        <view v-for="s in past" :key="s.id" class="task">
          <view>{{ labels[s.kind] }} · {{ state[s.status] }}　{{ result(s) }}</view>
          <view v-if="s.kind==='flowers'">
            <text v-for="f in s.flowers" :key="f.color">{{ f.color }} · {{ f.face.name }}　</text>
          </view>
          <view v-if="s.steps.length">{{ s.steps.join(' → ') }} · {{ s.steps[1]==='石桥'?'石桥下重现游鱼':'栈道旁响起鸟鸣' }}</view>
          <template v-if="s.report">
            <button class="light" @tap="history=history===s.id?'':s.id">{{ history===s.id?'收起战报':'查看战报' }}</button>
            <view v-if="history===s.id" class="note">
              <view v-for="(line,i) in s.report.log" :key="i">{{ i+1 }}. {{ line }}</view>
            </view>
          </template>
        </view>
      </view>
    </template>
  </view>
</template>

<style scoped>
.sheet { border:2rpx solid #d5c8aa; background:#fffaf0; border-radius:26rpx; padding:26rpx; margin:18rpx 0; overflow-wrap:anywhere; }
.heading { font-weight:bold; font-size:32rpx; margin:10rpx 0; }
.note { color:#706348; font-size:25rpx; }
.task { border-top:2rpx dashed #c7bd9d; margin-top:20rpx; padding-top:20rpx; }
.row { display:flex; gap:10rpx; }.row button { flex:1; }
button { background:#294c39; color:#fff9e7; font-size:27rpx; margin:14rpx 0; border-radius:36rpx; }
.light { background:#e1ead2; color:#254638; }
button[disabled] { background:#eee7d6; color:#635c47; }
.faces { display:grid; grid-template-columns:repeat(3,1fr); text-align:center; gap:18rpx; padding:26rpx 0; }
</style>
