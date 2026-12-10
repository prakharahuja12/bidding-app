export interface MinNextBidInput {
  baseEffective: number;
  currentBid: number | null;
  rankIncrement: number;
}

export function minNextBid(input: MinNextBidInput): number {
  if (input.currentBid === null) {
    return input.baseEffective;
  }
  return input.currentBid + input.rankIncrement;
}
