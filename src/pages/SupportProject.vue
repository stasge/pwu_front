<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useToast } from 'vue-toastification';
import Header from '@/components/Header.vue';
import Footer from '@/components/Footer.vue';
import DonateHistory from '@/components/donate/DonateHistory.vue';
import { useUserStore } from '@/stores/userStore';
import { fetchPost } from '@/utils/fetchApi';
import { DONATE_PURPOSE_PREFIX, type DonateInfo } from '@/models/donate';

const toast = useToast()
const userStore = useUserStore()

const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text).then(() => {
        toast.success('Cкопійовано в буфер обміну!');
    }).catch(err => {
        console.error('Помилка при копіюванні тексту:', err);
    });
};

// Персональний код для автоматичного зарахування: свій для кожного ігрового акаунта
const donate = ref<DonateInfo | null>(null)
const donateError = ref(false)
const selectedGameId = ref<number | null>(null)

const selectedAccount = computed(() =>
    donate.value?.accounts.find(a => a.game_id === selectedGameId.value) ?? donate.value?.accounts[0] ?? null
)
const purpose = computed(() =>
    selectedAccount.value ? `${DONATE_PURPOSE_PREFIX} ${selectedAccount.value.code}` : `"${DONATE_PURPOSE_PREFIX}"`
)
const hasRemainder = computed(() => Number(selectedAccount.value?.remainder ?? 0) > 0)
const uahPerGold = computed(() => (donate.value?.uah_per_gold ?? '3').replace(/\.00$/, ''))

const loadDonate = async () => {
    donateError.value = false
    try {
        const resp = await fetchPost('user/donate', {})
        donate.value = resp?.data ?? null
        if (donate.value?.accounts.length && !donate.value.accounts.some(a => a.game_id === selectedGameId.value)) {
            selectedGameId.value = donate.value.accounts[0].game_id
        }
    } catch {
        donate.value = null
        donateError.value = true
    }
}

