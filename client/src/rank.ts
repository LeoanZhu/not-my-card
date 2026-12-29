import type { PublicPlayer } from "@card-guess/shared";

// 1 + how many players have more points, so a tie shares the same rank.
export function rankOf(player: PublicPlayer, all: PublicPlayer[]): number {
  return 1 + all.filter((p) => p.points > player.points).length;
}
