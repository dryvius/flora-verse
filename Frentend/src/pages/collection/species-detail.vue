<script setup lang="ts">
import { onLoad } from '@dcloudio/uni-app'
import { computed, ref } from 'vue'
import { usePageState } from '@/composables/usePageState'
import { getSpeciesDetail } from '@/services/collection-service'
import type { SpeciesDetailView } from '@/types/views'
import { toUserMessage } from '@/utils/business-error'
import { formatDateTime } from '@/utils/date'
import { enterPrivatePage } from '@/utils/navigation'

const detail = ref<SpeciesDetailView | null>(null)
const imageFailed = ref(false)
const topInset = ref(0)
const navHeight = ref(48)
const sunflowerStages = [
  { id: 'origin', label: '现实原型', image: '/static/species/sunflower-origin.jpg' },
  { id: 'sprout', label: '幼苗期', image: '/static/species/sunflower-sprout.png' },
  { id: 'bloom', label: '成熟期', image: '/static/species/sunflower-bloom.png' }
] as const
type PortraitStage = { id: (typeof sunflowerStages)[number]['id']; label: string; image: string }
const stagesBySpecies: Readonly<Partial<Record<string, readonly PortraitStage[]>>> = {
  spc_helianthus_annuus: sunflowerStages
}

const activeStageId = ref<PortraitStage['id']>('origin')
const portraitStages = computed(() => detail.value ? stagesBySpecies[detail.value.speciesId] : undefined)
const activeStage = computed(() => portraitStages.value?.find(stage => stage.id === activeStageId.value))
const hasCharacterPortrait = computed(() => activeStage.value && activeStage.value.id !== 'origin')
const portrait = computed(() => activeStage.value?.image ?? detail.value?.coverImageUrl)

function selectStage(stage: PortraitStage): void {
  if (stage.id === activeStageId.value) return
  imageFailed.value = false
  activeStageId.value = stage.id
}

let requestedSpeciesId: string | undefined
const {
  isLoading,
  isError,
  isSuccess,
  errorMessage,
  prepareLoad,
  isCurrentLoad,
  setSuccess,
  setError
} = usePageState()

onLoad((query: Record<string, string | undefined> | undefined): void => {
  // #ifdef MP-WEIXIN
  topInset.value = uni.getWindowInfo().statusBarHeight ?? 0
  const capsule = uni.getMenuButtonBoundingClientRect()
  if (capsule.height > 0) {
    navHeight.value = Math.max(44, capsule.height + 2 * (capsule.top - topInset.value))
  }
  // #endif
  if (!enterPrivatePage()) {
    return
  }
  requestedSpeciesId = query?.id
  if (!requestedSpeciesId) {
    setError('缺少物种 ID')
    return
  }
  void loadDetail(requestedSpeciesId)
})

async function loadDetail(speciesId: string): Promise<void> {
  const ticket = prepareLoad()
  try {
    const nextDetail = await getSpeciesDetail(speciesId)
    if (!isCurrentLoad(ticket)) {
      return
    }
    imageFailed.value = false
    detail.value = nextDetail
    setSuccess(ticket)
  } catch (error) {
    setError(toUserMessage(error, '物种档案加载失败'), ticket)
  }
}

function handleRetry(): void {
  if (requestedSpeciesId) {
    void loadDetail(requestedSpeciesId)
  }
}

function leaveFolio(): void {
  uni.navigateBack({
    fail: () => uni.reLaunch({ url: '/pages/collection/index' })
  })
}
</script>

