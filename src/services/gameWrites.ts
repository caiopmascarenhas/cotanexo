import type {Game} from "../domain/lotteries";
import {canonical} from "./vaultMerge";

// Cloud acknowledgement alone is not proof that a concurrent merge kept
// the intended game. Verify the authoritative records before closing.
export function gameWritesConfirmed(expected:readonly Game[],entities:Record<string,Game|undefined>){
 return expected.every(game=>canonical(entities[game.id])===canonical(game));
}
