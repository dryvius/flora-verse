<script setup lang="ts">
import { onShow } from "@dcloudio/uni-app";
import { computed, ref, watch } from "vue";
import ErrorState from "@/components/common/ErrorState.vue";
import LoadingState from "@/components/common/LoadingState.vue";
import AppTabBar from "@/components/layout/AppTabBar.vue";
import { useAuthState } from "@/composables/useAuthState";
import { useMainTabPage } from "@/composables/useMainTabPage";
import { usePageState } from "@/composables/usePageState";
import { MainTab } from "@/enums/main-tab";
import {
    resolveExplorerRank,
    resolveExplorerRankHint,
    resolveExplorerRankProgress,
} from "@/constants/explorer-rank";
import {
    ME_IDENTITY_COPY,
    MeIdentityView,
    avatarGlyph,
    presentMeIdentity,
    resolveAuthenticatedDisplayName,
    retryMeIdentity,
    shouldLoadMeStats,
} from "@/pages/me/me-identity";
import type { MeIdentityPresentation } from "@/pages/me/me-identity";
import { getUserStats } from "@/services/user-service";
import { useUserStore } from "@/stores/user-store";
import type { UserCollectionStats } from "@/types/user";
import { toUserMessage } from "@/utils/business-error";
import { listInstances } from "@/services/collection-service";
import type { InstanceCard } from "@/types/views";
import { openCapture, openInstanceDetail, openLogin, openSettings, switchToCollection, switchToRank } from "@/utils/navigation";

useMainTabPage(MainTab.Me);

const { authStatus, bootstrapped, profile } = useAuthState();
const retrying = ref(false);
const retryMessage = ref("");
const latest = ref<InstanceCard>();
const stats = ref<UserCollectionStats | null>(null);
const { isLoading, isError, errorMessage, prepareLoad, isCurrentLoad, setSuccess, setError } = usePageState();

const presentation = computed((): MeIdentityPresentation =>
    presentMeIdentity({
        authStatus: authStatus.value,
        bootstrapped: bootstrapped.value,
        retrying: retrying.value,
    }),
);
const isIdentityLoading = computed((): boolean => presentation.value.view === MeIdentityView.Loading);
const isUnavailable = computed((): boolean => presentation.value.showRetry);
const showLogin = computed((): boolean => presentation.value.showLogin);
const showAuthenticated = computed((): boolean => presentation.value.showAuthenticatedName);
const displayName = computed((): string => resolveAuthenticatedDisplayName(profile.value));
const identityName = computed((): string => (showLogin.value ? ME_IDENTITY_COPY.guestTitle : displayName.value));
const speciesCount = computed((): number => stats.value?.discoveredSpeciesCount ?? 0);
const explorerRank = computed((): string => resolveExplorerRank(speciesCount.value));
const rankProgress = computed((): number => resolveExplorerRankProgress(speciesCount.value));
const rankHint = computed((): string => resolveExplorerRankHint(speciesCount.value));
const identityRole = computed((): string => {
    if (showLogin.value) {
        return ME_IDENTITY_COPY.guestHint;
    }
    if (!stats.value) {
        return "";
    }
    return explorerRank.value;
});
const avatarText = computed((): string => avatarGlyph(identityName.value));
const unavailableDetail = computed((): string =>
    retryMessage.value.length > 0 ? retryMessage.value : ME_IDENTITY_COPY.unavailableHint,
);
const isStatsLoading = computed((): boolean => showAuthenticated.value && isLoading.value && stats.value === null);
const showRank = computed((): boolean => showAuthenticated.value && stats.value !== null);
let statsEpoch = 0;

const identityLoadingText = ME_IDENTITY_COPY.loadingText;
const unavailableTitle = ME_IDENTITY_COPY.unavailableTitle;
const retryActionText = ME_IDENTITY_COPY.retryAction;
const loginActionText = ME_IDENTITY_COPY.loginAction;
const statsLoadingText = "整理收藏记录";

onShow((): void => {
    syncStats();
});

watch(authStatus, (): void => {
    syncStats();
});

function syncStats(): void {
    statsEpoch += 1;
    if (!shouldLoadMeStats(authStatus.value)) {
        latest.value = undefined;
        stats.value = null;
        return;
    }
    void loadStats(statsEpoch);
}

async function loadStats(epoch: number = statsEpoch): Promise<void> {
    const ticket = prepareLoad();
    try {
        const [nextStats, recent] = await Promise.all([getUserStats(), listInstances({ pageSize: 1 })]);
        if (!isCurrentLoad(ticket) || epoch !== statsEpoch || !shouldLoadMeStats(authStatus.value)) {
            return;
        }
        latest.value = recent.items[0];
        stats.value = nextStats;
        setSuccess(ticket);
    } catch (error) {
        if (epoch !== statsEpoch || !shouldLoadMeStats(authStatus.value)) {
            return;
        }
        setError(toUserMessage(error, "收藏统计加载失败"), ticket);
    }
}

