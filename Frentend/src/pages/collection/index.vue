<script setup lang="ts">
import { onShow } from "@dcloudio/uni-app";
import { allPages } from "@/services/pages";
import { searchSpecies } from "@/services/species-service";
import type { PlantSpecies } from "@/types/plant-species";
import { useAuthState } from "@/composables/useAuthState";
import { computed, ref, watch } from "vue";
import EmptyState from "@/components/common/EmptyState.vue";
import ErrorState from "@/components/common/ErrorState.vue";
import LoadingState from "@/components/common/LoadingState.vue";
import AppTabBar from "@/components/layout/AppTabBar.vue";
import CodexTabs from "@/components/layout/CodexTabs.vue";
import SpecimenCard from "@/components/plant/SpecimenCard.vue";
import PlantJournalCover from "@/components/plant/PlantJournalCover.vue";
import { useMainTabPage } from "@/composables/useMainTabPage";
import { usePageState } from "@/composables/usePageState";
import { MainTab } from "@/enums/main-tab";
import {
    groupInstancesBySpecies,
    listDiscoveredSpecies,
    listInstances,
} from "@/services/collection-service";
import type { CodexProgress as CodexProgressView, DiscoveredSpeciesView, InstanceCard } from "@/types/views";
import { toUserMessage } from "@/utils/business-error";
import { enterPrivatePage, openCapture, openInstanceDetail, openSpeciesDetail } from "@/utils/navigation";

useMainTabPage(MainTab.Collection);

type CollectionTab = "species" | "instances";

const CODEX_TABS: { id: CollectionTab; label: string }[] = [
    { id: "species", label: "物种图鉴" },
    { id: "instances", label: "个体收藏" },
];

const tab = ref<CollectionTab>("species");
const species = ref<DiscoveredSpeciesView[]>([]);
const items = ref<InstanceCard[]>([]);
const unknown = ref<PlantSpecies[]>([]);
const favoritesOnly = ref(false);
const instanceGroups = computed(() => groupInstancesBySpecies(
    favoritesOnly.value ? items.value.filter(item => item.favorite) : items.value,
));

function leafIcon(shape: string): string {
    const variants: [RegExp, string][] = [
        [/扇/, "fan"], [/开裂/, "split"], [/盾/, "round"], [/心/, "heart"],
        [/掌/, "palm"], [/羽/, "compound"], [/剑|披针/, "blade"],
    ];
    return "/static/leaf-" + (variants.find(([pattern]) => pattern.test(shape))?.[1] ?? "oval") + ".svg";
}

function showClue(item: PlantSpecies): void {
    uni.showModal({
        title: item.family + " · 探索线索",
        content: [item.characteristics.leafShape, ...item.characteristics.notableFeatures].join("。"),
        confirmText: "去收录",
        cancelText: "继续翻阅",
        success: result => { if (result.confirm) handleCapture(); },
    });
}
const progress = ref<CodexProgressView>({
    unlockedCount: 0,
    catalogCount: 0,
});
const { isLoading, isError, isEmpty, isSuccess, errorMessage, prepareLoad, isCurrentLoad, setSuccess, setEmpty, setError } =
    usePageState();

const { profile } = useAuthState();
watch(() => profile.value?.id, () => {
    const ticket = prepareLoad();
    species.value = [];
    unknown.value = [];
    items.value = [];
    favoritesOnly.value = false;
    progress.value = { unlockedCount: 0, catalogCount: 0 };
    setEmpty(ticket);
}, { flush: "sync" });

onShow((): void => {
    if (!enterPrivatePage()) {
        return;
    }
    void loadTab(tab.value);
});

async function loadTab(nextTab: CollectionTab): Promise<void> {
    const ticket = prepareLoad();
    try {
        const [known, catalog, records] = await Promise.all([
            allPages(listDiscoveredSpecies), allPages(searchSpecies),
            nextTab === "instances" ? allPages(listInstances) : Promise.resolve([]),
        ]);
        if (!isCurrentLoad(ticket)) return;
        const ids = new Set(known.map(item => item.speciesId));
        progress.value = { unlockedCount: ids.size, catalogCount: catalog.length };
        species.value = known;
        unknown.value = catalog.filter(item => !ids.has(item.id));
        items.value = records;
        tab.value = nextTab;
        if (nextTab === "instances" && !records.length) setEmpty(ticket);
        else setSuccess(ticket);
    } catch (error) {
        setError(toUserMessage(error, "植物谱加载失败"), ticket);
    }
}

function isCollectionTab(value: string): value is CollectionTab {
    return value === "species" || value === "instances";
}

function handleTab(next: string): void {
    if (!isCollectionTab(next) || tab.value === next) {
        return;
    }
    void loadTab(next);
}

function reloadCurrentTab(): void {
    void loadTab(tab.value);
}

function handleCapture(): void {
    openCapture();
}

