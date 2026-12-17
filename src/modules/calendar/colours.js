// Home Hub — src/modules/calendar/colours.js
// Event colours: family events are lilac; personal events take the person's colour.
import { isFamilyEvent } from "../../core/calendar.js";
import { C, MEMBER_COLORS } from "../../ui/theme.js";

export const FAMILY = { tint: C.lilac, deep: C.lilacDeep };

export function memberColour(m) {
  return MEMBER_COLORS[m.color % MEMBER_COLORS.length];
}
export function eventColour(ev, members) {
  if (isFamilyEvent(ev)) return FAMILY;
  const m = members.find((x) => ev.memberIds.includes(x.id));
  return m ? memberColour(m) : FAMILY;
}
export function eventPeople(ev, members) {
  if (isFamilyEvent(ev)) return [];
  return members.filter((m) => ev.memberIds.includes(m.id));
}
