import { createRouter, createWebHistory, useRouter } from "vue-router";
import MainView from "@/views/MainView.vue";
import MainPage from "@/pages/MainPage.vue";
import Profile from "@/components/Profile.vue";
import PageView from "@/views/PageView.vue";
import { useUserStore } from "@/stores/userStore";
import { useToast } from "vue-toastification";
import Terms from "@/pages/Terms.vue";
import Forum from "@/pages/Forum.vue";
import ForumThemes from "@/pages/ForumThemes.vue";
import ForumSeparateTheme from "@/pages/ForumSeparateTheme.vue";
import ForumCreateTheme from "@/pages/ForumCreateTheme.vue";
import CreateNews from "@/pages/CreateNews.vue";
import SingleNews from "@/pages/SingleNews.vue";
import Leaderboard from "@/pages/Leaderboard.vue";
import AdminPanel from "@/pages/AdminPanel.vue";
import SupportChat from "@/pages/SupportChat.vue";
import SupportChatTheme from "@/pages/SupportChatTheme.vue";
import SupportProject from "@/pages/SupportProject.vue";
import Download from "@/pages/Download.vue";
import About from "@/pages/AboutServer.vue";
import AboutServer from "@/pages/AboutServer.vue";
import AllNews from "@/pages/AllNews.vue";
import NotFound from "@/pages/NotFound.vue";
import TractCalc from "@/pages/TractCalc.vue";
import TractCalcResult from "@/pages/TractCalcResult.vue";
import TopUpStats from "@/pages/TopUpStats.vue";
import Polls from "@/pages/Polls.vue";
import PollPage from "@/pages/PollPage.vue";
import AdminPolls from "@/pages/AdminPolls.vue";
import AdminDonate from "@/pages/AdminDonate.vue";
import AdminTournament from "@/pages/AdminTournament.vue";
import TournamentLive from "@/pages/TournamentLive.vue";
import Market from "@/pages/Market.vue";
import { applyRouteSeo } from "@/utils/seo";

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  scrollBehavior(to, from, savedPosition) {
    // відкриття/закриття кланового сайдбара не повинно скролити сторінку
    if (to.path === from.path && to.query.clan !== from.query.clan) {
      return false;
    }
    // вкладки ринку живуть у ?tab= — перемикання не повинно кидати сторінку нагору
    if (to.name === "market" && from.name === "market") {
      return false;
    }
    if (to.hash) {
      return {
        el: to.hash,
        behavior: "smooth",
      };
    }
    return { top: 0 };
  },
  routes: [
    {
      path: "/",
      component: MainView,
      children: [
        {
          path: "",
          name: "home",
          component: MainPage,
        },
      ],
    },
    {
      path: "/page",
      component: PageView,
      children: [
        {
          path: "/page/profile",
          name: "profile",
          component: Profile,
          meta: { requiresAuth: true },
        },
        {
          path: "/page/news-creation/:id?",
          name: "news-creation",
          component: CreateNews,
          meta: { requiresAuth: true, onlyAdmin: true },
        },
        {
          path: "/page/single-news/:id",
          name: "single-news",
          component: SingleNews,
        },
        {
          path: "/page/leaderboard",
          name: "leaderboard",
          component: Leaderboard,
        },
        {
          path: "/page/support-project",
          name: "support-project",
          component: SupportProject,
        },
        {
          path: "/page/support-chat",
          name: "support-chat",
          meta: { requiresAuth: true },
          component: SupportChat,
        },
        {
          path: "/page/support-chat-theme/:theme_id",
          name: "support-chat-theme",
          meta: { requiresAuth: true },
          component: SupportChatTheme,
        },
        {
          path: "/page/admin-panel",
          name: "admin-panel",
          meta: { requiresAuth: true, onlyAdmin: true },
          component: AdminPanel,
        },
        {
          path: "/page/admin-polls",
          name: "admin-polls",
          meta: { requiresAuth: true, onlyAdmin: true },
          component: AdminPolls,
        },
        {
          path: "/page/admin-donate",
          name: "admin-donate",
          meta: { requiresAuth: true, onlyAdmin: true },
          component: AdminDonate,
        },
        {
          path: "/page/admin-tournament",
          name: "admin-tournament",
          meta: { requiresAuth: true, onlyAdmin: true },
          component: AdminTournament,
        },
        {
          path: "/tournament",
          meta: { title: "PvP турнір", description: "PvP турнір сервера Valor (Perfect World): сітка, учасники та результати боїв." },
          name: "tournament",
          component: TournamentLive,
        },
        {
          path: "/page/polls",
          name: "polls",
          meta: { requiresAuth: true },
          component: Polls,
        },
        {
          path: "/page/polls/:id",
          name: "poll",
          meta: { requiresAuth: true },
          component: PollPage,
        },
      ],
    },
    {
      path: "/all-news",
      meta: { title: "Новини", description: "Новини та оновлення сервера Valor (Perfect World): івенти, турніри, зміни в грі." },
      name: "all-news",
      component: AllNews,
    },
    {
      path: "/leaderboard",
      meta: { title: "Таблиця лідерів", description: "Рейтинг гравців і кланів сервера Valor (Perfect World)." },
      name: "leaderboard",
      component: Leaderboard,
    },
    {
      path: "/about-server",
      meta: { title: "Про сервер", description: "Сервер Valor 1.3.6+: раси й класи, рейти, ігрові системи та особливості сервера Perfect World." },
      name: "about-server",
      component: AboutServer,
    },
    {
      path: "/support-project",
      meta: { title: "Підтримати проєкт", description: "Як підтримати сервер Valor (Perfect World) і що за це отримують гравці." },
      name: "support-project",
      component: SupportProject,
    },
    {
      path: "/top-up",
      name: "top-up",
      component: TopUpStats,
      meta: { requiresAuth: true },
    },
    {
      path: "/download",
      meta: { title: "Завантажити гру", description: "Завантажити клієнт Perfect World для сервера Valor: посилання та інструкція зі встановлення." },
      name: "download-page",
      component: Download,
    },
    {
      path: "/tract-calculator",
      meta: { title: "Калькулятор трактатів", description: "Калькулятор трактатів для сервера Valor (Perfect World)." },
      name: "tract-calculator",
      component: TractCalc,
    },
    {
      path: "/tract-calculator/:id",
      meta: { noindex: true, title: "Калькулятор трактатів" },
      name: "tract-calculator-result",
      component: TractCalcResult,
    },
    {
      path: "/market",
      meta: { title: "Ринок", description: "Ринок сервера Valor (Perfect World): товари котів і комісійних магазинів, аукціон, обмін золота, ціни та статистика." },
      name: "market",
      component: Market,
    },
    {
      path: "/single-news/:id",
      meta: { title: "Новини" },
      name: "single-news",
      component: SingleNews,
    },
    {
      path: "/forum",
      meta: { title: "Форум", description: "Форум сервера Valor (Perfect World): новини, гайди, обговорення та питання гравців." },
      name: "forum",
      component: Forum,
    },
    {
      path: "/themes/:cat_id/:sub_id",
      meta: { title: "Форум" },
      name: "themes",
      component: ForumThemes,
    },
    {
      path: "/page/theme-creation/:id_main/:id?",
      name: "theme-creation",
      component: ForumCreateTheme,
      meta: { requiresAuth: true },
    },
    {
      path: "/separate-theme/:theme_id/:cat_id",
      meta: { title: "Форум" },
      name: "separate-theme",
      component: ForumSeparateTheme,
    },
    {
      path: "/terms",
      meta: { title: "Користувацька угода", description: "Користувацька угода та правила сервера Valor (Perfect World)." },
      component: Terms,
      name: "terms",
    },
    {
      path: "/:pathMatch(.*)*",
      meta: { noindex: true, title: "Сторінку не знайдено" },
      name: "not-found",
      component: NotFound,
    },
  ],
});

router.beforeEach(async (to, from) => {
  const userStore = useUserStore();
  const toast = useToast();
  await userStore.loadUser();
  if (to.meta.requiresAuth && !userStore.isLoggedIn) {
    toast.error("Потрібно авторизуватися");
    return { name: "home" };
  }

  if (to.meta.onlyAdmin && !userStore.isAdmin) {
    toast.error("Немає доступу до цієї сторінки");
    return { name: "home" };
  }
});

router.afterEach((to, from) => {
  // зміна лише ?page= чи ?tab= не скидає заголовок, який підставила сама сторінка
  if (to.path === from.path && from.matched.length) return;
  applyRouteSeo(to);
});

export default router;
