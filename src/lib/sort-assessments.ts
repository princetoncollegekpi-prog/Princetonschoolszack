// Orders weekly work as CW WK1, HW WK1, CW WK2, HW WK2 ...
// All other items keep their current order.
const WEEKLY = /^\s*(CW|HW)\s*WK\s*(\d+)/i;

export function sortAssessments<T>(items: T[], getName: (item: T) => string): T[] {
  const firstWeekly = items.findIndex((item) => WEEKLY.test(getName(item)));
  if (firstWeekly === -1) return items;

  const weekly = items
    .filter((item) => WEEKLY.test(getName(item)))
    .sort((a, b) => {
      const [, typeA, weekA] = getName(a).match(WEEKLY)!;
      const [, typeB, weekB] = getName(b).match(WEEKLY)!;
      return Number(weekA) - Number(weekB) || typeA.toUpperCase().localeCompare(typeB.toUpperCase());
    });
  const others = items.filter((item) => !WEEKLY.test(getName(item)));

  return [...others.slice(0, firstWeekly), ...weekly, ...others.slice(firstWeekly)];
}
