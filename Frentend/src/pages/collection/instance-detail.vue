<script setup lang="ts">
import { onLoad } from "@dcloudio/uni-app";
import { ref } from "vue";
import AppButton from "@/components/common/AppButton.vue";
import ErrorState from "@/components/common/ErrorState.vue";
import LoadingState from "@/components/common/LoadingState.vue";
import SpecimenSheetDeck from "@/components/plant/SpecimenSheetDeck.vue";
import { usePageState } from "@/composables/usePageState";
import { ConfirmationType } from "@/enums/confirmation-type";
import { getRepositories } from "@/repositories/create-repository";
import type { ArchiveChanges } from "@/repositories/interfaces/collection-repository";
import { getInstanceDetail } from "@/services/collection-service";
import type { InstanceCard, InstanceDetailView } from "@/types/views";
import { toUserMessage } from "@/utils/business-error";
import { formatDateTime } from "@/utils/date";
import { enterPrivatePage, openSpeciesDetail, showErrorToast } from "@/utils/navigation";

const detail = ref<InstanceDetailView | null>(null);
const deckItems = ref<InstanceCard[]>([]);
const currentInstanceId = ref("");
const editing = ref(false);
const saving = ref(false);
const nickname = ref("");
const note = ref("");

function editArchive(): void {
    nickname.value = detail.value?.nickname ?? "";
    note.value = detail.value?.note ?? "";
    editing.value = true;
}

async function update(changes: ArchiveChanges): Promise<void> {
    if (saving.value || switching.value || !detail.value) return;
    saving.value = true;
    const id = detail.value.instanceId;
    try {
        await getRepositories().collection.updateInstance(id, changes);
        detail.value = await getInstanceDetail(id);
        editing.value = false;
        uni.showToast({ title: "已保存", icon: "success" });
    } catch (error) {
        showErrorToast(toUserMessage(error, "保存失败，请重试"));
    } finally {
        saving.value = false;
    }
}
const switching = ref(false);
const { isLoading, isError, isSuccess, errorMessage, prepareLoad, isCurrentLoad, setSuccess, setError } =
    usePageState();

onLoad((query: Record<string, string | undefined> | undefined): void => {
    if (!enterPrivatePage()) {
        return;
    }
    const id = query?.id;
    if (!id) {
        setError("缺少个体 ID");
        return;
    }
    currentInstanceId.value = id;
    void loadDetail(id, true);
});

function toInstanceCard(data: InstanceDetailView): InstanceCard {
    return {
        instanceId: data.instanceId,
        speciesId: data.speciesId,
        chineseName: data.chineseName,
        scientificName: data.scientificName,
        family: data.family,
        coverImageUrl: data.coverImageUrl,
        capturedAt: data.capturedAt,
        discoveryType: data.discoveryType,
    };
}

async function loadDetail(instanceId: string, initializeDeck: boolean): Promise<void> {
    const ticket = initializeDeck ? prepareLoad() : 0;
    try {
        const data = await getInstanceDetail(instanceId);
        if (initializeDeck && !isCurrentLoad(ticket)) {
            return;
        }
        detail.value = data;
        currentInstanceId.value = data.instanceId;
        if (initializeDeck) {
            deckItems.value = [toInstanceCard(data), ...data.relatedInstances];
            setSuccess(ticket);
        }
    } catch (error) {
        const message = toUserMessage(error, "个体详情加载失败");
        if (initializeDeck) {
            setError(message, ticket);
            return;
        }
        showErrorToast(message);
    }
}

function confirmationText(type: ConfirmationType): string {
    if (type === ConfirmationType.AiPrimary) {
        return "确认了主要识别结果";
    }
    if (type === ConfirmationType.AiCandidate) {
        return "从候选物种中选择";
    }
    return "手动搜索确认";
}

function handleRetry(): void {
    if (currentInstanceId.value) {
        void loadDetail(currentInstanceId.value, true);
    }
}

function handleSpecies(): void {
    if (!detail.value) {
        return;
    }
    openSpeciesDetail(detail.value.speciesId);
}

async function handleDeckSelect(card: InstanceCard): Promise<void> {
    if (editing.value || saving.value || switching.value || card.instanceId === detail.value?.instanceId) {
        return;
    }
    switching.value = true;
    try {
        await loadDetail(card.instanceId, false);
    } finally {
        switching.value = false;
    }
}
</script>

<template>
    <view class="page">
        <LoadingState v-if="isLoading" />
        <ErrorState v-else-if="isError" :message="errorMessage" @action="handleRetry" />
        <view v-else-if="isSuccess && detail">
            <SpecimenSheetDeck :items="deckItems" :active-id="detail.instanceId" @select="handleDeckSelect" />
            <text v-if="switching" class="switching">正在翻阅另一份个体档案…</text>
            <view v-if="editing" class="block">
                <text class="label">昵称</text>
                <input v-model="nickname" maxlength="24" class="field" placeholder="给这株植物取个名字" />
                <text class="label">观察笔记 · {{ note.length }} / 500</text>
                <textarea v-model="note" maxlength="500" class="field notes" placeholder="记录它的样子和相遇的故事" />
                <AppButton text="保存档案" :loading="saving" @tap="update({ nickname, note })" />
                <AppButton type="ghost" text="取消" :disabled="saving" @tap="editing = false" />
            </view>
            <view v-else class="block">
                <view class="tools">
                    <text @tap="update({ favorite: !detail.favorite })">{{ detail.favorite ? '★ 已喜欢' : '☆ 喜欢' }}</text>
                    <text @tap="update({ featured: !detail.featured })">{{ detail.featured ? '恢复自动展示' : '展示在营地' }}</text>
                    <text @tap="editArchive">编辑档案</text>
                </view>
                <text class="label">收录时间</text>
                <text class="value">{{ formatDateTime(detail.capturedAt) }}</text>
                <text class="label">确认方式</text>
                <text class="value">{{ confirmationText(detail.confirmationType) }}</text>
                <text v-if="detail.nickname" class="label">昵称</text>
                <text v-if="detail.nickname" class="value">{{ detail.nickname }}</text>
                <text v-if="detail.note" class="label">备注</text>
                <text v-if="detail.note" class="value">{{ detail.note }}</text>
            </view>
            <AppButton text="查看物种档案" type="secondary" @tap="handleSpecies" />
        </view>
    </view>
</template>

<style lang="scss" scoped>
.tools { display: flex; justify-content: space-between; color: var(--color-brass-hi); font-size: 26rpx; }
.tools text { padding: 20rpx 0; }
.field { width: 100%; box-sizing: border-box; background: var(--bg-main); color: var(--text-primary); border-radius: 14rpx; height: 84rpx; padding: 16rpx; margin: 12rpx 0 24rpx; }
.notes { height: 240rpx; }
.page {
    min-height: 100vh;
    padding: 24rpx 32rpx 48rpx;
    background-color: #0f1914;
    background-image: radial-gradient(rgba(212, 163, 89, 0.05) 1px, transparent 0);
    background-size: 24rpx 24rpx;
}

.block {
    margin: 28rpx 0;
    background: rgba(14, 34, 26, 0.94);
    border: 1rpx solid rgba(232, 197, 106, 0.25);
    border-radius: 24rpx;
    padding: 24rpx;
}

.label {
    display: block;
    font-size: 22rpx;
    color: #8ea394;
}

.value {
    display: block;
    margin: 8rpx 0 20rpx;
    font-size: 28rpx;
    color: #f4efe2;
}

.switching {
    display: block;
    margin-top: -8rpx;
    color: #8fa597;
    text-align: center;
    font-size: 20rpx;
}
</style>