function handleSpeciesTap(speciesId: string): void {
    openSpeciesDetail(speciesId);
}

function handleInstanceTap(instanceId: string): void {
    openInstanceDetail(instanceId);
}
</script>

<template>
    <view class="page">
        <view class="codex-fixed">
            <view class="summary">
                <view class="summary-head">
                    <view>
                        <text class="kicker">EXPLORER’S CODEX</text>
                        <text class="heading">远征图鉴</text>
                    </view>
                    <text class="score">已发现 {{ progress.unlockedCount }} / {{ progress.catalogCount }} 种</text>
                </view>
                <view class="track"><view class="fill" :style="{ width: (100 * progress.unlockedCount / Math.max(1, progress.catalogCount)) + '%' }" /></view>
            </view>
            <CodexTabs :tabs="CODEX_TABS" :model-value="tab" @update:model-value="handleTab" />
        </view>
        <scroll-view scroll-y enable-flex class="collection-scroll" :show-scrollbar="false">
            <LoadingState v-if="isLoading" />
            <ErrorState v-else-if="isError" :message="errorMessage" @action="reloadCurrentTab" />
            <EmptyState
                v-else-if="isEmpty"
                title="图鉴尚未点亮"
                description="成功收录后，物种进入图鉴，每一次收录都会留下独立个体。"
                action-text="去收录"
                @action="handleCapture" />
            <view v-else-if="isSuccess && tab === 'species'" class="grid">
                <view v-for="card in species" :key="card.speciesId" class="cell">
                    <PlantJournalCover
                        :item-id="card.speciesId"
                        :title="card.chineseName"
                        :latin-name="card.scientificName"
                        :image-url="card.coverImageUrl"
                        :family="card.family"
                        :captured-at="card.firstDiscoveredAt"
                        @tap="handleSpeciesTap" />
                </view>
                <view v-for="item in unknown" :key="item.id" class="cell">
                    <SpecimenCard
                        clue
                        :item-id="item.id"
                        :title="item.family"
                        :latin-name="item.characteristics.leafShape"
                        :image-url="leafIcon(item.characteristics.leafShape)"
                        @tap="showClue(item)" />
                </view>
            </view>
            <view v-else-if="isSuccess" class="grid">
                <view class="filter" @tap="favoritesOnly = !favoritesOnly">
                    {{ favoritesOnly ? '★ 只看喜欢 · 显示全部' : '☆ 只看喜欢' }}
                </view>
                <text v-if="!instanceGroups.length" class="filter">打开个体档案，点亮星标就能在这里找到它。</text>
                <view v-for="group in instanceGroups" :key="group.speciesId" class="cell">
                    <PlantJournalCover
                        :item-id="group.latestInstance.instanceId"
                        :title="group.latestInstance.nickname || group.chineseName"
                        :latin-name="group.scientificName"
                        :image-url="group.latestInstance.coverImageUrl"
                        :family="group.family"
                        :captured-at="group.latestInstance.capturedAt"
                        :count="group.instanceCount"
                        @tap="handleInstanceTap" />
                </view>
            </view>
        </scroll-view>
        <!-- #ifdef H5 -->
        <AppTabBar />
        <!-- #endif -->
    </view>
</template>

<style scoped>
.page { height: 100vh; display: flex; flex-direction: column; overflow: hidden; background: radial-gradient(#d4a3590e 1px, transparent 0) 0 0 / 24rpx 24rpx, #0e1914; }
.codex-fixed { padding: 32rpx 32rpx 0; }
.summary {
    padding: 22rpx 30rpx 24rpx;
    border: 1px solid #8c7546;
    border-radius: 22rpx 6rpx;
    background: radial-gradient(ellipse at top left, #2a4130, #12241b 85%);
    box-shadow: inset 0 0 0 6rpx #15271d, inset 0 0 0 7rpx #766642;
}
.kicker { display: block; color: #ba9c61; font: 19rpx/1.5 Georgia,serif; letter-spacing: 3rpx; }
.summary-head { display: flex; align-items: center; justify-content: space-between; }
.heading { color: #fff4da; font-size: 38rpx; font-weight: bold; }
.score { font-size: 26rpx; color: #efd398; }
.track { background: #395546; border-radius: 8rpx; margin: 16rpx 0 0; height: 9rpx; overflow: hidden; }
.fill { background: linear-gradient(90deg,#896231,#ffe2a3); height: 100%; }
.collection-scroll { flex: 1; height: 0; min-height: 0; }
.grid { display: flex; flex-wrap: wrap; padding: 12rpx 22rpx calc(220rpx + env(safe-area-inset-bottom)); }
.filter { width: 100%; color: #cedccc; padding: 22rpx 12rpx; font-size: 27rpx; }
.cell { width: 50%; padding: 10rpx; box-sizing: border-box; }
</style>
