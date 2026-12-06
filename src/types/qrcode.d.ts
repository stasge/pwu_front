// Мінімальні типи для пакета qrcode (лише те, що використовує сайт).
// @types/qrcode не ставимо: він тягне @types/node, і тоді setTimeout повертає NodeJS.Timeout замість number.
declare module 'qrcode' {
    interface QRCodeToDataURLOptions {
        errorCorrectionLevel?: 'L' | 'M' | 'Q' | 'H'
        margin?: number
        width?: number
        color?: { dark?: string, light?: string }
    }
    export function toDataURL(text: string, options?: QRCodeToDataURLOptions): Promise<string>
    const QRCode: { toDataURL: typeof toDataURL }
    export default QRCode
}
