import type { ImportantTopicItem } from '../types/library';

export interface EngineeringMeme {
  id: string;
  tag: string;
  emojiScene: string;
  topLine: string;
  bottomLine: string;
  caption: string;
}

export const ENGINEERING_MEMES: EngineeringMeme[] = [
  {
    id: 'passing-marks',
    tag: '🌙 2:30 AM REALITY CHECK',
    emojiScene: '💪 ➔ ☕ ➔ 😭📉',
    topLine: 'Me at 11 PM: पूरा syllabus खत्म करूँगा आज 💪🔥',
    bottomLine: 'Me at 2:30 AM: Google "minimum marks required to pass without internal" 😭🙏',
    caption: 'Every 1-night fight starts with ego and ends with probability.',
  },
  {
    id: 'examiner-copy-paste',
    tag: '📋 EXAMINER SECRET',
    emojiScene: 'Ctrl+C 📄 ➔ Ctrl+V 📝',
    topLine: 'Teacher: "Paper will test your conceptual understanding." 🧐',
    bottomLine: 'Examiner opening 2023 & 2024 PYQ PDFs: Ctrl+C, Ctrl+V, done 😎✨',
    caption: 'High Priority topics = examiner का permanent Ctrl+V.',
  },
  {
    id: 'skipped-topic',
    tag: '💀 CLASSIC CURSE',
    emojiScene: '🫣🚫 ➔ 💥10 MARKS',
    topLine: 'Me: "ये वाला topic तो बिल्कुल नहीं आएगा, skip मार देता हूँ" 😌',
    bottomLine: 'Question Paper Q1(a) [10 Marks]: Same topic staring at my soul 💀📐',
    caption: 'Engineering rule #1: जो छोड़ोगे, वही सबसे पहले आएगा।',
  },
  {
    id: 'revision-lie',
    tag: '🤡 BROTHERHOOD CHECK',
    emojiScene: '📱💬 ➔ 👀🔥',
    topLine: 'Friend on call: "भाई कितना syllabus हो गया?" 🤔',
    bottomLine: 'Me who just opened this PYQ site 4 mins ago: "बस revision चल रहा है" 😎☕',
    caption: 'Confidence 100%, preparation 4%.',
  },
  {
    id: 'day-one-myth',
    tag: '🍜 MAGGI FUEL MODE',
    emojiScene: '🛌💤 ➔ 🚨☕🍜',
    topLine: 'Profs all semester: "Start studying from day one!" 📚',
    bottomLine: 'Engineers 8 hours before exam: "चलो आज नया subject शुरू करते हैं" 🫡🔥',
    caption: 'Deadlines make diamonds (or at least passing grades).',
  },
];

export function getSarcasticPriorityLabel(priority: ImportantTopicItem['priority']): string {
  if (priority === 'High') return '🔥 रट्टा मार लो (Guaranteed Pass)';
  if (priority === 'Medium') return '☕ 2 AM चाय पे पढ़ लेना';
  return '🙏 भगवान भरोसे / Time बचे तो';
}

export function getFrequencySarcasmTag(
  yearsCount: number,
  papersAnalyzed: number
): string | null {
  if (papersAnalyzed >= 2 && yearsCount >= papersAnalyzed) {
    return '🔁 Examiner का प्यार (Every Year Fix) 💀';
  }
  if (yearsCount >= 2) {
    return '👀 Repeat Offender';
  }
  if (yearsCount === 1) {
    return '🎲 Surprise Attack';
  }
  return null;
}

export function getDynamicMemeVerdict(
  highCount: number,
  totalTopics: number,
  papersAnalyzed: number
): string {
  if (papersAnalyzed <= 1) {
    return 'सिर्फ 1 paper मिला है भाई — थोड़ा risky है, पर जो मिला है उससे जान लगा के पढ़ ले 🫡🍀';
  }
  if (highCount >= 3) {
    return `${highCount} High-Priority topics हर बार आ रहे हैं! इतना रट्टा मार लिया तो back तो पक्का नहीं लगेगी 🏆😮‍💨`;
  }
  if (totalTopics > 0) {
    return 'Examiner थोड़ा unpredictable है, पर repeated patterns देख के smart fight मार सकते हो 🧠⚔️';
  }
  return 'आज रात सिर्फ coffee और confidence के भरोसे लड़ना है ☕🔥';
}
