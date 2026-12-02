import type { ImportantTopicItem } from '../types/library';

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
