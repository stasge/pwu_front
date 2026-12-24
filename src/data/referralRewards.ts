import type { RefNameLVLModel } from '@/models/user';
import heavenStone from '@/assets/images/referral/heaven-stone.png';
import earthStone from '@/assets/images/referral/earth-stone.png';
import immortalStone from '@/assets/images/referral/immortal-stone.png';
import knowledgeStone from '@/assets/images/referral/knowledge-stone.png';
import pandaEgg from '@/assets/images/referral/panda-egg.png';
import goldAmulet from '@/assets/images/referral/gold-amulet.png';
import goldIdol from '@/assets/images/referral/gold-idol.png';
import dragonOrb1 from '@/assets/images/referral/dragon-orb-1.png';
import dragonOrb2 from '@/assets/images/referral/dragon-orb-2.png';
import dragonOrb3 from '@/assets/images/referral/dragon-orb-3.png';
import dragonOrb4 from '@/assets/images/referral/dragon-orb-4.png';
import dragonOrb5 from '@/assets/images/referral/dragon-orb-5.png';

export interface ReferralRewardItem {
    name: string;
    amount: number;
    /** Іконка предмета з гри; репутація — не предмет, для неї малюємо корону. */
    icon?: string;
}

export interface ReferralTier {
    /** Ступінь культивації — параметр lvl у user/checkRef і user/useRef. */
    step: 3 | 6 | 9;
    field: 'lvl1' | 'lvl2' | 'lvl3';
    level: string;
    cultivation: string;
    /** Скриня власника коду: забирає сам у цьому вікні. */
    items: ReferralRewardItem[];
    /** Скриня запрошеного: сама приходить на пошту персонажа, що досяг ступеня. */
    friendItems: ReferralRewardItem[];
}

const reputation = (amount: number): ReferralRewardItem => ({ name: 'Репутація', amount })

const inviterItems = (heaven: number, earth: number, immortal: number, rep: number): ReferralRewardItem[] => [
    { name: 'Небесний камінь', amount: heaven, icon: heavenStone },
    { name: 'Підземний камінь', amount: earth, icon: earthStone },
    { name: 'Камінь безсмертних', amount: immortal, icon: immortalStone },
    reputation(rep),
]

const FRIEND_ITEMS: Record<ReferralTier['step'], ReferralRewardItem[]> = {
    3: [
        { name: 'Камінь пізнання', amount: 5, icon: knowledgeStone },
        { name: 'Яйце їздової панди', amount: 1, icon: pandaEgg },
        reputation(50),
    ],
    6: [
        { name: 'Камінь пізнання', amount: 5, icon: knowledgeStone },
        { name: 'Золотий амулет', amount: 1, icon: goldAmulet },
        { name: 'Золотий ідол', amount: 1, icon: goldIdol },
        reputation(100),
    ],
    9: [
        ...[dragonOrb1, dragonOrb2, dragonOrb3, dragonOrb4, dragonOrb5]
            .map((icon, i) => ({ name: `Куля дракона ${i + 1} р.`, amount: 1, icon })),
        reputation(150),
    ],
}

/** Скрині рефералки; видає їх бек (pwu_back, referral/ReferralRewards: forInviter і forReferral) — вміст тут лише для показу. */
export const REFERRAL_TIERS: ReferralTier[] = [
    { step: 3, field: 'lvl1', level: '29+', cultivation: 'Розважливий', items: inviterItems(5, 5, 10, 50), friendItems: FRIEND_ITEMS[3] },
    { step: 6, field: 'lvl2', level: '59+', cultivation: 'Злий', items: inviterItems(10, 10, 20, 100), friendItems: FRIEND_ITEMS[6] },
    { step: 9, field: 'lvl3', level: '89+', cultivation: 'Бездоганний / Демон', items: inviterItems(20, 20, 40, 150), friendItems: FRIEND_ITEMS[9] },
]

/** Останній ступінь шкали прогресу. */
export const REFERRAL_MAX_STEP = 9

const CULTIVATIONS = [
    'Стійкий', 'Допитливий', 'Досвідчений', 'Розважливий', 'Загадковий',
    'Жорстокий', 'Злий', 'Відчужений', 'Благочестивий',
]

export function cultivationName(lvl: number): string {
    if (lvl >= 30) return 'Демон'
    if (lvl >= 20) return 'Бездоганний'
    return CULTIVATIONS[lvl] ?? 'Бездоганний / Демон'
}

/** Рівень, з якого доступна культивація: 0+, 9+, 19+ … 89+. */
export const cultivationLevel = (lvl: number): string => lvl <= 0 ? '0+' : `${Math.min(lvl, REFERRAL_MAX_STEP) * 10 - 1}+`

/**
 * Культивація реферала. Одразу після перезапуску сайту бек ще не знає її й віддає 0,
 * тому вона не нижча за ступінь, за який нагороду вже забрали.
 */
export function referralCultivation(ref: RefNameLVLModel): number {
    const taken = REFERRAL_TIERS.filter(t => ref[t.field] > 0).map(t => t.step)
    return Math.max(ref.lvl, 0, ...taken)
}

/** У грі 89+ — це 20 і більше; на шкалі прогресу це дев'ятий ступінь. */
export const referralStep = (ref: RefNameLVLModel): number => Math.min(referralCultivation(ref), REFERRAL_MAX_STEP)