function handleLogin(): void {
    openLogin();
}

async function handleRetry(): Promise<void> {
    await retryMeIdentity({
        isRetrying: (): boolean => retrying.value,
        setRetrying: (value: boolean): void => {
            retrying.value = value;
        },
        setMessage: (value: string): void => {
            retryMessage.value = value;
        },
        bootstrap: (): Promise<void> => useUserStore().bootstrap(),
    });
}
</script>

<template>
    <view class="page">
        <view class="content">
            <LoadingState v-if="isIdentityLoading" :text="identityLoadingText" />

            <view v-else-if="isUnavailable" class="explorer">
                <text class="explorer-ribbon">探索者档案 · FIELD EXPLORER</text>
                <view class="identity">
                    <view class="avatar-wrap">
                        <view class="avatar">?</view>
                    </view>
                    <view class="who">
                        <text class="hello">{{ unavailableTitle }}</text>
                        <text class="role">{{ unavailableDetail }}</text>
                    </view>
                </view>
                <view class="login-row" @tap="handleRetry">
                    <text>{{ retryActionText }}</text>
                    <text class="arrow">›</text>
                </view>
            </view>

            <view v-else class="explorer">
                <text class="explorer-ribbon">探索者档案 · FIELD EXPLORER</text>
                <view class="identity">
                    <view class="avatar-wrap">
                        <view class="avatar">{{ avatarText }}</view>
                    </view>
                    <view class="who">
                        <text class="hello">{{ identityName }}</text>
                        <text v-if="identityRole" class="role">{{ identityRole }}</text>
                        <template v-if="showRank">
                            <view class="rank-track">
                                <view class="rank-progress" :style="{ width: `${rankProgress}%` }" />
                            </view>
                            <text class="rank-hint">{{ rankHint }}</text>
                        </template>
                    </view>
                </view>
                <view v-if="showLogin" class="login-row" @tap="handleLogin">
                    <text>{{ loginActionText }}</text>
                    <text class="arrow">›</text>
                </view>
                <view v-if="showAuthenticated && stats" class="meters">
                    <view class="meter fv-stack-metric">
                        <text class="fv-stack-metric__value">{{ stats.discoveredSpeciesCount }}</text>
                        <text class="fv-stack-metric__label">物种</text>
                    </view>
                    <view class="meter-line" />
                    <view class="meter fv-stack-metric">
                        <text class="fv-stack-metric__value">{{ stats.instanceCount }}</text>
                        <text class="fv-stack-metric__label">个体</text>
                    </view>
                    <view class="meter-line" />
                    <view class="meter fv-stack-metric">
                        <text class="fv-stack-metric__value">{{ stats.totalCombatPower }}</text>
                        <text class="fv-stack-metric__label">战力</text>
                    </view>
                </view>
            </view>

            <LoadingState v-if="isStatsLoading" :text="statsLoadingText" />
            <ErrorState v-else-if="showAuthenticated && isError" :message="errorMessage" @action="syncStats" />
            <template v-else-if="showAuthenticated && stats">
                <text class="section">◆　探索手札</text>
                <view v-if="latest" class="journal" @tap="openInstanceDetail(latest.instanceId)">
                    <image class="photo" :src="latest.coverImageUrl" mode="aspectFill" />
                    <view class="who">
                        <text class="small">最近收录 · {{ latest.capturedAt.slice(0, 10) }}</text>
                        <text class="entry">{{ latest.nickname || latest.chineseName }}</text>
                    </view>
                    <text class="arrow">›</text>
                </view>
                <view v-else class="journal" @tap="openCapture">
                    <image class="photo" src="/static/leaf-compound.svg" mode="aspectFit" />
                    <view class="who">
                        <text class="entry">写下第一篇记录</text>
                        <text class="small">拍一株植物，给它取个名字</text>
                    </view>
                    <text class="arrow">›</text>
                </view>
                <view class="cell" @tap="switchToCollection"><text>我的植物图鉴</text><text class="arrow">›</text></view>
                <view class="cell" @tap="switchToRank"><text>好友排行</text><text class="arrow">›</text></view>
            </template>
            <view v-if="!isIdentityLoading" class="cell" @tap="openSettings">
                <text>设置与隐私</text>
                <text class="arrow">›</text>
            </view>
        </view>

        <!-- #ifdef H5 -->
        <AppTabBar />
        <!-- #endif -->
    </view>
</template>

<style lang="scss" scoped>
.page {
    min-height: 100vh;
    padding: 28rpx 32rpx calc(220rpx + env(safe-area-inset-bottom));
    background-color: #0f1914;
    background-image: radial-gradient(rgba(212, 163, 89, 0.05) 1px, transparent 0);
    background-size: 24rpx 24rpx;
}

