export type IngredientIconId =
  | 'granola'
  | 'yogurt'
  | 'compote'
  | 'honey'
  | 'cloud'
  | 'berries'
  | 'crunch';

export interface ParfaitStep {
  id: IngredientIconId;
  stepNum: string;
  barLabel: string;
  name: string;
  arcLabel: string;
  spec: string;
  buttonText: string;
  price: number;
  word: string;
  wordColor: string;
  dotColor: string;
  cursorFill: string;
  pillName: string;
  layerY: number; // % of stage height
  optional?: boolean;
  videoUrl: string;
}

const PERSIAN_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];

export function toPersianDigits(value: string | number): string {
  return String(value)
    .replace(/\d/g, (d) => PERSIAN_DIGITS[Number(d)])
    .replace(/\./g, '٫');
}

export function formatPersianPrice(amount: number): string {
  return toPersianDigits(amount.toFixed(2));
}

export const BASE_PRICE = 3.5;

// Fill top per state (0..7) as % of stage height
export const FILL_TOPS = [83.3, 72, 61, 47.5, 42, 34, 24, 19];

export const PARFAIT_STEPS: ParfaitStep[] = [
  {
    id: 'granola',
    stepNum: '۰۱',
    barLabel: '۰۱ گرانولا',
    name: 'گرانولا',
    arcLabel: 'گرانولا',
    spec: 'گرانولای خانگی · ۶۰ گرم',
    buttonText: 'افزودن گرانولا',
    price: 1.2,
    word: 'پایه',
    wordColor: '#b07a4a',
    dotColor: '#c9935a',
    cursorFill: '#c9935a',
    pillName: 'گرانولا',
    layerY: 77.1,
    videoUrl:
      'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261208_115749_1f847817-1bde-439e-9b01-0dbe5eeb4c58.mp4',
  },
  {
    id: 'yogurt',
    stepNum: '۰۲',
    barLabel: '۰۲ ماست',
    name: 'ماست یونانی',
    arcLabel: 'ماست یونانی',
    spec: 'ماست یونانی · ۱۰۰ گرم',
    buttonText: 'افزودن ماست',
    price: 1.4,
    word: 'ماست یونانی',
    wordColor: '#c79aa8',
    dotColor: '#ffffff',
    cursorFill: '#fbf3f5',
    pillName: 'ماست یونانی',
    layerY: 66.7,
    videoUrl:
      'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261208_115758_93bc3c63-90b2-48a9-bf10-7b8ad3052065.mp4',
  },
  {
    id: 'compote',
    stepNum: '۰۳',
    barLabel: '۰۳ کمپوت',
    name: 'کمپوت توت',
    arcLabel: 'کمپوت توت',
    spec: 'کمپوت توت‌فرنگی و تمشک · ۸۰ گرم',
    buttonText: 'چرخاندن کمپوت',
    price: 1.1,
    word: 'کمپوت توت',
    wordColor: '#b8405f',
    dotColor: '#b0244a',
    cursorFill: '#b0244a',
    pillName: 'کمپوت توت',
    layerY: 53.5,
    videoUrl:
      'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261208_115802_48abe274-3e87-4fa1-b0d7-8092545c8125.mp4',
  },
  {
    id: 'honey',
    stepNum: '۰۴',
    barLabel: '۰۴ عسل',
    name: 'عسل',
    arcLabel: 'عسل',
    spec: 'عسل وحشی طبیعی · ۱۵ گرم',
    buttonText: 'افزودن عسل',
    price: 0.6,
    word: 'عسل',
    wordColor: '#c99545',
    dotColor: '#d6a24a',
    cursorFill: '#d6a24a',
    pillName: 'عسل',
    layerY: 45,
    videoUrl:
      'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261208_115806_2939e195-9e24-4ebe-a4ff-70753ed07e07.mp4',
  },
  {
    id: 'cloud',
    stepNum: '۰۵',
    barLabel: '۰۵ ابر ماست',
    name: 'ابر ماست',
    arcLabel: 'ابر ماست',
    spec: 'ماست یونانی هم‌زده · ۱۰۰ گرم',
    buttonText: 'تزیین با ماست',
    price: 1.2,
    word: 'ابر ماست',
    wordColor: '#c79aa8',
    dotColor: '#ffffff',
    cursorFill: '#fbf3f5',
    pillName: 'ابر ماست',
    layerY: 35.6,
    videoUrl:
      'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261208_115810_244334b2-acea-4313-acb1-236a47fb11b5.mp4',
  },
  {
    id: 'berries',
    stepNum: '۰۶',
    barLabel: '۰۶ توت‌ها',
    name: 'توت‌های تازه',
    arcLabel: 'توت‌های تازه',
    spec: 'تمشک و توت‌فرنگی · ۳۰ گرم',
    buttonText: 'افزودن توت‌ها',
    price: 0.8,
    word: 'توت تازه',
    wordColor: '#c2405e',
    dotColor: '#e2557c',
    cursorFill: '#e2557c',
    pillName: 'توت‌های تازه',
    layerY: 28.5,
    videoUrl:
      'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261208_115814_4623161b-42d6-4902-acc4-abb4d4511d96.mp4',
  },
  {
    id: 'crunch',
    stepNum: '۰۷',
    barLabel: '۰۷ تکمیل',
    name: 'کرانچ',
    arcLabel: 'کرانچ',
    spec: 'خرده گرانولا و پسته · ۸ گرم',
    buttonText: 'پاشیدن کرانچ',
    price: 0.7,
    word: 'کرانچ',
    wordColor: '#b9894f',
    dotColor: '#9aae5a',
    cursorFill: '#9aae5a',
    pillName: 'کرانچ',
    layerY: 19.4,
    optional: true,
    videoUrl:
      'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261208_120046_2b0e20af-d1af-47a2-afa7-8a8ad6c3dd66.mp4',
  },
];
