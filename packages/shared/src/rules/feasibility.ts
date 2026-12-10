export function suggestSplit(juniorsCount: number, teamsCount: number): number[] {
  if (teamsCount <= 0 || juniorsCount < 0) {
    return [];
  }
  const baseSize = Math.floor(juniorsCount / teamsCount);
  const remainder = juniorsCount % teamsCount;
  return Array.from({ length: teamsCount }, (_, i) => (i < remainder ? baseSize + 1 : baseSize));
}

export interface FeasibilityResult {
  fits: boolean;
  capacities: number[];
  message: string;
}

export function checkFeasibility(
  juniorsCount: number,
  teamsCount: number,
  fixedTeamSize?: number,
): FeasibilityResult {
  if (teamsCount <= 0) {
    return { fits: false, capacities: [], message: "At least one team is required." };
  }
  if (juniorsCount <= 0) {
    return { fits: false, capacities: [], message: "At least one junior is required." };
  }

  const capacities = suggestSplit(juniorsCount, teamsCount);
  const exact = juniorsCount % teamsCount === 0;

  if (fixedTeamSize !== undefined) {
    const fitsFixed = exact && juniorsCount / teamsCount === fixedTeamSize;
    return {
      fits: fitsFixed,
      capacities: fitsFixed ? capacities : suggestSplit(juniorsCount, teamsCount),
      message: fitsFixed
        ? `Fits cleanly: ${teamsCount} teams of ${fixedTeamSize}.`
        : `${juniorsCount} juniors across ${teamsCount} teams does not match size ${fixedTeamSize}. Suggested split: ${capacities.join(", ")}.`,
    };
  }

  return {
    fits: exact,
    capacities,
    message: exact
      ? `Fits cleanly: ${teamsCount} teams of ${juniorsCount / teamsCount}.`
      : `Uneven split suggested: ${capacities.join(", ")}.`,
  };
}
