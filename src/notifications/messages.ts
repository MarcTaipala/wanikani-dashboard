// Messages for the daily check-in and streak milestones. Picked by day so the
// same day always gets the same message, and consecutive days differ.

const GOOD_JOB = [
  'You studied today. 素晴らしい! Your future self thanks you.',
  'Reviews done. Those kanji are sticking. よくできました!',
  'Another day in the books. Keep stacking them up.',
  'Nice work today. Small steps, every day, add up fast.',
  'You showed up today, and that is the whole secret. お疲れさま!',
  'Done for today. Rest easy, your SRS is in good shape.',
]

const ENCOURAGE = [
  "No reviews yet today. Even five minutes keeps the streak alive. You've got this!",
  'Your kanji miss you. A quick session before bed? 頑張って!',
  'A few reviews now beats a pile tomorrow. One small session?',
  "It's not too late. Open WaniKani and knock out a handful.",
  'Tired? Do ten reviews and call it a win. Every bit counts.',
  'Today still counts. A short session keeps the momentum going.',
]

function pick(list: readonly string[], dayKey: string): string {
  const n = Number(dayKey.replaceAll('-', ''))
  return list[n % list.length]
}

export function dailyMessage(studiedToday: boolean, dayKey: string): { title: string; body: string } {
  return studiedToday
    ? { title: 'Good job today!', body: pick(GOOD_JOB, dayKey) }
    : { title: 'A little encouragement', body: pick(ENCOURAGE, dayKey) }
}

export function milestoneMessage(weeks: number, daysPerWeek: number): { title: string; body: string } {
  const unit = weeks === 1 ? 'week' : 'weeks'
  const special: Record<number, string> = {
    1: 'Your first full streak week! This is how every big streak starts.',
    4: 'A whole month of steady study. The habit is real now.',
    12: 'Three months strong. Look how far your kanji have come.',
    24: 'Six months of showing up. That is serious dedication.',
    48: 'Almost a year without letting up. Incredible.',
    52: 'ONE FULL YEAR. 一年間、本当にお疲れさまでした! You are unstoppable.',
  }
  return {
    title: `🔥 ${weeks}-week streak!`,
    body: `${special[weeks] ?? `${weeks} ${unit} in a row.`} (${daysPerWeek}+ study days every week.)`,
  }
}
