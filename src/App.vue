<template>
  <div class="app-container">
    <!-- 電競背景特效 -->
    <div class="bg-grid"></div>
    <div class="bg-radial"></div>

    <!-- 🔔 全域前景推播通知浮條 (P6) -->
    <transition name="toast-slide">
      <div 
        v-if="globalToastMsg" 
        class="global-push-toast glass-card"
        @click="handleGlobalToastClick"
        title="點擊前往查看"
      >
        <span class="toast-icon">⚔️</span>
        <span class="toast-content">{{ globalToastMsg }}</span>
        <button class="toast-close" @click.stop="globalToastMsg = ''">✕</button>
      </div>
    </transition>

    <!-- 子頁面通用導覽 Header (首頁不顯示) -->
    <header v-if="route.path !== '/'" class="sub-header">
      <div class="header-content">
        <router-link to="/" class="logo-link">
          <img src="/favicon.png" alt="Ran2 Logo" class="header-logo" />
          <span class="header-title neon-text-snipper">亂2萬事通</span>
        </router-link>
        <nav class="nav-links">
          <router-link to="/parties" class="nav-btn" active-class="active-warrior">練功團</router-link>
          <router-link to="/function1" class="nav-btn" active-class="active-qigong">構思中</router-link>
          <router-link to="/wiki" class="nav-btn" active-class="active-box">小小百科</router-link>
          <router-link to="/tasks" class="nav-btn" active-class="active-snipper">任務指南</router-link>
          <router-link to="/simulator" class="nav-btn" active-class="active-defender">配點模擬</router-link>
        </nav>
        <div class="header-auth">
          <button @click="openNoticeList('公告消息')" class="btn-contact btn-notice" title="布告欄" style="margin-right: 8px;">📢 布告欄</button>
          <button @click="openContactModal" class="btn-contact" title="聯絡我們">📞 聯絡我們</button>
          <span v-if="isLoggedIn" class="user-info">
            <span class="user-name">[{{ currentUser.server }}][{{ currentUser.school }}][{{ currentUser.dept }}]{{ currentUser.charId }}</span>
            <button @click="handleHeaderLogout" class="btn-logout" title="登出">登出</button>
          </span>
          <span v-else class="visitor-info">
            <span class="visitor-text">訪客模式</span>
            <router-link to="/" class="btn-login-link">去登入</router-link>
          </span>
        </div>
      </div>
    </header>

    <!-- 頁面切換 -->
    <main class="main-content" :class="{ 'is-home': route.path === '/', 'is-tasks': route.path.startsWith('/tasks'), 'is-simulator': route.path.startsWith('/simulator') }">
      <router-view />
    </main>

    <!-- 頁面跳轉遮罩 -->
    <transition name="mask">
      <div v-if="isTransitioning" class="page-transition-mask"></div>
    </transition>

    <!-- 全局 Footer，特別在手機版上優化 -->
    <footer class="app-footer">
      <p style="margin-bottom: 8px;">© 2026 亂2萬事通 - Design By 幻海奇緣</p>
      <p style="margin-bottom: 8px; font-size: 0.82rem; color: var(--text-muted);">
        <span class="analytics-icon" @click="handleAnalyticsIconClick" style="cursor: pointer; user-select: none;" title="總瀏覽人次">📊</span> 總瀏覽人次：{{ totalVisits !== null ? totalVisits + ' 次' : '載入中...' }}
      </p>
      <div class="disclaimer-text" style="font-size: 0.78rem; line-height: 1.6; opacity: 0.75; max-width: 800px; margin: 0 auto; padding-top: 6px; border-top: 1px dashed rgba(255,255,255,0.05);">
        <p>本站為玩家獨立架設之非營利遊戲資訊站。</p>
        <p>本站所刊登、引用之遊戲內所有圖像、文字數據、商標及相關資產，其版權均歸《依斯楚互動娛樂股份有限公司》及《亂2 Online》官方所有。</p>
        <p>本站與官方無任何關聯，若有任何侵權疑慮，請透過上方的"聯絡我們"功能聯絡我方，我們將立即配合處理。</p>
      </div>
    </footer>

    <!-- 📞 聯絡我們 Modal -->
    <div class="modal-overlay" v-if="showContactModal" @click="showContactModal = false" style="z-index: 9999;">
      <div class="modal-content glass-card" @click.stop style="width: 550px; max-width: 95%;">
        <button class="modal-close-btn" @click="showContactModal = false">✕</button>
        <h3 class="modal-title neon-text-contact" style="margin-bottom: 20px; text-align: center; font-weight: 800; font-size: 1.4rem;">📞 聯絡我們</h3>
        
        <!-- Tab 切換 -->
        <div class="tab-header" style="display: flex; gap: 10px; margin-bottom: 20px; border-bottom: 1px solid rgba(255,255,255,0.08); padding-bottom: 10px;">
          <button 
            class="tab-btn" 
            :class="{ 'active-tab': activeContactTab === 'discord' }" 
            @click="activeContactTab = 'discord'"
          >
            💬 Discord 聯絡
          </button>
          <button 
            class="tab-btn" 
            :class="{ 'active-tab': activeContactTab === 'email' }" 
            @click="activeContactTab = 'email'"
          >
            ✉️ 電子郵件
          </button>
        </div>

        <div class="modal-body">
          <!-- Discord Tab -->
          <div v-if="activeContactTab === 'discord'">
            <div class="input-group">
              <label class="input-label">聯絡標題</label>
              <input 
                type="text" 
                class="modal-text-input" 
                v-model="contactTitle"
                required
              />
            </div>

            <div class="input-group">
              <label class="input-label">提供者 / 聯絡方式 (自由填寫)</label>
              <input 
                type="text" 
                class="modal-text-input" 
                v-model="contactProvider"
              />
            </div>

            <div class="input-group">
              <label class="input-label">聯絡內容</label>
              <textarea 
                v-model="contactContent" 
                class="modal-text-input" 
                rows="5" 
                required
              ></textarea>
            </div>

            <div style="display: flex; justify-content: flex-end; gap: 12px; border-top: 1px solid rgba(255,255,255,0.05); padding-top: 15px;">
              <button class="modal-btn cancel" @click="showContactModal = false">取消</button>
              <button class="modal-btn confirm" @click="handleSendContact" :disabled="isSendingContact">確認送出</button>
            </div>
          </div>

          <!-- Email Tab -->
          <div v-if="activeContactTab === 'email'" style="text-align: center; padding: 20px 0 10px 0;">
            <p style="font-size: 1.05rem; margin-bottom: 15px; color: #fff;">您可以寄信至我們的電子郵件信箱：</p>
            <div style="display: inline-flex; align-items: center; gap: 10px; background: rgba(255,255,255,0.03); border: 1px solid rgba(255,255,255,0.08); padding: 12px 20px; border-radius: 8px; margin-bottom: 20px;">
              <span style="font-size: 1.1rem; font-weight: 700; color: #00e5ff; letter-spacing: 0.5px;">some91347@gmail.com</span>
              <button class="copy-email-btn" @click="handleCopyEmail" style="background: rgba(255,255,255,0.05); border: 1px solid rgba(255,255,255,0.1); color: #fff; padding: 4px 10px; border-radius: 4px; font-size: 0.8rem; cursor: pointer; transition: all 0.2s;">
                {{ hasCopied ? '✓ 已複製' : '📋 複製' }}
              </button>
            </div>
            <p style="font-size: 0.85rem; color: var(--text-muted);">歡迎來信提供建議，我們會儘快抽空回信，謝謝！</p>
            
            <div style="display: flex; justify-content: flex-end; margin-top: 30px; border-top: 1px solid rgba(255,255,255,0.05); padding-top: 15px;">
              <button class="modal-btn cancel" @click="showContactModal = false">關閉</button>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- 📢 公告系統 Modals -->
    <NoticeListModal />
    <NoticeDetailModal />
    <TopNoticePopupModal />

    <!-- 🔓/🔒 維護狀態解鎖與登出對話框 -->
    <div class="modal-overlay" v-if="showMaintenanceBypassModal" @click="showMaintenanceBypassModal = false" style="z-index: 10000;">
      <div class="modal-content glass-card" @click.stop style="width: 420px; max-width: 90%;">
        <button class="modal-close-btn" @click="showMaintenanceBypassModal = false">✕</button>
        <h3 class="modal-title neon-text-snipper" style="margin-bottom: 15px; text-align: center; font-weight: 800; font-size: 1.3rem;">
          {{ isBypassed ? '🔒 維護解鎖狀態管理' : '🔓 維護解鎖驗證' }}
        </h3>
        
        <!-- 已觸發解鎖模式：提供登出（恢復維護攔截）選項 -->
        <div v-if="isBypassed" class="modal-body" style="padding-top: 10px;">
          <p style="font-size: 0.95rem; color: #00ffcc; margin-bottom: 10px; text-align: center; font-weight: 700;">
            ✅ 目前已處於「管理員解鎖模式」
          </p>
          <p style="font-size: 0.88rem; color: rgba(255,255,255,0.8); margin-bottom: 20px; text-align: center; line-height: 1.6;">
            您目前已略過全站維護攔截。若要測試或恢復一般玩家的維護攔截狀態，請點擊下方按鈕登出解鎖模式：
          </p>

          <div style="display: flex; justify-content: flex-end; gap: 12px; border-top: 1px solid rgba(255,255,255,0.05); padding-top: 15px;">
            <button class="modal-btn cancel" @click="showMaintenanceBypassModal = false">保持解鎖</button>
            <button class="modal-btn confirm" @click="handleLogoutBypass" style="background: linear-gradient(135deg, #ff3366, #ff0055);">登出解鎖模式</button>
          </div>
        </div>

        <!-- 尚未觸發解鎖模式：提供密碼登入（強制解除維護）選項 -->
        <div v-else class="modal-body" style="padding-top: 10px;">
          <p style="font-size: 0.9rem; color: rgba(255,255,255,0.8); margin-bottom: 15px; text-align: center;">
            請輸入管理員金鑰密碼以登入解鎖模式（強制解除維護攔截）：
          </p>

          <div class="input-group" style="margin-bottom: 15px;">
            <input 
              type="password" 
              class="modal-text-input" 
              v-model="bypassPasswordInput"
              placeholder="請輸入密碼..."
              @keyup.enter="handleVerifyBypassPassword"
              style="text-align: center; letter-spacing: 2px; font-size: 1.1rem;"
            />
          </div>

          <p v-if="bypassErrorMessage" style="color: #ff3366; font-size: 0.85rem; text-align: center; margin-bottom: 15px;">
            ⚠️ {{ bypassErrorMessage }}
          </p>

          <div style="display: flex; justify-content: flex-end; gap: 12px; border-top: 1px solid rgba(255,255,255,0.05); padding-top: 15px;">
            <button class="modal-btn cancel" @click="showMaintenanceBypassModal = false">取消</button>
            <button class="modal-btn confirm" @click="handleVerifyBypassPassword">驗證登入</button>
          </div>
        </div>
      </div>
    </div>
    <!-- 💡 新手功能畫面導引 -->
    <TourGuide />
  </div>