.content {
    display: flex;
    flex-direction: column;
}

.explorer {
    position: relative;
    display: flex;
    flex-direction: column;
    gap: 24rpx;
    padding: 60rpx 30rpx 32rpx;
    overflow: hidden;
    background:
        radial-gradient(circle at 8% 65%, rgba(212, 163, 89, 0.18), transparent 30%),
        linear-gradient(115deg, #1d3428, #102219 72%);
    border: 2rpx solid rgba(212, 163, 89, 0.42);
    border-radius: 8rpx 28rpx 8rpx 20rpx;
    box-shadow:
        0 10rpx 24rpx rgba(0, 0, 0, 0.4),
        inset 0 1rpx 0 rgba(255, 255, 255, 0.08);
}

.explorer::after {
    content: "";
    position: absolute;
    right: -42rpx;
    bottom: -76rpx;
    width: 210rpx;
    height: 210rpx;
    border: 1rpx dashed rgba(212, 163, 89, 0.16);
    border-radius: 48%;
    transform: rotate(18deg);
}

.explorer-ribbon {
    position: absolute;
    top: 20rpx;
    left: 30rpx;
    color: rgba(212, 163, 89, 0.72);
    font-size: 20rpx;
    letter-spacing: 4rpx;
}

.identity {
    display: flex;
    align-items: center;
    min-width: 0;
}

.login-row {
    position: relative;
    z-index: 1;
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-top: 8rpx;
    padding: 20rpx 4rpx 2rpx;
    color: #f4efe2;
    font-size: 28rpx;
    border-top: 1rpx solid rgba(212, 163, 89, 0.22);
}

.avatar {
    width: 108rpx;
    height: 108rpx;
    border-radius: 50%;
    background: radial-gradient(circle at 30% 30%, #f4efe6, #d4a359);
    color: #2b2823;
    border: 3rpx solid #d4a359;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 36rpx;
    font-weight: 800;
    box-shadow: 0 0 0 7rpx #14231a, 0 0 0 9rpx #a1874f, 0 6rpx 16rpx #08110c;
}

.avatar-wrap {
    position: relative;
    width: 120rpx;
    margin-right: 20rpx;
    flex-shrink: 0;
}

 .who {
    min-width: 0;
    flex: 1;
}

.hello {
    display: block;
    font-size: 34rpx;
    font-weight: 700;
    color: #ece9df;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.role {
    display: block;
    margin-top: 4rpx;
    color: #a4c8af;
    font-size: 26rpx;
}

.rank-track {
    width: 86%;
    height: 7rpx;
    margin-top: 9rpx;
    overflow: hidden;
    border-radius: 8rpx;
    background: rgba(4, 13, 9, 0.72);
    border: 1rpx solid rgba(212, 163, 89, 0.22);
}

.rank-progress {
    height: 100%;
    border-radius: inherit;
    background: linear-gradient(90deg, #80602c, #e0b75d);
    box-shadow: 0 0 9rpx rgba(224, 183, 93, 0.4);
}

.rank-hint {
    display: block;
    margin-top: 5rpx;
    color: #b0c4af;
    font-size: 24rpx;
}

.meters {
    position: relative;
    z-index: 1;
    display: flex;
    align-items: center;
    justify-content: space-around;
    padding-top: 24rpx;
    border-top: 1px solid #80663566;
}

.meter {
    min-width: 72rpx;
}

.meter-line {
    width: 1rpx;
    height: 40rpx;
    background: rgba(212, 163, 89, 0.28);
}

 .cell {
    margin-top: 24rpx;
    background: rgba(14, 34, 26, 0.94);
    border: 1rpx solid rgba(232, 197, 106, 0.25);
    border-radius: 16rpx;
    padding: 32rpx;
    display: flex;
    justify-content: space-between;
    font-size: 28rpx;
    color: #f4efe2;
}

.arrow {
    color: #e8c56a;
}
.meter .fv-stack-metric__label { font-size: 24rpx; height: 32rpx; line-height: 32rpx; }
.section { margin: 38rpx 0 18rpx; color: #e5c589; font-size: 30rpx; letter-spacing: 3rpx; }
.journal {
    display: flex; align-items: center; gap: 26rpx; padding: 24rpx;
    border: 1px solid #8b7445; border-radius: 18rpx 6rpx;
    background: linear-gradient(105deg,#2a3525,#112019);
    box-shadow: inset 0 0 0 6rpx #142219, inset 0 0 0 7rpx #77623d;
}
.photo { width: 114rpx; height: 128rpx; border: 7rpx solid #e4d4ae; background: #e4d4ae; transform: rotate(-3deg); box-shadow: 0 4rpx 10rpx #07100b; }
.entry { display: block; color: #f3e7c9; font-size: 32rpx; line-height: 1.6; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.small { display: block; color: #b3c6af; font-size: 24rpx; }
</style>