<template>
  <view class="folio">
    <view class="folio-nav" :style="{ paddingTop: topInset + 'px' }">
      <view class="nav-row" :style="{ height: navHeight + 'px' }">
        <button class="nav-back" aria-label="返回" @tap="leaveFolio">
          <view class="nav-back-content">
            <view class="back-icon" aria-hidden="true" />
            <text>返回</text>
          </view>
        </button>
        <text class="nav-title">物种档案</text>
      </view>
    </view>
    <view v-if="isLoading" class="notice">
      <text>正在展开物种档案…</text>
    </view>
    <view v-else-if="isError" class="notice">
      <text class="notice-title">档案暂时无法打开</text>
      <text>{{ errorMessage }}</text>
      <button v-if="requestedSpeciesId" class="retry" @tap="handleRetry">重新加载</button>
    </view>
    <view v-else-if="isSuccess && detail" class="folio-content">
      <image class="folio-paper" src="/static/species/folio-paper.jpg" mode="scaleToFill" aria-hidden="true" />
      <view class="plate">
        <image class="plate-wash" src="/static/species/folio-handscroll.png" mode="aspectFill" aria-hidden="true" />
        <view class="inscription">
          <text
            class="species-name"
            :class="{ 'species-name-long': detail.chineseName.length > 5 }"
          >{{ detail.chineseName }}</text>
          <text class="family-seal">{{ detail.family }}</text>
        </view>

        <view class="figure">
          <view
            class="portrait"
            :class="{
              'portrait-photo': !hasCharacterPortrait && !imageFailed,
              'portrait-sprout': activeStage?.id === 'sprout' && !imageFailed
            }"
          >
            <image
              v-if="portrait && !imageFailed"
              :key="portrait"
              class="portrait-image"
              :src="portrait"
              mode="aspectFit"
              :aria-label="activeStage ? detail.chineseName + ' · ' + activeStage.label : detail.chineseName"
              @error="imageFailed = true"
            />
            <text v-else class="portrait-empty">暂无标本图</text>
          </view>
          <view class="caption">
            <text class="scientific-name">{{ detail.scientificName }}</text>
            <text v-if="activeStage?.id === 'origin' && !imageFailed" class="portrait-credit">合成摄影示例</text>
            <text class="genus-label">{{ detail.genus }}</text>
          </view>
        </view>
      </view>

      <view v-if="portraitStages" class="stage-picker" role="group" :aria-label="detail.chineseName + '形态'">
        <button
          v-for="stage in portraitStages"
          :key="stage.id"
          class="stage-button"
          :class="{ 'stage-button-active': stage.id === activeStage?.id }"
          :aria-pressed="stage.id === activeStage?.id"
          @tap="selectStage(stage)"
        >
          <view class="stage-button-content">
            <view class="stage-icon" :class="'icon-' + stage.id" aria-hidden="true">
              <view class="icon-core" />
            </view>
            <text>{{ stage.label }}</text>
          </view>
        </button>
      </view>

      <view class="folio-notes">
        <text v-if="detail.commonNames.length" class="aliases">别名 · {{ detail.commonNames.join('、') }}</text>
        <view class="collection-record">
          <view class="record-field">
            <text class="record-label">已收藏</text>
            <text class="record-value">{{ detail.userInstanceCount }} 株</text>
          </view>
          <view v-if="detail.firstDiscoveredAt" class="record-field">
            <text class="record-label">首次发现</text>
            <text class="record-value">{{ formatDateTime(detail.firstDiscoveredAt) }}</text>
          </view>
        </view>

        <view class="note-section">
          <text class="section-title">简介</text>
          <text class="body">{{ detail.description }}</text>
        </view>

        <view class="note-section">
          <text class="section-title">形态特征</text>
          <view class="traits">
            <view class="trait-row">
              <text class="trait-label">叶形</text>
              <text class="body">{{ detail.characteristics.leafShape }}</text>
            </view>
            <view class="trait-row">
              <text class="trait-label">高度</text>
              <text class="body">{{ detail.characteristics.typicalHeight }}</text>
            </view>
            <view v-if="detail.characteristics.notableFeatures.length" class="trait-row">
              <text class="trait-label">辨识</text>
              <text class="body">{{ detail.characteristics.notableFeatures.join('、') }}</text>
            </view>
          </view>
        </view>
      </view>
    </view>
  </view>