</template>

<script setup>
import { ref, provide, onMounted, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { messaging } from '@/firebase.js'
import { onMessage } from 'firebase/messaging'
import { useAuth } from '@/composables/useAuth.js'
import { useNotice } from '@/composables/useNotice.js'
import { useMaintenance } from '@/composables/useMaintenance.js'
import NoticeListModal from '@/components/NoticeListModal.vue'
import NoticeDetailModal from '@/components/NoticeDetailModal.vue'
import TopNoticePopupModal from '@/components/TopNoticePopupModal.vue'
import TourGuide from '@/components/TourGuide.vue'

const { openNoticeList, checkAndShowTopNotices } = useNotice()
const {
  maintenanceState,
  isBypassed,
  verifyPassword,
  unlockMaintenance,
  lockMaintenance,
  initMaintenance,
  getBlockingFeature
} = useMaintenance()

const route = useRoute()
const router = useRouter()
const isTransitioning = ref(false)

// --- 🔔 全域前景推播浮條狀態與邏輯 (P6) ---
const globalToastMsg = ref('')
const globalToastPartyId = ref(null)
let globalToastTimer = null

const showGlobalPushToast = (title, body, partyId) => {
  globalToastMsg.value = `${title}：${body}`
  globalToastPartyId.value = partyId || null
  if (globalToastTimer) clearTimeout(globalToastTimer)
  globalToastTimer = setTimeout(() => {
    globalToastMsg.value = ''
    globalToastPartyId.value = null
  }, 6000)

  // 嘗試觸發桌面原生彈窗
  if ('Notification' in window && Notification.permission === 'granted') {
    try {
      const n = new Notification(title, {
        body: body,
        icon: '/favicon.png'
      })
      n.onclick = () => {
        window.focus()
        if (partyId) {
          router.push(`/parties/${partyId}`)
        } else {
          router.push('/parties')
        }
      }
    } catch (e) {
      console.warn('建立原生通知失敗:', e)
    }
  }
}

const handleGlobalToastClick = () => {
  if (globalToastPartyId.value) {
    router.push(`/parties/${globalToastPartyId.value}`)
  } else {
    router.push('/parties')
  }
  globalToastMsg.value = ''
}

// --- 📊 強行進入維護解鎖 / 登出機制與即時路由同步 ---
const secretClickCount = ref(0)
let secretClickTimer = null
const showMaintenanceBypassModal = ref(false)
const bypassPasswordInput = ref('')
const bypassErrorMessage = ref('')

// 當 Firestore 維護設定變更或解鎖狀態切換時，即時對當前頁面執行攔截或放行
const syncRouteWithMaintenance = () => {
  const config = maintenanceState.value || {}
  if (route.name === 'Maintenance') {
    const feature = route.query.feature
    if (feature) {
      const isStillBlocked = !isBypassed.value && (
        (config.home && config.home.enabled) ||
        (config[feature] && config[feature].enabled)
      )
      if (!isStillBlocked) {
        router.push(feature !== 'home' ? `/${feature}` : '/')
      }
    }
  } else {
    const targetFeature = getBlockingFeature(route.path, config, isBypassed.value)
    if (targetFeature) {
      router.push({ name: 'Maintenance', query: { feature: targetFeature } })
    }
  }
}

watch([maintenanceState, isBypassed], () => {
  syncRouteWithMaintenance()
}, { deep: true })

const handleAnalyticsIconClick = () => {
  secretClickCount.value++
  if (secretClickTimer) clearTimeout(secretClickTimer)
  
  secretClickTimer = setTimeout(() => {
    secretClickCount.value = 0
  }, 5000)

  if (secretClickCount.value >= 12) {
    secretClickCount.value = 0
    bypassPasswordInput.value = ''
    bypassErrorMessage.value = ''
    showMaintenanceBypassModal.value = true
  }
}

const handleVerifyBypassPassword = async () => {
  bypassErrorMessage.value = ''
  if (!bypassPasswordInput.value.trim()) {
    bypassErrorMessage.value = '請輸入密碼！'
    return
  }

  const isValid = await verifyPassword(bypassPasswordInput.value)
  if (isValid) {
    unlockMaintenance()
    showMaintenanceBypassModal.value = false
    alert('已成功登入解鎖模式！強行進入已開啟，所有維護中頁面皆可正常存取。')
    syncRouteWithMaintenance()
  } else {
    bypassErrorMessage.value = '密碼錯誤，驗證失敗！'
  }
}

const handleLogoutBypass = () => {
  lockMaintenance()
  showMaintenanceBypassModal.value = false
  alert('已登出解鎖模式！系統已恢復正常維護攔截狀態。')
  syncRouteWithMaintenance()
}

const { currentUser, isLoggedIn, logout } = useAuth()

const handleHeaderLogout = () => {
  logout()
  router.push('/')
}

// --- 📞 聯絡我們功能相關變數與邏輯 ---
const showContactModal = ref(false)
const activeContactTab = ref('discord')
const contactTitle = ref('')
const contactProvider = ref('')
const contactContent = ref('')
const isSendingContact = ref(false)
const hasCopied = ref(false)

const openContactModal = () => {
  contactTitle.value = ''
  contactProvider.value = ''
  contactContent.value = ''
  hasCopied.value = false
  activeContactTab.value = 'discord'
  showContactModal.value = true
}

provide('openContactModal', openContactModal)

const handleCopyEmail = () => {
  navigator.clipboard.writeText('some91347@gmail.com')
  hasCopied.value = true
  setTimeout(() => {
    hasCopied.value = false
  }, 2000)
}

const handleSendContact = async () => {
  if (!contactTitle.value.trim()) {
    alert('請輸入聯絡標題！')
    return
  }
  if (!contactContent.value.trim()) {
    alert('請輸入聯絡內容！')
    return
  }

  isSendingContact.value = true
  try {
    const webhookUrl = import.meta.env.VITE_DISCORD_CONTACT_WEBHOOK_URL || ''
    if (!webhookUrl) {
      console.warn('未設定 Discord 聯絡 Webhook 網址，跳過發送並模擬成功')
    } else {
      const provider = contactProvider.value.trim() || '未填寫'
      const payload = {
        username: "RAN2 聯絡我們小助手",
        avatar_url: "https://ran2-toolkit.com/assets/logo.webp",
        embeds: [{
          title: `📞 收到聯絡信件：${contactTitle.value}`,
          color: 589823, // 藍色/青色 (#09ffff)
          fields: [
            { name: "👤 提供者 / 聯絡方式", value: provider, inline: false },
            { name: "📝 聯絡內容", value: contactContent.value }
          ],
          timestamp: new Date().toISOString()
        }]
      }

      const res = await fetch(webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      })

      if (!res.ok) {
        throw new Error(`Discord Webhook 回傳錯誤: ${res.statusText}`)
      }
    }

    showContactModal.value = false
    alert('您的聯絡訊息已送出，感謝您的回饋！')
  } catch (err) {
    console.error('發送聯絡訊息失敗:', err)
    alert('發送失敗：' + err.message)
  }
  isSendingContact.value = false
}

