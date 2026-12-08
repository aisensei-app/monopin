// Words that are never shown in the live comment feed. Matching ignores
// spaces, symbols, full/half width and katakana/hiragana differences, so
// small variations of the same word are caught too. Add words here as needed.
export const NG_WORDS: string[] = [
  // Short words that are also part of everyday words (e.g. 「ばかり」「生かす」
  // 「安心で」) are left out on purpose; the host can still hide a comment.
  'しね', '死ね', 'ころす', '殺す', 'きえろ', '消えろ', 'くたばれ',
  '馬鹿', 'ばかやろう', 'ばかじゃ', 'あほ', '阿呆', 'くずやろう',
  'うざい', 'きもい', 'きしょい', 'ぶさいく', 'まぬけ',
  'fuck', 'shit', 'bitch',
];

export function normalizeForCheck(text: string): string {
  return text
    .normalize('NFKC')
    .toLowerCase()
    // katakana -> hiragana
    .replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60))
    // drop spaces, punctuation and symbols that are used to dodge the filter
    .replace(/[\s\p{P}\p{S}ー〜~]/gu, '');
}

const normalizedWords = NG_WORDS.map(normalizeForCheck).filter(Boolean);

export function containsNgWord(text: string): boolean {
  const normalized = normalizeForCheck(text);
  return normalizedWords.some((word) => normalized.includes(word));
}
