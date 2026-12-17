<script setup lang="ts">
import { onLoad } from "@dcloudio/uni-app";
import { computed, ref } from "vue";
import { getCodexProgress, listInstances } from "@/services/collection-service";
import type { CodexProgress } from "@/types/views";
import AppButton from "@/components/common/AppButton.vue";
import CaptureJourney from "@/components/capture/CaptureJourney.vue";
import PlantSpecimenSheet from "@/components/plant/PlantSpecimenSheet.vue";
import { DiscoveryType } from "@/enums/discovery-type";
import { useCaptureSessionStore } from "@/stores/capture-session-store";
import { enterPrivatePage, openInstanceDetail, switchToCapture, switchToCollection } from "@/utils/navigation";

const session = useCaptureSessionStore();

const first = computed(() => session.successView?.discoveryType === DiscoveryType.First);
const progress = ref<CodexProgress>();
const count = ref(0);

onLoad((): void => {
    if (!enterPrivatePage()) {
        return;
    }
    if (!session.successView) {
        switchToCollection();
        return;
    }
    const speciesId = session.successView.speciesId;
    // A failed stats refresh must never trigger a second capture.
    void getCodexProgress().then(data => { progress.value = data; }).catch(() => {});
    void listInstances({ speciesId, pageSize: 1 }).then(data => { count.value = data.total; }).catch(() => {});
});

function handleDetail(): void {
    if (!session.successView) {
        return;
    }
    openInstanceDetail(session.successView.instanceId);
}

function handleContinue(): void {
    session.reset();
    switchToCapture();
}

function handleCollection(): void {
    session.reset();
    switchToCollection();
}
</script>

<template>
    <view v-if="session.successView" class="page">
        <CaptureJourney :current-step="4" />
        <text class="kicker">收录成功</text>
        <text class="title">{{ first ? "新物种发现" : "再次相遇" }}</text>
        <PlantSpecimenSheet
            :item-id="session.successView.instanceId"
            :title="session.successView.chineseName"
            :latin-name="session.successView.scientificName"
            :image-url="session.successView.coverImageUrl"
            :captured-at="session.successView.capturedAt"
            :note="`编号 ${session.successView.collectionCode}`"
            :is-new="session.successView.discoveryType === DiscoveryType.First" />
        <view class="receipt">
            <text v-if="first && progress">已发现物种　{{ progress.unlockedCount - 1 }} → {{ progress.unlockedCount }} / {{ progress.catalogCount }}</text>
            <text v-else-if="count">这是你收录的第 {{ count }} 株{{ session.successView.chineseName }}</text>
            <text v-else>{{ session.successView.chineseName }}已收入个体收藏</text>
            <view v-if="progress && first" class="track"><view class="fill" :style="{ width: (100 * progress.unlockedCount / Math.max(1, progress.catalogCount)) + '%' }" /></view>
            <text class="hint">{{ first ? "图鉴已点亮，给这株植物取个名字吧" : "已新增独立档案，可翻阅同种植物的照片" }}</text>
        </view>
        <view class="actions">
            <AppButton :text="first ? '为它写档案' : '对比同种收藏'" @tap="handleDetail" />
            <view class="gap" />
            <AppButton text="继续收录" type="secondary" @tap="handleContinue" />
            <view class="gap" />
            <AppButton text="返回图鉴" type="ghost" @tap="handleCollection" />
        </view>
    </view>
</template>

<style lang="scss" scoped>
.page {
    min-height: 100vh;
    padding: 36rpx 32rpx 64rpx;
    background-color: #0f1914;
    background-image: radial-gradient(rgba(212, 163, 89, 0.05) 1px, transparent 0);
    background-size: 24rpx 24rpx;
}

.kicker {
    display: block;
    margin-top: 28rpx;
    font-size: 20rpx;
    letter-spacing: 8rpx;
    color: #d4a359;
}

.title {
    display: block;
    margin: 8rpx 0 24rpx;
    font-size: 48rpx;
    font-weight: 800;
    color: #ece9df;
}

.receipt {
    margin-top: 24rpx;
    padding: 26rpx;
    border-radius: 20rpx;
    background: var(--bg-card-dark);
    color: var(--color-brass-hi);
    font-size: 30rpx;
    animation: reveal 350ms ease-out;
}
@keyframes reveal { from { opacity: 0; transform: translateY(12rpx); } to { opacity: 1; transform: translateY(0); } }
.hint { display: block; margin-top: 12rpx; font-size: 24rpx; color: var(--text-secondary); }
.track { margin-top: 18rpx; height: 8rpx; background: var(--bg-main); }
.fill { height: 100%; background: var(--color-amber-gold); }
.actions {
    margin-top: 32rpx;
}

.gap {
    height: 16rpx;
}
</style>