// 路由跳轉前顯示遮罩，並等待遮罩蓋上後再跳轉
router.beforeEach(async (to, from, next) => {
  // 同一個頁面內只改變網址（例如小小百科開關內文視窗 /wiki ↔ /wiki/W0001）不顯示換頁遮罩
  const isSamePage = to.name && to.name === from.name && to.meta?.preserveScroll
  if (to.path !== from.path && !isSamePage) {
    isTransitioning.value = true
    // 等待遮罩淡入動畫完成 (0.35s)
    await new Promise(resolve => setTimeout(resolve, 350))
  }
  next()
})

// 路由跳轉後隱藏遮罩
router.afterEach(() => {
  // 稍微延遲一下確保畫面已渲染完成
  setTimeout(() => {
    isTransitioning.value = false
  }, 50)
})

// --- 網站拜訪統計次數 (GAS + Google Sheet 策略 A + 本地快取秒開) ---
const TOTAL_VISITS_CACHE_KEY = 'ran2_total_visits_cache'
const cachedTotalVisits = localStorage.getItem(TOTAL_VISITS_CACHE_KEY)
const totalVisits = ref(cachedTotalVisits !== null && !isNaN(Number(cachedTotalVisits)) ? Number(cachedTotalVisits) : null)

const updateTotalVisits = (val) => {
  if (typeof val === 'number' && !isNaN(val)) {
    totalVisits.value = val
    localStorage.setItem(TOTAL_VISITS_CACHE_KEY, String(val))
  }
}