watch(() => userStore.isLoggedIn, (loggedIn) => {
    if (loggedIn) loadDonate()
    else donate.value = null
}, { immediate: true })
</script>
<template>
    <Header />
    <div class="support-project">
        
        <div class="support-project__hero">
            <div class="support-project__hero-content">
                <h1 class="support-project__hero-title">Підтримати Проєкт</h1>
                <p class="support-project__hero-description">Наша команда розвиває сервер із любов’ю до гри та гравців. Якщо ти бажаєш підтримати наш проєкт — ти можеш зробити добровільний внесок.</p>
                <p class="support-project__hero-description">Усі зібрані кошти використовуються на <i>оплату хостингу, підтримку розробників, захист від атак та майбутні оновлення гри!</i></p>
                <div class="support-project__hero-bonus flex">
                    <img src="@/assets/images/support-project-divider.svg" alt="Divider" class="support-project__hero-divider-image">
                    <div class="support-project__hero-bonus-content text-center flex flex-column justify-content-center align-items-center gap-3 px-3 py-2 w-full">
                        <p class="support-project__hero-bonus-text">Як знак подяки за твою підтримку, ми нараховуємо внутрішньоігровий бонус:</p>
                        <div class="support-project__hero-bonus-details">
                            <div class="flex justify-content-center gap-2">
                                <h3 class="support-project__hero-bonus-title">золота монета </h3>
                                <img src="@/assets/images/gold-coin.png" alt="Gold Coin" class="support-project__hero-bonus-image">
                                <h3 class="support-project__hero-bonus-amount">x1</h3>
                            </div>
                            <h3 class="support-project__hero-bonus-description">за кожні <span class="highlight">3 грн*</span> внеску.</h3>
                        </div>
                    </div>
                    <img src="@/assets/images/support-project-divider.svg" alt="Divider" class="support-project__hero-divider-image">
                </div>
            </div>
            <img src="@/assets/images/support-project-img.jpg" alt="Support Project" class="support-project__hero-image">
        </div>

        <div class="support-project__warning">
            <h2 class="support-project__warning-title">Реквізити для Оплати</h2>
            <div class="support-project__warning-content">
                <img src="@/assets/images/warning.svg" alt="Warning" class="support-project__warning-icon">
                <p class="support-project__warning-text">Це не продаж ігрових цінностей, а вдячність за допомогу, яку ми щиро цінуємо 🙏</p>
                <img src="@/assets/images/warning.svg" alt="Warning" class="support-project__warning-icon">
            </div>
        </div>

        <div class="support-project__payment">
            <div class="support-project__payment-requisites">
                <div class="support-project__payment-item">
                    <span class="support-project__payment-label">Найменування отримувача:</span>
                    <div class="support-project__payment-value-container">
                        <span class="support-project__payment-value">ФОП Тимошенко Дарина Юріївна</span>
                        <img src="@/assets/images/copy-icon.svg" alt="Copy" class="support-project__payment-copy" @click="copyToClipboard('ФОП Тимошенко Дарина Юріївна')">
                    </div>
                </div>
                
                <div class="support-project__payment-item">
                    <span class="support-project__payment-label">Рахунок отримувача (IBAN):</span>
                    <div class="support-project__payment-value-container">
                        <span class="support-project__payment-value">UA923052990000026000040719633</span>
                        <img src="@/assets/images/copy-icon.svg" alt="Copy" class="support-project__payment-copy" @click="copyToClipboard('UA923052990000026000040719633')">
                    </div>
                </div>
                
                <div class="support-project__payment-item support-project__payment-item--inline">
                    <div class="support-project__payment-item-half">
                        <span class="support-project__payment-label">Код отримувача:</span>
                        <div class="support-project__payment-value-container">
                            <span class="support-project__payment-value">3657408504</span>
                            <img src="@/assets/images/copy-icon.svg" alt="Copy" class="support-project__payment-copy" @click="copyToClipboard('3657408504')">
                        </div>
                    </div>
                    <div class="support-project__payment-item-half">
                        <span class="support-project__payment-label">Назва банку:</span>
                        <div class="support-project__payment-value-container">
                            <span class="support-project__payment-value">АТ КБ "ПРИВАТБАНК"</span>
                            <img src="@/assets/images/copy-icon.svg" alt="Copy" class="support-project__payment-copy" @click="copyToClipboard('АТ КБ &quot;ПРИВАТБАНК&quot;')">
                        </div>
                    </div>
                </div>
                
                <div v-if="donate && donate.accounts.length > 1" class="support-project__payment-item">
                    <span class="support-project__payment-label">Ігровий акаунт для зарахування:</span>
                    <div class="support-project__accounts">
                        <button
                            v-for="account in donate.accounts"
                            :key="account.game_id"
                            type="button"
                            class="support-project__account"
                            :class="{ 'support-project__account--active': account.game_id === selectedAccount?.game_id }"
                            @click="selectedGameId = account.game_id"
                        >{{ account.login }}</button>
                    </div>
                </div>
                <div class="support-project__payment-item">
                    <span class="support-project__payment-label">
                        Призначення платежу<template v-if="selectedAccount && donate && donate.accounts.length === 1"> (акаунт {{ selectedAccount.login }})</template>:
                    </span>
                    <div class="support-project__payment-value-container">
                        <span class="support-project__payment-value">{{ purpose }}</span>
                        <img src="@/assets/images/copy-icon.svg" alt="Copy" class="support-project__payment-copy" @click="copyToClipboard(selectedAccount ? purpose : DONATE_PURPOSE_PREFIX)">
                    </div>
                    <p v-if="selectedAccount" class="support-project__payment-hint">
                        Код <b>{{ selectedAccount.code }}</b> обов’язково має бути в призначенні платежу: за ним голда автоматично надійде саме на акаунт {{ selectedAccount.login }}.
                        <template v-if="hasRemainder"> Залишок {{ selectedAccount.remainder }} грн з попередніх платежів додасться до наступного.</template>
                    </p>
                    <p v-else-if="!userStore.isLoggedIn" class="support-project__payment-hint">
                        Увійдіть на сайт, щоб отримати особистий код для автоматичного зарахування голди.
                    </p>
                    <p v-else-if="donate && !donate.accounts.length" class="support-project__payment-hint">
                        Додайте ігровий акаунт у профілі, щоб отримати особистий код для автоматичного зарахування голди.
                    </p>
                    <p v-else-if="donateError" class="support-project__payment-hint support-project__payment-hint--error">
                        Не вдалося завантажити особистий код. Оновіть сторінку трохи згодом.
                    </p>
                </div>
            </div>
            
            <div class="support-project__payment-qr">
                <img src="@/assets/images/privat-qr-code.png" alt="QR Code" class="support-project__payment-qr-image">
                <p v-if="selectedAccount" class="support-project__payment-qr-note">Після сканування QR-коду допишіть у призначення платежу свій код {{ selectedAccount.code }}</p>
            </div>
            
            <div class="support-project__payment-instructions">
                <h4 class="support-project__payment-instructions-title">УВАГА!</h4>
                <template v-if="donate?.enabled && selectedAccount">
                    <p class="support-project__payment-instructions-text">
                        Голда зараховується <i>автоматично</i>, щойно платіж надійде на рахунок (зазвичай за кілька хвилин): {{ uahPerGold }} грн = 1 золота монета, у бонусні періоди — з бонусом.
                        Головне — скопіюйте <i>призначення платежу з кодом</i> без змін.
                    </p>
                    <p class="support-project__payment-instructions-link">
                        Якщо платіж без коду або голда не надійшла протягом доби, надішліть <i>квитанцію</i> та <i>логін ігрового акаунта</i> в приватні повідомлення discord — Oleksandr (volvan_007). Посилання на нього є в розділі "правила" нашого <a class="support-project__payment-discord-link" href="https://discord.gg/3Ma5DaMUzQ">дискорду</a>
                    </p>
                </template>
                <template v-else>
                    <p class="support-project__payment-instructions-text">
                        Обов'язково завантажте <i>Квитанцію</i> та <i>Логін ІГРОВОГО Акаунту</i> (використовується для входу в гру) в приватні повідомлення discord — Oleksandr (volvan_007), щоб отримати бонус.
                    </p>
                    <p class="support-project__payment-instructions-link">
                        Посилання на нього можна знайти у розділі "правила" нашого <a class="support-project__payment-discord-link" href="https://discord.gg/3Ma5DaMUzQ">дискорду</a>
                    </p>
                </template>
            </div>
        </div>
        <DonateHistory v-if="donate && donate.payments.length" :payments="donate.payments" @refresh="loadDonate" />
    </div>
    <Footer />
