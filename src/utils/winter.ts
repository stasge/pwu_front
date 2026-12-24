const monthDay = new Intl.DateTimeFormat('en-US', { timeZone: 'Europe/Kiev', month: 'numeric', day: 'numeric' });

/** Зимове оформлення (сніг, лого з шапкою): з 24 грудня до 4 січня включно, за київським часом. */
export function isWinterSeason(date: Date = new Date()): boolean {
    const parts = monthDay.formatToParts(date);
    const month = Number(parts.find((part) => part.type === 'month')?.value);
    const day = Number(parts.find((part) => part.type === 'day')?.value);

    return (month === 12 && day >= 24) || (month === 1 && day <= 4);
}

/** Визначається один раз, під час завантаження сторінки. */
export const isWinter = isWinterSeason();