const fetchTotalVisits = async () => {
  try {
    const gasUrl = import.meta.env.VITE_GAS_ANALYTICS_URL || ''
    if (!gasUrl) return
    
    const res = await fetch(gasUrl, { method: 'GET', mode: 'cors' })
    const data = await res.json()
    if (data.success && typeof data.total === 'number') {
      updateTotalVisits(data.total)
    }
  } catch (err) {
    console.error('取得總瀏覽次數失敗:', err)
  }
}

const trackVisit = async () => {
  try {
    const gasUrl = import.meta.env.VITE_GAS_ANALYTICS_URL || ''
    if (!gasUrl) {
      console.warn('未設定網站拜訪統計之 GAS 網址 (VITE_GAS_ANALYTICS_URL)，跳過統計。')
      return
    }

    const LAST_VISIT_KEY = 'ran2_last_visit_time'
    const VISIT_INTERVAL = 3 * 60 * 60 * 1000 // 3 小時 (毫秒)
    const now = Date.now()
    const lastVisit = localStorage.getItem(LAST_VISIT_KEY)

    // 判斷是否大於 3 小時或首次拜訪
    if (!lastVisit || (now - parseInt(lastVisit, 10)) > VISIT_INTERVAL) {
      // 將當前時間暫存至 LocalStorage 以免重複觸發
      localStorage.setItem(LAST_VISIT_KEY, now.toString())

      // 發送 POST 請求至 GAS 寫入當日日期與累進加總，並直接接收最新 total
      fetch(gasUrl, {
        method: 'POST',
        mode: 'cors',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action: 'trackVisit' })
      }).then(res => res.json())
        .then(data => {
          if (data.success) {
            if (typeof data.total === 'number') {
              updateTotalVisits(data.total)
            } else {
              // 向下相容尚未更新的舊版 GAS
              fetchTotalVisits()
            }
          }
        })
        .catch(err => {
          console.error('網站拜訪統計發送失敗:', err)
          fetchTotalVisits()
        })
    } else {
      // 3 小時內重訪：不累加次數，僅於背景讀取並更新目前累計總數
      fetchTotalVisits()
    }
  } catch (e) {
    console.error('拜訪統計錯誤:', e)
  }
}

