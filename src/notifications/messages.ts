// Messages for the daily check-in and streak milestones, written for a friend
// who is keeping the learner accountable. Picked by day so the same day always
// gets the same message, and consecutive days differ.

type Template = (name: string) => string

const GOOD_JOB: Template[] = [
  (n) => `${n} studied today. Send them a quick "nice work"!`,
  (n) => `${n} got their reviews in today. A high five would go a long way.`,
  (n) => `${n} showed up again today. Let them know you noticed!`,
  (n) => `Another study day done for ${n}. Tell them you're proud of them.`,
  (n) => `${n} kept the habit going today. A little praise keeps it going tomorrow.`,
  (n) => `${n} put in the work today. お疲れさま is the perfect thing to send.`,
]

const ENCOURAGE: Template[] = [
  (n) => `${n} hasn't studied yet today. A friendly nudge could help.`,
  (n) => `No reviews from ${n} so far today. Maybe check in and cheer them on?`,
  (n) => `${n} could use some encouragement. Even five minutes of reviews counts.`,
  (n) => `Today's session is still open for ${n}. A quick "you've got this" might do it.`,
  (n) => `${n} hasn't opened WaniKani today. Send a little 頑張って their way.`,
  (n) => `It's getting late and ${n} hasn't studied. A gentle reminder from you could help.`,
]

function pick<T>(list: readonly T[], dayKey: string): T {
  const n = Number(dayKey.replaceAll('-', ''))
  return list[n % list.length]
}

export function dailyMessage(studiedToday: boolean, dayKey: string, name = 'Your friend'): { title: string; body: string } {
  return studiedToday
    ? { title: `${name} studied today`, body: pick(GOOD_JOB, dayKey)(name) }
    : { title: `${name} could use a nudge`, body: pick(ENCOURAGE, dayKey)(name) }
}

export function milestoneMessage(
  weeks: number,
  daysPerWeek: number,
  name = 'Your friend',
): { title: string; body: string } {
  const special: Record<number, string> = {
    1: `${name} finished their first full streak week! Help make it the first of many.`,
    4: `A whole month of steady study for ${name}. Time for a proper congratulations.`,
    12: `Three months strong. ${name} deserves a real celebration from you.`,
    24: `Six months of ${name} showing up. Your support is part of that.`,
    48: `${name} is almost at a full year. Cheer them over the finish line!`,
    52: `ONE FULL YEAR for ${name}! Go celebrate together. 本当にお疲れさまでした!`,
  }
  return {
    title: `🔥 ${name}: ${weeks}-week streak!`,
    body: `${special[weeks] ?? `${name} has studied ${weeks} weeks in a row.`} (${daysPerWeek}+ study days every week.)`,
  }
}
