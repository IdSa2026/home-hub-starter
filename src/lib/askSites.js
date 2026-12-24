// Home Hub — src/lib/askSites.js (1.40.0)
// Ask the AI with web search and page reading limited to the agreed recipe sites. If some sites refuse, drop
// them and try again; if the web tools aren't available at all, ask once more without them.
import { refusedSites } from "../core/planner.js";
import { searchTools } from "../core/recipeSearch.js";
import { askClaude } from "./ai.js";

const HARD = /reach the AI|sign in|isn't set up|API key|ran out of room/i;

export async function askWithSites({ sites, searches = 3, fetches = 3, ...request }) {
  let list = sites;
  for (let tries = 0; tries < 2 && list.length; tries++) {
    try {
      return { text: await askClaude({ ...request, join: request.join ?? "", tools: searchTools(list, { searches, fetches }) }), searched: true };
    } catch (e) {
      if (HARD.test(e.message || "")) throw e;
      const refused = refusedSites(e.message);
      if (!refused.length) break;
      list = list.filter((x) => !refused.includes(x));
    }
  }
  return { text: await askClaude(request), searched: false };
}