onMounted(() => {
  initMaintenance()
  trackVisit()
  checkAndShowTopNotices()

  // 全域前景 FCM 監聽 (P6：在任何頁面皆能收到推播並以系統通知與浮條呈現)
  if (messaging) {
    try {
      onMessage(messaging, (payload) => {
        console.log('[App.vue] 收到前景推播訊息：', payload)
        const title = payload.notification?.title || payload.data?.title || '⚔️ 練功團消息'
        const body = payload.notification?.body || payload.data?.body || '您的招募團有最新消息！'
        const partyId = payload.data?.partyId || null
        showGlobalPushToast(title, body, partyId)
      })
    } catch (err) {
      console.warn('全域前景 FCM 監聽註冊失敗:', err)
    }
  }
})
</script>

<style scoped>
/* 全域前景推播浮條 (P6) */
.global-push-toast {
  position: fixed;
  top: 75px;
  right: 24px;
  z-index: 10001;
  background: rgba(13, 15, 23, 0.96);
  border: 1px solid #00e5ff;
  box-shadow: 0 4px 25px rgba(0, 229, 255, 0.35);
  color: #fff;
  padding: 12px 18px;
  border-radius: 10px;
  display: flex;
  align-items: center;
  gap: 12px;
  cursor: pointer;
  max-width: 420px;
  font-size: 0.92rem;
  backdrop-filter: blur(12px);
  animation: pulse-glow 2s infinite alternate;
}
.global-push-toast .toast-icon {
  font-size: 1.3rem;
}
.global-push-toast .toast-content {
  flex: 1;
  line-height: 1.4;
  font-weight: 500;
}
.global-push-toast .toast-close {
  background: transparent;
  border: none;
  color: rgba(255, 255, 255, 0.6);
  font-size: 1.1rem;
  cursor: pointer;
  padding: 2px 6px;
}
.global-push-toast .toast-close:hover {
  color: #fff;
}
.toast-slide-enter-active,
.toast-slide-leave-active {
  transition: all 0.35s cubic-bezier(0.16, 1, 0.3, 1);
}
.toast-slide-enter-from,
.toast-slide-leave-to {
  opacity: 0;
  transform: translateY(-20px) scale(0.95);
}