</template>

<style lang="scss" scoped>
$paper: #f1e7d2;
$ink: #222923;
$muted: #535a4f;
$red: #963e30;
$jade: #203b34;
$gilt: #d3b781;
$rule: rgba(57, 65, 55, 0.23);
$serif: "Songti SC", "Noto Serif CJK SC", "KaiTi", "SimSun", serif;

.folio {
  min-height: 100vh;
  color: $ink;
  background: radial-gradient(ellipse at 44% 0, #31473e, #142821 72%);
  box-sizing: border-box;
  padding-bottom: 40rpx;
}

.folio-nav {
  color: #f9eed7;
  background: linear-gradient(110deg, #192d28, #304b40 50%, #192d28);
  border-bottom: 1px solid rgba($gilt, 0.6);
}

.nav-row {
  position: relative;
  max-width: 566px;
  margin: 0 auto;
  display: flex;
  align-items: center;
  justify-content: center;
}

.nav-title {
  color: #fbefd6;
  font-family: $serif;
  font-size: 32rpx;
  font-weight: 700;
  letter-spacing: 7rpx;
}

.nav-back {
  position: absolute;
  left: 24rpx;
  margin: 0;
  min-height: 44px;
  padding: 0 10rpx;
  color: #f2dcb1;
  background: transparent;
  border: 0;
  font-family: $serif;
  font-size: 24rpx;
}

.nav-back-content {
  display: flex;
  align-items: center;
  gap: 10rpx;
  white-space: nowrap;
}

.nav-back::after {
  border: 0;
}

.back-icon {
  position: relative;
  width: 32rpx;
  height: 18rpx;
}

.back-icon::before,
.back-icon::after {
  position: absolute;
  content: "";
}

.back-icon::before {
  inset: 50% 0 auto 0;
  border-top: 1px solid currentColor;
}

.back-icon::after {
  top: 50%;
  left: 1px;
  width: 11rpx;
  height: 11rpx;
  border-left: 1px solid currentColor;
  border-bottom: 1px solid currentColor;
  transform: translateY(-45%) rotate(45deg);
}

.folio-content {
  position: relative;
  max-width: 540px;
  margin: 14rpx auto 0;
  width: calc(100% - 32rpx);
  padding: 0 0 44rpx;
  background: $paper;
  border: 1px solid #ac935e;
  box-shadow: 0 9rpx 20rpx rgba(#0b1e18, 0.32);
  box-sizing: border-box;
  overflow: hidden;
}

.folio-paper {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  opacity: 0.73;
  pointer-events: none;
}

.plate {
  position: relative;
  display: grid;
  grid-template-columns: minmax(0, 1fr) 134rpx;
  padding: 24rpx 28rpx 5rpx 14rpx;
  box-sizing: border-box;
  min-height: 560rpx;
  overflow: hidden;
}

.plate-wash {
  position: absolute;
  top: 0;
  bottom: 0;
  left: 0;
  width: 80%;
  height: 100%;
  opacity: 0.52;
  -webkit-mask-image: linear-gradient(#000 72%, transparent);
  mask-image: linear-gradient(#000 72%, transparent);
  pointer-events: none;
}

.inscription {
  position: relative;
  z-index: 1;
  grid-column: 2;
  grid-row: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  padding-top: 32rpx;
  min-width: 0;
}

.species-name {
  display: block;
  writing-mode: vertical-rl;
  color: $ink;
  font-family: $serif;
  font-size: 79rpx;
  font-weight: 700;
  letter-spacing: 10rpx;
  line-height: 1.14;
}

.species-name-long {
  writing-mode: horizontal-tb;
  font-size: 47rpx;
  letter-spacing: 3rpx;
  text-align: center;
  overflow-wrap: anywhere;
}

.family-seal {
  display: inline-block;
  margin-top: 14rpx;
  padding: 3rpx 9rpx;
  border: 1px solid $red;
  border-radius: 2rpx 1rpx 3rpx 1rpx;
  color: $red;
  font-family: $serif;
  font-size: 23rpx;
  font-weight: 700;
  line-height: 1.4;
  max-width: 100%;
  box-sizing: border-box;
  overflow-wrap: anywhere;
}

.stage-picker {
  position: relative;
  display: flex;
  align-items: stretch;
  margin: 4rpx 32rpx 0;
  border-top: 1px solid rgba(#806b46, 0.44);
  border-bottom: 1px solid rgba(#806b46, 0.44);
}

.stage-button {
  position: relative;
  flex: 1;
  min-width: 0;
  min-height: max(44px, 74rpx);
  box-sizing: border-box;
  margin: 0;
  padding: 0 4rpx;
  background: rgba(#fff9ea, 0.18);
  border: 0;
  border-radius: 0;
  font-family: $serif;
  font-size: 24rpx;
  line-height: 1.35;
  color: $muted;
}

.stage-button + .stage-button {
  border-left: 1px solid rgba(#806b46, 0.25);
}

.stage-button:active {
  opacity: 0.78;
}

.stage-button:focus-visible {
  outline: 2px solid $red;
  outline-offset: -3px;
}

.stage-button-content {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 9rpx;
  white-space: nowrap;
}

.stage-button::after {
  border: 0;
}

.stage-button-active {
  color: #fff1d7;
  background: linear-gradient(105deg, #37544a, $jade);
  font-weight: 700;

  &::before {
    position: absolute;
    bottom: -1px;
    left: calc(50% - 4rpx);
    width: 8rpx;
    height: 8rpx;
    background: #bd644a;
    content: "";
    transform: translateY(50%) rotate(45deg);
  }
}

.stage-icon {
  position: relative;
  flex: 0 0 30rpx;
  height: 30rpx;
}

.stage-icon::before,
.stage-icon::after {
  content: "";
  position: absolute;
}

.icon-origin {
  height: 22rpx;
  border: 1px solid currentColor;
  box-sizing: border-box;
  border-radius: 2rpx;
  overflow: hidden;
}

.icon-origin::before {
  left: 7rpx;
  bottom: -8rpx;
  width: 15rpx;
  height: 15rpx;
  border-top: 1px solid currentColor;
  border-left: 1px solid currentColor;
  transform: rotate(45deg);
}

.icon-origin::after {
  top: 3rpx;
  right: 4rpx;
  width: 4rpx;
  height: 4rpx;
  border-radius: 50%;
  background: currentColor;
}

.icon-sprout::before,
.icon-sprout::after {
  top: 7rpx;
  width: 13rpx;
  height: 9rpx;
  border: 1px solid currentColor;
}

.icon-sprout::before {
  left: 0;
  border-radius: 1rpx 10rpx;
  transform: rotate(12deg);
}

.icon-sprout::after {
  right: 0;
  border-radius: 10rpx 1rpx;
  transform: rotate(-12deg);
}

.icon-sprout .icon-core {
  position: absolute;
  top: 15rpx;
  left: 50%;
  height: 13rpx;
  border-left: 1px solid currentColor;
}

.icon-bloom::before,
.icon-bloom::after {
  inset: 1rpx 7rpx;
  border: 1px solid currentColor;
  border-radius: 50%;
}

.icon-bloom::after {
  transform: rotate(90deg);
}

.icon-bloom .icon-core {
  position: absolute;
  inset: 10rpx;
  border-radius: 50%;
  background: currentColor;
}

.figure {
  position: relative;
  z-index: 1;
  grid-column: 1;
  grid-row: 1;
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
  min-width: 0;
  padding-top: 12rpx;
  padding-bottom: 10rpx;
}

.portrait {
  position: relative;
  height: 468rpx;
  display: flex;
  align-items: center;
  justify-content: center;
}

.portrait-image {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}

.portrait-photo .portrait-image {
  top: auto;
  bottom: 16rpx;
  left: 4%;
  width: 92%;
  height: 84%;
}

.portrait-sprout .portrait-image {
  top: auto;
  left: 10%;
  bottom: 12rpx;
  width: 80%;
  height: 82%;
}

.portrait-empty {
  color: $muted;
  font-size: 24rpx;
  letter-spacing: 3rpx;
}

.caption {
  min-height: 56rpx;
  display: flex;
  flex-wrap: wrap;
  align-content: center;
  align-items: baseline;
  gap: 4rpx 16rpx;
  margin: 0 18rpx;
}

.scientific-name {
  color: #263b32;
  font: italic 27rpx/1.35 Georgia, serif;
  overflow-wrap: anywhere;
}

.portrait-credit {
  color: $muted;
  font-size: 20rpx;
  line-height: 1.45;
}

.genus-label {
  color: $muted;
  font-family: $serif;
  font-size: 22rpx;
}

.folio-notes {
  position: relative;
  margin: 0 32rpx;
  padding: 22rpx 6rpx 18rpx;
}

.aliases {
  display: block;
  margin-bottom: 10rpx;
  color: $muted;
  font-size: 23rpx;
  font-family: $serif;
}

.collection-record {
  position: relative;
  display: flex;
  flex-wrap: wrap;
  gap: 18rpx 32rpx;
  padding: 10rpx 0 18rpx;
  border-bottom: 1px solid rgba($jade, 0.28);
}

.record-field + .record-field {
  padding-left: 30rpx;
  border-left: 1px solid rgba($jade, 0.23);
}

.record-field {
  display: flex;
  flex-direction: column;
  gap: 6rpx;
}

.record-label {
  color: $jade;
  font-size: 22rpx;
  letter-spacing: 2rpx;
}

.record-value {
  color: $ink;
  font-family: Georgia, $serif;
  font-size: 30rpx;
  font-weight: 700;
}

.note-section {
  display: grid;
  grid-template-columns: 58rpx minmax(0, 1fr);
  gap: 18rpx;
  align-items: start;
  margin-top: 32rpx;
}

.section-title {
  display: block;
  justify-self: start;
  writing-mode: vertical-rl;
  padding: 9rpx 3rpx 7rpx;
  border: 1px solid rgba($red, 0.55);
  color: $red;
  font-family: $serif;
  font-size: 26rpx;
  font-weight: 700;
  letter-spacing: 4rpx;
}

.body {
  display: block;
  color: $ink;
  font-size: 27rpx;
  line-height: 1.78;
  overflow-wrap: anywhere;
}

.trait-row {
  display: flex;
  align-items: baseline;
  gap: 22rpx;
  padding: 13rpx 0;
  border-bottom: 1px solid $rule;
}

.trait-row:first-child {
  padding-top: 0;
}

.trait-row:last-child {
  border-bottom: 0;
}

.trait-label {
  flex: 0 0 64rpx;
  color: $muted;
  font-family: $serif;
  font-size: 24rpx;
}

.notice {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 16rpx;
  margin: 24rpx auto 0;
  width: calc(100% - 40rpx);
  max-width: 540px;
  box-sizing: border-box;
  padding: 105rpx 44rpx;
  background: $paper;
  border: 1px solid $gilt;
  color: $muted;
  font-size: 26rpx;
  text-align: center;
}

.notice-title {
  color: $ink;
  font-family: $serif;
  font-size: 38rpx;
  font-weight: 700;
}

.retry {
  margin-top: 12rpx;
  padding: 0 36rpx;
  color: #f9eed7;
  background: $jade;
  border: 1px solid #92754b;
  border-radius: 3rpx;
  font-size: 26rpx;
}

.retry::after {
  border: 0;
}
</style>
