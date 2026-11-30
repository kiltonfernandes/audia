type Schedule = { startDate: string; weekdays: readonly number[] };

export function getProductionDates(
  schedule: Schedule,
  from: string,
  occupied: ReadonlySet<string>,
  count: number,
): string[] {
  const weekdays = new Set(schedule.weekdays.filter((day) => Number.isInteger(day) && day >= 0 && day <= 6));
  if (!weekdays.size) return [];

  const firstDay = from > schedule.startDate ? from : schedule.startDate;
  const candidate = new Date(`${firstDay}T12:00:00Z`);
  const dates: string[] = [];
  while (dates.length < count && candidate.getUTCFullYear() <= 9999) {
    const date = candidate.toISOString().slice(0, 10);
    if (weekdays.has(candidate.getUTCDay()) && !occupied.has(date)) dates.push(date);
    candidate.setUTCDate(candidate.getUTCDate() + 1);
  }
  return dates;
}
