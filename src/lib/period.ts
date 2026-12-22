type Term = { term: string; session: string; startsOn: string; endsOn: string; sessionStartsOn: string; sessionEndsOn: string };

/** "2026/2027 - First Term". During a holiday it stays on the term just ended. Terms without their own dates are not guessed. */
export function currentPeriod(terms: Term[], today: string) {
  const running = terms.filter((t) => t.sessionStartsOn <= today && today <= t.sessionEndsOn);
  const dated = running.filter((t) => t.startsOn !== t.sessionStartsOn || t.endsOn !== t.sessionEndsOn);
  const started = dated.filter((t) => t.startsOn <= today).sort((a, b) => b.startsOn.localeCompare(a.startsOn))[0];
  return started ? `${started.session} - ${started.term}` : running[0]?.session ?? "";
}
