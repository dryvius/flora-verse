<script setup lang="ts">
import { onShow } from "@dcloudio/uni-app";
import { computed, ref, watch } from "vue";
import CampGreenhouseEmpty from "@/components/camp/CampGreenhouseEmpty.vue";
import CampGreenhouseStage from "@/components/camp/CampGreenhouseStage.vue";
import CampPlayerHeader from "@/components/camp/CampPlayerHeader.vue";
import CampRecentRail from "@/components/camp/CampRecentRail.vue";
import CampWeatherStation from "@/components/camp/CampWeatherStation.vue";
import ErrorState from "@/components/common/ErrorState.vue";
import LoadingState from "@/components/common/LoadingState.vue";
import AppTabBar from "@/components/layout/AppTabBar.vue";
import { useAuthState } from "@/composables/useAuthState";
import { useMainTabPage } from "@/composables/useMainTabPage";
import { usePageState } from "@/composables/usePageState";
import { AuthStatus } from "@/enums/auth-status";
import { CampWeather } from "@/enums/camp-weather";
import { MainTab } from "@/enums/main-tab";
import { createGuestCampOverview, resolveCampPlayerName, shouldPresentGuestCamp } from "@/pages/home/camp-guest";
import { getHomeOverview } from "@/services/home-service";
import type { HomeOverview } from "@/types/views";
import { toUserMessage } from "@/utils/business-error";
import { openCapture, openExplorer, openInstanceDetail, switchToCollection } from "@/utils/navigation";

useMainTabPage(MainTab.Home);

const { authStatus, bootstrapped, profile } = useAuthState();
const overview = ref<HomeOverview | null>(null);
const { isError, isSuccess, errorMessage, prepareLoad, isCurrentLoad, setSuccess, setError } = usePageState();
let overviewEpoch = 0;

const showPrivate = computed((): boolean => authStatus.value === AuthStatus.Authenticated);
const campPlayerName = computed((): string => resolveCampPlayerName(showPrivate.value, profile.value));
const featuredWeather = computed((): CampWeather => overview.value?.weatherStation.weather ?? CampWeather.Sunny);

onShow((): void => {
    void loadOverview();
});

watch([authStatus, bootstrapped], (): void => {
    void loadOverview();
});

async function loadOverview(): Promise<void> {
    overviewEpoch += 1;
    const epoch = overviewEpoch;
    if (shouldPresentGuestCamp(authStatus.value, bootstrapped.value)) {
        const ticket = prepareLoad();
        if (epoch !== overviewEpoch) {
            return;
        }
        overview.value = createGuestCampOverview();
        setSuccess(ticket);
        return;
    }
    if (!showPrivate.value) {
        overview.value = null;
        return;
    }
    const ticket = prepareLoad();
    try {
        const data = await getHomeOverview();
        if (!isCurrentLoad(ticket) || epoch !== overviewEpoch) {
            return;
        }
        overview.value = data;
        setSuccess(ticket);
    } catch (error) {
        if (epoch !== overviewEpoch) {
            return;
        }
        setError(toUserMessage(error, "营地加载失败"), ticket);
    }
}

function handleCapture(): void {
    openCapture();
}

function handleInstanceTap(instanceId: string): void {
    openInstanceDetail(instanceId);
}

function handleOpenProfile(): void {
    openExplorer();
}

function handleOpenCodex(): void {
    switchToCollection();
}
</script>

<template>
    <view class="page">
        <scroll-view scroll-y enable-flex class="board" :show-scrollbar="false">
            <view class="content">
                <LoadingState v-if="!overview && !isError" text="校准温室气象" />
                <ErrorState v-else-if="isError && !overview" :message="errorMessage" @action="loadOverview" />

                <template v-else-if="overview">
                    <CampPlayerHeader
                        :display-name="campPlayerName"
                        :discovered-species-count="overview.discoveredSpeciesCount"
                        :catalog-species-total="overview.catalogSpeciesTotal"
                        :show-codex="showPrivate"
                        @open-profile="handleOpenProfile" />

                    <view class="block stage">
                        <CampGreenhouseStage
                            v-if="overview.featuredPlant"
                            :plant="overview.featuredPlant"
                            :weather="featuredWeather"
                            @open-plant="handleInstanceTap" />
                        <CampGreenhouseEmpty v-else @explore="handleCapture" />
                    </view>

                    <CampWeatherStation :station="overview.weatherStation" />
                    <view v-if="!overview.featuredPlant" class="mission" @tap="showPrivate ? handleOpenCodex() : handleOpenProfile()">
                        <view>
                            <text class="eyebrow">◆　探索线索 · 01</text>
                            <text class="mission-title">寻找心形的叶子</text>
                            <text class="note">{{ showPrivate ? '从窗台上的藤蔓找起，去图鉴核对特征' : '登录后，查看图鉴里的探索线索' }}</text>
                        </view>
                        <text class="arrow">›</text>
                    </view>
                    <view v-if="showPrivate && overview.recentInstances.length" class="block rail">
                        <CampRecentRail
                            :items="overview.recentInstances"
                            @open-item="handleInstanceTap"
                            @open-codex="handleOpenCodex" />
                    </view>

                    <ErrorState v-if="isError" class="inline-error" :message="errorMessage" @action="loadOverview" />
                    <view v-else-if="isSuccess && showPrivate && overview.featuredPlant" class="footer-note" @tap="handleOpenCodex">
                        <text class="footer-text">去图鉴寻找线索或更换展示植物 ›</text>
                    </view>
                </template>
            </view>
        </scroll-view>
        <!-- #ifdef H5 -->
        <AppTabBar />
        <!-- #endif -->
    </view>
</template>

<style scoped>
.page { height: 100vh; background: radial-gradient(#d4a3590e 1px, transparent 0) 0 0 / 24rpx 24rpx, #0e1914; }
.board { height: 100%; }
.content { padding: 28rpx 32rpx calc(220rpx + env(safe-area-inset-bottom)); }
.stage { margin-top: 28rpx; }
.mission {
    display: flex; justify-content: space-between; align-items: center; padding: 30rpx 32rpx;
    border: 1px solid #8c7546; border-radius: 6rpx 24rpx;
    background: linear-gradient(120deg,#253929,#102119 85%);
    box-shadow: inset 0 0 0 6rpx #15271d, inset 0 0 0 7rpx #766642;
}
.eyebrow { color: #d9b66e; font-size: 23rpx; letter-spacing: 3rpx; }
.mission-title { display: block; margin: 10rpx 0; font-size: 34rpx; color: #f2e7ca; font-weight: bold; }
.note { font-size: 25rpx; color: #abc2b0; }
.arrow { font-size: 46rpx; color: #e6be77; }
.rail { margin-top: 32rpx; }
.footer-note { margin-top: 32rpx; font-size: 26rpx; text-align: center; color: #d5c394; }
.inline-error { margin-top: 24rpx; }
</style>
