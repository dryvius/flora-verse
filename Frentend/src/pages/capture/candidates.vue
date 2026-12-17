<script setup lang="ts">
import { onShow } from "@dcloudio/uni-app";
import { computed, ref } from "vue";
import AppButton from "@/components/common/AppButton.vue";
import { ConfirmationType } from "@/enums/confirmation-type";
import { DiscoveryType } from "@/enums/discovery-type";
import { resolveImageUrl } from "@/services/image-service";
import { confirmCapture } from "@/services/capture-service";
import { useCaptureSessionStore } from "@/stores/capture-session-store";
import { allPages } from "@/services/pages";
import { searchSpecies } from "@/services/species-service";
import { listDiscoveredSpecies } from "@/services/collection-service";
import type { PlantSpecies } from "@/types/plant-species";
import { toUserMessage } from "@/utils/business-error";
import { enterPrivatePage, openCaptureSuccess, showErrorToast, switchToCapture } from "@/utils/navigation";

const session = useCaptureSessionStore();
const selectedId = ref("");
const submitting = ref(false);
const keyword = ref("");
const catalog = ref<PlantSpecies[]>([]);
const photos = ref<Record<string, string>>({});
const loading = ref(true);
const errorText = ref("");
const suggestions = computed(() => session.task?.candidates.map(item => item.speciesId) ?? []);
const candidates = computed(() => {
    const term = keyword.value.trim().toLowerCase();
    if (!term) return suggestions.value.flatMap(id => catalog.value.filter(item => item.id === id));
    return catalog.value.filter(item => [item.chineseName, item.scientificName, ...item.commonNames]
        .some(name => name.toLowerCase().includes(term)));
});

function preview(url: string): void {
    uni.previewImage({ urls: [url] });
}

onShow(async () => {
    if (!enterPrivatePage()) return;
    try {
        const [items, known] = await Promise.all([allPages(searchSpecies), allPages(listDiscoveredSpecies)]);
        catalog.value = items;
        photos.value = Object.fromEntries(known.map(item => [item.speciesId, item.previews[0]?.coverImageUrl ?? ""]));
        photos.value.spc_epipremnum_aureum = "/static/plants/EpipremnumAureum.jpg";
        errorText.value = "";
    } catch (error) {
        errorText.value = toUserMessage(error, "物种库加载失败，请返回重试");
    } finally {
        loading.value = false;
    }
});

async function handleConfirm(): Promise<void> {
    const candidate = candidates.value.find(item => item.id === selectedId.value);
    if (!session.task || !candidate || submitting.value) {
        return;
    }
    submitting.value = true;
    try {
        const result = await confirmCapture({
            recognitionTaskId: session.task.id,
            speciesId: candidate.id,
            confirmationType: keyword.value.trim() ? ConfirmationType.ManualSearch : ConfirmationType.AiCandidate,
            imageKey: session.imageKey,
            idempotencyKey: session.idempotencyKey,
        });
        session.setSuccess({
            instanceId: result.instance.id,
            speciesId: result.species.id,
            chineseName: result.species.chineseName,
            scientificName: result.species.scientificName,
            coverImageUrl: resolveImageUrl(result.instance.coverImageKey),
            capturedAt: result.instance.capturedAt,
            discoveryType: result.isFirstDiscovery ? DiscoveryType.First : DiscoveryType.Repeat,
            collectionCode: result.instance.id.slice(-8).toUpperCase(),
        });
        openCaptureSuccess();
    } catch (error) {
        showErrorToast(toUserMessage(error, "收录失败，可安全重试"));
    } finally {
        submitting.value = false;
    }
}

function handleCancel(): void {
    if (submitting.value) return;
    session.reset();
    switchToCapture();
}
</script>

<template>
    <view class="page">
        <image class="source" :src="session.localFilePath" mode="aspectFit" @tap="preview(session.localFilePath)" />
        <text class="lead">模拟候选 · 对照叶形选一种，点照片可放大</text>
        <input v-model="keyword" class="query" placeholder="搜索中文名、别名或学名" @input="selectedId = ''" />
        <view v-for="item in candidates" :key="item.id" class="item"
            :class="{ active: item.id === selectedId }" @tap="selectedId = item.id">
            <view v-if="photos[item.id]" class="sample" @tap.stop="preview(photos[item.id] || '')">
                <image :src="photos[item.id]" mode="aspectFill" />
                <text>{{ item.id === 'spc_epipremnum_aureum' ? '参考图' : '我的记录' }}</text>
            </view>
            <text class="name">{{ selectedId === item.id ? '✓ ' : '' }}{{ item.chineseName }}</text>
            <text class="sci">{{ item.scientificName }}</text>
            <text class="meta">{{ item.characteristics.leafShape }} · {{ item.characteristics.notableFeatures[0] }}</text>
        </view>
        <view v-if="!candidates.length" class="empty">{{ loading ? '正在查阅…' : errorText || '没有匹配的物种，请换个名称或重新拍摄' }}</view>
        <view class="footer">
            <AppButton text="确认选择并收录" :disabled="!selectedId" :loading="submitting" @tap="handleConfirm" />
            <view class="gap" />
            <AppButton text="放弃本次收录" type="ghost" @tap="handleCancel" />
        </view>
    </view>
</template>

<style lang="scss" scoped>
.source { width: 100%; height: 320rpx; margin-bottom: 16rpx; }
.query { background: var(--bg-card-dark); color: var(--text-primary); padding: 20rpx; border-radius: 16rpx; margin-bottom: 20rpx; }
.sample { float: right; text-align: center; font-size: 22rpx; color: var(--color-brass-hi); }
.sample image { display: block; width: 110rpx; height: 100rpx; border-radius: 10rpx; }
.page {
    min-height: 100vh;
    padding: 24rpx 32rpx 48rpx;
    background: var(--bg-main);
}

.lead {
    display: block;
    margin-bottom: 24rpx;
    color: #8ea394;
    font-size: 26rpx;
    line-height: 1.6;
}

.item {
    background: rgba(14, 34, 26, 0.94);
    border-radius: 20rpx;
    padding: 24rpx;
    margin-bottom: 16rpx;
    border: 2rpx solid rgba(232, 197, 106, 0.18);
}

.active {
    border-color: #e8c56a;
    background: rgba(232, 197, 106, 0.12);
}

.name {
    display: block;
    font-size: 32rpx;
    font-weight: 700;
}

.sci,
.meta {
    display: block;
    margin-top: 6rpx;
    font-size: 24rpx;
    color: #8ea394;
}

.empty {
    padding: 40rpx 0;
    color: #8ea394;
}

.footer {
    margin-top: 24rpx;
}

.gap {
    height: 16rpx;
}
</style>
