<script setup lang="ts">
import { computed, ref } from 'vue'
import { useAuthState } from '@/composables/useAuthState'
import {
    LOGOUT_COPY,
    canShowLogout,
    confirmLogout,
    requestLogout
} from '@/pages/me/settings-logout'
import type { LogoutRequestOptions } from '@/pages/me/settings-logout'
import { useUserStore } from '@/stores/user-store'
import { returnToMe } from '@/utils/navigation'

const { authStatus } = useAuthState()
const loggingOut = ref(false)
const logoutMessage = ref('')
const showLogout = computed((): boolean => canShowLogout(authStatus.value))
const logoutAction = LOGOUT_COPY.action

function handleLogout(): void {
    if (loggingOut.value) {
        return
    }
    logoutMessage.value = ''
    const options: LogoutRequestOptions = {
        confirm: confirmLogout,
        logout: (): Promise<void> => useUserStore().logout(),
        returnToMe,
        isLoggingOut: (): boolean => loggingOut.value,
        setLoggingOut: (value: boolean): void => {
            loggingOut.value = value
        },
        onError: (message: string): void => {
            logoutMessage.value = message
        }
    }
    void requestLogout(options)
}
</script>

<template>
    <view class="page">
        <text class="kicker">PRIVACY</text>
        <text class="title">设置与隐私</text>
        <text class="body">确认收录或暂存草稿会将原照上传到服务器。好友无法查看原照，只能看到你选择展示或用于合作、切磋的伙伴物种和形态。撤销展示不会清除已有的合作记录和战报。</text>
        <text class="body">登录同一账号可同步手札、伙伴和原照。旧版模拟档案与本机试玩手札独立保存，不会自动迁移。</text>
        <text class="body">当前按特征手选物种，不请求定位。原图可能含有拍摄地点等元数据。</text>
        <text class="body">日光采集照只在本机判断亮度，入包时提交亮度值。营地天气为场景模拟。</text>
        <view v-if="showLogout" class="logout" :class="{ 'logout--busy': loggingOut }" @tap="handleLogout">
            <text>{{ logoutAction }}</text>
            <text class="arrow">›</text>
        </view>
        <text v-if="logoutMessage" class="error">{{ logoutMessage }}</text>
    </view>
</template>

<style lang="scss" scoped>
.page {
    min-height: 100vh;
    padding: 40rpx 32rpx;
    background: #07140f;
}

.kicker {
    font-size: 20rpx;
    letter-spacing: 8rpx;
    color: #e8c56a;
}

.title {
    display: block;
    font-size: 40rpx;
    font-weight: 800;
    margin: 12rpx 0 24rpx;
}

.body {
    display: block;
    margin-bottom: 16rpx;
    color: #8ea394;
    font-size: 26rpx;
    line-height: 1.7;
}

.logout {
    margin-top: 48rpx;
    padding: 32rpx;
    display: flex;
    align-items: center;
    justify-content: space-between;
    border-radius: 16rpx;
    border: 1rpx solid rgba(232, 197, 106, 0.25);
    background: rgba(14, 34, 26, 0.94);
    color: #f4efe2;
    font-size: 28rpx;
}

.logout--busy {
    opacity: 0.6;
}

.arrow {
    color: #e8c56a;
}

.error {
    display: block;
    margin-top: 16rpx;
    color: #e7b3a2;
    font-size: 24rpx;
    line-height: 1.6;
}
</style>