@keyframes pulse-glow {
  0% { box-shadow: 0 4px 20px rgba(0, 229, 255, 0.25); }
  100% { box-shadow: 0 4px 30px rgba(0, 229, 255, 0.55); }
}

.app-container {
  min-height: 100vh;
  display: flex;
  flex-direction: column;
  position: relative;
}

.sub-header {
  background: rgba(8, 9, 13, 0.9);
  border-bottom: 1px solid rgba(255, 255, 255, 0.05);
  backdrop-filter: blur(12px);
  position: sticky;
  top: 0;
  z-index: 100;
  padding: 12px 24px;
  box-shadow: 0 4px 20px rgba(0,0,0,0.5);
}

.header-content {
  max-width: 1200px;
  margin: 0 auto;
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.logo-link {
  display: flex;
  align-items: center;
  gap: 12px;
  text-decoration: none;
}

.header-logo {
  width: 36px;
  height: 36px;
  border-radius: 50%;
  border: 1px solid rgba(255,255,255,0.2);
  object-fit: cover;
}

.header-title {
  font-size: 1.25rem;
  font-weight: 800;
  letter-spacing: 1px;
}

.nav-links {
  display: flex;
  gap: 16px;
}

.nav-btn {
  color: var(--text-muted);
  text-decoration: none;
  font-weight: 600;
  padding: 6px 12px;
  border-radius: 6px;
  border: 1px solid transparent;
  transition: all 0.25s ease;
  font-size: 0.95rem;
}

.nav-btn:hover {
  color: var(--text-main);
  background: rgba(255, 255, 255, 0.05);
}

/* 各個分頁 Active 的霓虹光暈 */
.active-snipper {
  color: var(--color-snipper) !important;
  border-color: var(--color-snipper) !important;
  box-shadow: 0 0 10px rgba(0, 229, 255, 0.2);
  background: rgba(0, 229, 255, 0.05);
}
.active-box {
  color: var(--color-box) !important;
  border-color: var(--color-box) !important;
  box-shadow: 0 0 10px rgba(200, 0, 255, 0.2);
  background: rgba(200, 0, 255, 0.05);
}
.active-warrior {
  color: var(--color-warrior) !important;
  border-color: var(--color-warrior) !important;
  box-shadow: 0 0 10px rgba(255, 0, 85, 0.2);
  background: rgba(255, 0, 85, 0.05);
}
.active-qigong {
  color: var(--color-qigong) !important;
  border-color: var(--color-qigong) !important;
  box-shadow: 0 0 10px rgba(0, 255, 102, 0.2);
  background: rgba(0, 255, 102, 0.05);
}
.active-defender {
  color: var(--color-defender) !important;
  border-color: var(--color-defender) !important;
  box-shadow: 0 0 10px rgba(255, 119, 0, 0.2);
  background: rgba(255, 119, 0, 0.05);
}

.main-content {
  flex: 1;
  display: flex;
  flex-direction: column;
}

.main-content:not(.is-home) {
  max-width: 1200px;
  width: 100%;
  margin: 0 auto;
  padding: 30px 20px;
}

.main-content.is-tasks {
  max-width: 1440px;
}

/* 配點模擬：加寬版面，容納技能列表的操作按鈕 */
.main-content.is-simulator {
  max-width: 1560px;
}

.app-footer {
  text-align: center;
  padding: 20px;
  color: var(--text-muted);
  font-size: 0.85rem;
  border-top: 1px solid rgba(255,255,255,0.02);
}

/* 頁面跳轉遮罩 */
.page-transition-mask {
  position: fixed;
  top: 0;
  left: 0;
  width: 100vw;
  height: 100vh;
  background: #0d0f17; /* 遊戲風格深色底 */
  z-index: 9999;
  pointer-events: none; /* 防止遮罩時阻擋操作，雖然過渡很短 */
}

.mask-enter-active,
.mask-leave-active {
  transition: opacity 0.35s ease;
}

.mask-enter-from,
.mask-leave-to {
  opacity: 0;
}

/* 登入狀態樣式 */
.header-auth {
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 0.85rem;
}

.user-info {
  display: flex;
  align-items: center;
  gap: 8px;
  color: var(--text-main);
  background: rgba(255, 255, 255, 0.05);
  padding: 4px 10px;
  border-radius: 6px;
  border: 1px solid rgba(255, 255, 255, 0.1);
}

.user-name {
  color: #00e5ff;
  font-weight: 600;
  text-shadow: 0 0 5px rgba(0, 229, 255, 0.3);
}

.btn-logout {
  background: rgba(255, 0, 85, 0.1);
  border: 1px solid rgba(255, 0, 85, 0.3);
  color: #ff0055;
  padding: 2px 8px;
  border-radius: 4px;
  cursor: pointer;
  font-size: 0.8rem;
  transition: all 0.2s ease;
}

.btn-logout:hover {
  background: #ff0055;
  color: #fff;
  box-shadow: 0 0 8px rgba(255, 0, 85, 0.5);
}

.visitor-info {
  display: flex;
  align-items: center;
  gap: 8px;
  color: var(--text-muted);
  background: rgba(255, 255, 255, 0.02);
  padding: 4px 10px;
  border-radius: 6px;
  border: 1px solid rgba(255, 255, 255, 0.05);
}

.visitor-text {
  font-weight: 500;
}

.btn-login-link {
  color: #00e5ff;
  text-decoration: none;
  font-weight: 600;
  border-bottom: 1px dashed #00e5ff;
  font-size: 0.8rem;
}

.btn-login-link:hover {
  color: #fff;
  border-color: #fff;
}

/* 響應式：手機版 (以 iPhone 17 (460px 以下) 為主要適配) */
@media (max-width: 768px) {
  .sub-header {
    padding: 10px 16px;
  }
  
  .header-content {
    flex-direction: column;
    gap: 10px;
  }

  .nav-links {
    width: 100%;
    justify-content: space-around;
    gap: 4px;
  }

  .nav-btn {
    padding: 4px 8px;
    font-size: 0.85rem;
  }

  .header-auth {
    width: 100%;
    justify-content: center;
    margin-top: 2px;
  }
}

/* --- 📞 聯絡我們按鈕與 Modal 樣式 --- */
.btn-contact {
  background: rgba(0, 229, 255, 0.05);
  border: 1px solid rgba(0, 229, 255, 0.3);
  color: #fff;
  padding: 6px 14px;
  border-radius: 6px;
  font-weight: 700;
  font-size: 0.85rem;
  cursor: url('/assets/ran2-cursor.cur'), pointer;
  transition: all 0.3s ease;
  margin-right: 12px;
}

.btn-contact:hover {
  background: rgba(0, 229, 255, 0.15);
  border-color: #00e5ff;
  box-shadow: 0 0 12px rgba(0, 229, 255, 0.3);
  transform: translateY(-1px);
}

.btn-notice {
  background: rgba(245, 158, 11, 0.08);
  border: 1px solid rgba(245, 158, 11, 0.4);
  color: #fbbf24;
  padding: 6px 14px;
  border-radius: 6px;
  font-weight: 700;
  font-size: 0.85rem;
  cursor: url('/assets/ran2-cursor.cur'), pointer;
  transition: all 0.3s ease;
  margin-right: 12px;
}

.btn-notice:hover {
  background: rgba(245, 158, 11, 0.2);
  border-color: #f59e0b;
  box-shadow: 0 0 12px rgba(245, 158, 11, 0.4);
  transform: translateY(-1px);
}

.neon-text-contact {
  color: #00e5ff;
  text-shadow: 0 0 10px rgba(0, 229, 255, 0.8), 0 0 20px rgba(0, 229, 255, 0.4);
}

.modal-overlay {
  position: fixed;
  top: 0;
  left: 0;
  width: 100vw;
  height: 100vh;
  background: rgba(0, 0, 0, 0.75);
  backdrop-filter: blur(6px);
  z-index: 9999;
  display: flex;
  justify-content: center;
  align-items: center;
}

.modal-content {
  background: rgba(13, 15, 23, 0.95);
  border: 1px solid rgba(0, 229, 255, 0.25);
  padding: 24px;
  border-radius: 16px;
  position: relative;
  display: flex;
  flex-direction: column;
  box-shadow: 0 10px 40px rgba(0, 0, 0, 0.8), 0 0 30px rgba(0, 229, 255, 0.1);
}

.modal-close-btn {
  position: absolute;
  top: 16px;
  right: 16px;
  background: transparent;
  border: none;
  color: var(--text-muted);
  font-size: 1.5rem;
  cursor: url('/assets/ran2-cursor.cur'), pointer;
  transition: color 0.2s ease;
  z-index: 10;
}

.modal-close-btn:hover {
  color: #fff;
}

.modal-body {
  display: flex;
  flex-direction: column;
  height: 100%;
}

.input-group {
  margin-bottom: 18px;
  text-align: left;
}

.input-label {
  display: block;
  font-size: 0.85rem;
  font-weight: 700;
  color: rgba(255, 255, 255, 0.55);
  margin-bottom: 8px;
  letter-spacing: 0.5px;
}

.modal-text-input {
  width: 100%;
  background: rgba(13, 14, 19, 0.85);
  border: 1px solid rgba(255, 255, 255, 0.16);
  color: #ffffff;
  border-radius: 8px;
  padding: 12px 16px;
  font-size: 0.95rem;
  font-family: inherit;
  line-height: 1.5;
  outline: none;
  transition: all 0.25s cubic-bezier(0.4, 0, 0.2, 1);
  box-sizing: border-box;
  box-shadow: inset 0 2px 4px rgba(0, 0, 0, 0.5);
  backdrop-filter: blur(4px);
  resize: vertical;
}

.modal-text-input:hover {
  border-color: rgba(0, 229, 255, 0.45);
  background: rgba(18, 20, 27, 0.9);
}

.modal-text-input:focus {
  border-color: #00e5ff;
  background: rgba(10, 11, 15, 0.98);
  box-shadow: 0 0 12px rgba(0, 229, 255, 0.35), inset 0 2px 4px rgba(0, 0, 0, 0.6);
}

.modal-btn {
  background: rgba(8, 9, 13, 0.8);
  border: 1px solid rgba(255, 255, 255, 0.1);
  color: #fff;
  padding: 8px 20px;
  border-radius: 6px;
  font-weight: 700;
  cursor: url('/assets/ran2-cursor.cur'), pointer;
  transition: all 0.3s cubic-bezier(0.25, 0.8, 0.25, 1);
}

.modal-btn.confirm {
  border-color: #00e5ff;
  background: rgba(0, 229, 255, 0.08);
  color: #fff;
  text-shadow: 0 0 8px #00e5ff;
  box-shadow: 0 0 10px rgba(0, 229, 255, 0.1);
}

.modal-btn.confirm:hover {
  background: rgba(0, 229, 255, 0.15);
  box-shadow: 0 0 15px rgba(0, 229, 255, 0.3);
  transform: translateY(-2px);
}

.modal-btn.cancel {
  border-color: rgba(255, 255, 255, 0.1);
  color: var(--text-muted);
}

.modal-btn.cancel:hover {
  background: rgba(255, 255, 255, 0.05);
  border-color: rgba(255, 255, 255, 0.3);
  color: #fff;
  transform: translateY(-2px);
}

/* Tab CSS */
.tab-header {
  display: flex;
  gap: 10px;
  margin-bottom: 20px;
  border-bottom: 1px solid rgba(255,255,255,0.08);
  padding-bottom: 10px;
}

.tab-btn {
  background: transparent;
  border: none;
  color: var(--text-muted);
  padding: 8px 16px;
  font-weight: 700;
  cursor: url('/assets/ran2-cursor.cur'), pointer;
  transition: all 0.2s;
  border-radius: 6px;
}

.tab-btn:hover {
  color: #fff;
  background: rgba(255,255,255,0.03);
}

.tab-btn.active-tab {
  color: #00e5ff;
  background: rgba(0, 229, 255, 0.08);
  text-shadow: 0 0 8px rgba(0, 229, 255, 0.3);
}

.copy-email-btn:hover {
  background: rgba(0, 229, 255, 0.1) !important;
  border-color: #00e5ff !important;
  box-shadow: 0 0 8px rgba(0, 229, 255, 0.2);
}
</style>