</template>

<style scoped lang="scss">
.support-project {
    width: 100%;
    min-height: 60vh;
    color: #fff;
    padding: 0 20px;
    // під фіксованим хедером (106 px; 90 px до 1080 px ширини) плюс відступ
    padding-top: 136px;

    @media (max-width: 1080px) {
        padding-top: 120px;
    }

    @media (max-width: 768px) {
        // картинка тут піднята на 50 px (top: -50px), тож відступ більший
        padding-top: 150px;
    }

    &__hero {
        display: flex;
        position: relative;
        max-width: 1110px;
        margin: 0 auto 40px;
        width: 100%;

        @media (max-width: 768px) {
            flex-direction: column-reverse;
            align-items: center;
            text-align: center;
        }

        &-image {
            width: 100%;
            height: auto;
            display: block;
            max-width: 961px;
            margin-left: auto;

            @media (max-width: 768px) {
                position: relative;
                top: -50px;
            }
        }

        &-content {
            position: absolute;
            top: 50%;
            transform: translateY(-50%);
            max-width: 420px;

            @media (max-width: 768px) {
                position: relative;
                transform: none;
                max-width: 100%;
                top: -20px;
            }
        }

        &-title {
            font-weight: 400;
            font-size: clamp(30px, 3vw, 40px);
            line-height: 100%;
            letter-spacing: -0.07em;
            text-align: center;
            background: linear-gradient(180deg, #f8f8f8 0%, #fadfae 70%, #fbd298 100%);
            background-clip: text;
            -webkit-background-clip: text;
            -webkit-text-fill-color: transparent;
            margin-bottom: clamp(12px, 5vw, 50px);
        }

        &-description {
            font-family: "Candara", sans-serif;
            font-weight: 400;
            font-size: clamp(12px, 2vw, 16px);
            line-height: 150%;
            text-align: center;
            color: #f8f8f8;
            margin-bottom: clamp(12px, 2vw, 30px);
        }

        &-bonus {
            

            &-content {
                font-family: "Candara", sans-serif;
            }

            &-details {
                font-weight: 400;
                font-size: clamp(18px, 2vw, 32px);
                line-height: 100%;
                letter-spacing: -0.05em;
                background: linear-gradient(180deg, #f8f8f8 0%, #fadfae 70%, #fbd298 100%);
                background-clip: text;
                -webkit-background-clip: text;
                -webkit-text-fill-color: transparent;
                text-shadow: 0 2px 2px 0 rgba(0, 0, 0, 0.5);
                font-family: "VollkornSC", sans-serif;
            }

            &-image {
                width: clamp(22px, 2vw, 32px);
                height: clamp(22px, 2vw, 32px);
            }
            
            &-text {
                font-weight: 400;
                font-size: clamp(14px, 2vw, 18px);
                text-align: center;
                color: #f8f8f8;
            }


            &-description {
                font-weight: 400;
                font-size: clamp(14px, 2vw, 24px);
            }

            .highlight {
                
                font-size: clamp(18px, 2vw, 32px);
            }
        }
    }

    &__warning {
        max-width: 727px;
        margin: 0 auto 40px;
        text-align: center;

        &-title {
            font-weight: 400;
            font-size: clamp(30px, 3vw, 40px);
            line-height: 100%;
            letter-spacing: -0.07em;
            text-align: center;
            background: linear-gradient(180deg, #f8f8f8 0%, #fadfae 70%, #fbd298 100%);
            background-clip: text;
            -webkit-background-clip: text;
            -webkit-text-fill-color: transparent;
            margin-bottom: clamp(12px, 5vw, 50px);
        }

        &-content {
            display: flex;
            align-items: center;
            justify-content: center;
            gap: 12px;
            flex-wrap: wrap;

            @media (max-width: 768px) {
                gap: 8px;
            }
        }

        &-icon {
            width: 24px;
            height: 24px;
            flex-shrink: 0;

            @media (max-width: 768px) {
                width: 20px;
                height: 20px;
            }
        }

        &-text {
            font-family: "Candara", sans-serif;
            font-weight: 400;
            font-size: clamp(12px, 2vw, 18px);
            line-height: 170%;
            letter-spacing: -0.01em;
            color: #f8f8f8;
            margin: 0;
            flex: 1;
            min-width: 0;

            @media (max-width: 768px) {
                font-size: 16px;
            }
        }
    }

    &__accounts {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
    }

    &__account {
        padding: 6px 14px;
        border: 1px solid rgba(248, 248, 248, 0.2);
        border-radius: 5px;
        background: rgba(0, 0, 0, 0.35);
        color: #f8f8f8;
        font-family: "Candara", sans-serif;
        font-size: 15px;
        cursor: pointer;
        transition: border-color 0.2s ease, color 0.2s ease;

        &:hover {
            border-color: rgba(251, 210, 152, 0.6);
        }

        &--active {
            border-color: #fbd298;
            color: #fbd298;
        }
    }

    &__payment {
        max-width: 1205px;
        margin: clamp(20px, 5vw, 100px) auto clamp(20px, 5vw, 50px);
        display: flex;
        gap: clamp(5px, 5vw, 20px);

        @media (max-width: 1024px) {
            flex-wrap: wrap;
            gap: 30px;
        }

        &-requisites {
            display: flex;
            flex-direction: column;
            gap: clamp(5px, 1vw, 20px);
            width: 100%;

            @media (max-width: 1024px) {
                flex: 1;
            }
        }

        &-item {
            display: flex;
            flex-direction: column;
            gap: 8px;

            &--inline {
                flex-direction: row;
                gap: 20px;

                @media (max-width: 768px) {
                    flex-direction: column;
                    gap: 8px;
                }
            }
        }

        &-item-half {
            display: flex;
            flex-direction: column;
            gap: 8px;
        }

        &-label {
            font-family: "Candara", sans-serif;
            font-weight: 400;
            font-size: clamp(12px, 2vw, 16px);
            line-height: 190%;
            letter-spacing: -0.01em;
            color: #f8f8f8;
        }

        &-value-container {
            display: flex;
            align-items: center;
            gap: 12px;
        }

        &-value {
            font-weight: 400;
            font-size: clamp(14px, 1vw, 20px);
            line-height: 120%;
            letter-spacing: -0.04em;
            background: linear-gradient(180deg, #f8f8f8 0%, #fadfae 70%, #fbd298 100%);
            background-clip: text;
            -webkit-background-clip: text;
            -webkit-text-fill-color: transparent;
        }

        &-copy {
            width: clamp(16px, 2vw, 20px);
            height: clamp(16px, 2vw, 20px);
            cursor: pointer;
            transition: opacity 0.2s ease;
            flex-shrink: 0;
            transition: all 0.2s ease;

            &:hover {
                opacity: 0.7;
            }

            &:active {
                transform: scale(0.9);
            }
        }

        &-qr {
            display: flex;
            flex-direction: column;
            align-items: center;
            text-align: center;
            width: 100%;

            @media (max-width: 1024px) {
                flex: 1;
            }
        }

        &-hint {
            margin: 0;
            font-family: "Candara", sans-serif;
            font-size: clamp(12px, 1vw, 15px);
            line-height: 150%;
            color: rgba(248, 248, 248, 0.75);

            b {
                color: #fbd298;
                font-weight: 400;
                letter-spacing: 0.04em;
            }

            &--error {
                color: #ff8a8a;
            }
        }

        &-qr-note {
            max-width: 260px;
            margin: 12px 0 0;
            font-family: "Candara", sans-serif;
            font-size: 14px;
            line-height: 140%;
            color: rgba(248, 248, 248, 0.75);
        }

        &-qr-image {
           width: clamp(200px, 14vw, 251px);

           @media (max-width: 1024px) {
                width: 251px;
           }
        }

        &-instructions {
            display: flex;
            flex-direction: column;
            gap: clamp(10px, 2vw, 30px);
            text-align: left;
            max-width: 100%;
            width: 100%;

            @media (max-width: 1024px) {
                margin-top: 20px;
            }
        }

        &-instructions-title {
            font-weight: 400;
            font-size: clamp(24px, 2vw, 40px);
            line-height: 100%;
            letter-spacing: -0.07em;
            background: linear-gradient(180deg, #f8f8f8 0%, #fadfae 70%, #fbd298 100%);
            background-clip: text;
            -webkit-background-clip: text;
            -webkit-text-fill-color: transparent;
        }

        &-instructions-text {
            font-family: "Candara", sans-serif;
            font-weight: 400;
            font-size: clamp(12px, 1vw, 18px);
            line-height: 170%;
            letter-spacing: -0.01em;
            color: #f8f8f8;
        }

        &-instructions-link {
            font-family: "Candara", sans-serif;
            font-weight: 400;
            font-size: clamp(14px, 1vw, 20px);
            line-height: 150%;
            color: #f8f8f8;
            margin: 0;
        }

        &-discord-link {
            color: #fadfae;
            text-decoration: underline;
            transition: color 0.2s ease;

            &:hover {
                color: #fbd298;
            }
        }
    }

    
}
</style>