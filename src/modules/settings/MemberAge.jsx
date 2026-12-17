// Home Hub — src/modules/settings/MemberAge.jsx
// Settings → Household members: each person's birth month (for children — sets baby / toddler / child), and
// for a child who isn't always here, which calendar says the days he's with us (v1.23.0).
import { ageLabel, normalizeDays, stageOf } from "../../core/family.js";
import { C } from "../../ui/theme.js";

const STAGE = { baby: "Baby", toddler: "Toddler", child: "Child", teen: "Teen", adult: "Adult" };

// Every calendar the hub can see, as { tag, label } — Google calendars and calendar links.
export function calendarChoices(google, feeds) {
  const out = [];
  for (const a of (google && google.accounts) || []) for (const c of a.calendars || []) out.push({ tag: `g:${a.id}:${c.id}`, label: `${c.name} (${a.email})`, hidden: c.show === false });
  for (const f of (feeds && feeds.feeds) || []) out.push({ tag: `l:${f.id}`, label: `${f.name || "Calendar link"} (link)` });
  return out;
}

export function MemberAge({ member, setMembers, todayKey, google, feeds, inputS }) {
  const set = (patch) => setMembers((p) => p.map((x) => (x.id === member.id ? { ...x, ...patch } : x)));
  const stage = stageOf(member, todayKey);
  const days = normalizeDays(member.days);
  const kid = stage && stage !== "adult";
  const choices = calendarChoices(google, feeds);
  const chosen = days && choices.find((c) => c.tag === days.calendar);
  const small = { ...inputS, minHeight: 38, padding: "6px 10px", fontSize: 14 };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8, width: "100%", paddingLeft: 70 }}>
      <label style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", fontSize: 14, color: C.sub }}>
        Born (month)
        <input type="month" aria-label={`${member.name}'s birth month`} value={member.born || ""} max={todayKey.slice(0, 7)}
          onChange={(e) => set({ born: e.target.value || undefined })} style={small} />
        {stage ? <span data-testid={`stage-${member.name}`} style={{ fontWeight: 700, color: C.ink }}>{STAGE[stage]}{stage !== "adult" ? ` · ${ageLabel(member, todayKey)}` : ""}</span>
          : <span style={{ fontSize: 13 }}>Leave blank for grown-ups</span>}
      </label>
      {kid && (
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <label style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", fontSize: 14, color: C.sub }}>
            <input type="checkbox" checked={!!days} aria-label={`${member.name} isn't always here`} style={{ width: 18, height: 18 }}
              onChange={(e) => set({ days: e.target.checked ? { calendar: (choices[0] && choices[0].tag) || "", mode: "with", match: "" } : undefined })} />
            {member.name} isn't always here (shared care)
          </label>
          {member.days && (
            <div style={{ display: "flex", flexDirection: "column", gap: 6, background: "#fff", borderRadius: 14, padding: "10px 12px", border: `1px solid ${C.line}` }}>
              {choices.length === 0 ? (
                <div style={{ fontSize: 13.5, color: C.sub }}>Connect the shared calendar in Calendars below first — then pick it here.</div>
              ) : (
                <>
                  <label style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", fontSize: 14, color: C.sub }}>
                    Days come from
                    <select aria-label={`Calendar for ${member.name}'s days`} value={(member.days && member.days.calendar) || ""} style={small}
                      onChange={(e) => set({ days: { ...member.days, calendar: e.target.value } })}>
                      <option value="">Choose a calendar…</option>
                      {choices.map((c) => <option key={c.tag} value={c.tag}>{c.label}</option>)}
                    </select>
                  </label>
                  <label style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", fontSize: 14, color: C.sub }}>
                    Events in it mean
                    <select aria-label={`What ${member.name}'s events mean`} value={(member.days && member.days.mode) || "with"} style={small}
                      onChange={(e) => set({ days: { ...member.days, mode: e.target.value } })}>
                      <option value="with">{member.name} is with us</option>
                      <option value="away">{member.name} is away</option>
                    </select>
                  </label>
                  <label style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", fontSize: 14, color: C.sub }}>
                    Only events whose title has
                    <input aria-label={`Word in ${member.name}'s events`} value={(member.days && member.days.match) || ""} placeholder={`e.g. ${member.name} (optional)`}
                      onChange={(e) => set({ days: { ...member.days, match: e.target.value } })} style={{ ...small, width: 170 }} />
                  </label>
                  <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 14, color: C.sub }}>
                    Bag checklist for changeover days (one per line)
                    <textarea aria-label={`${member.name}'s bag checklist`} rows={3} defaultValue={((member.days && member.days.checklist) || []).join("\n")}
                      placeholder={"School bag\nHat\nWater bottle\nFavourite toy"}
                      onBlur={(e) => set({ days: { ...member.days, checklist: e.target.value.split("\n").map((x) => x.trim()).filter(Boolean).slice(0, 20) } })}
                      style={{ ...small, minHeight: 74, fontFamily: "inherit", resize: "vertical" }} />
                    <span style={{ fontSize: 12.5 }}>Shows on Home and To-dos on the days {member.name} arrives or goes, to tick off.</span>
                  </label>
                  {chosen && chosen.hidden && <div style={{ fontSize: 13, color: C.blushDeep }}>That calendar is switched off in Calendars — switch it on so the hub can read it.</div>}
                  <div style={{ fontSize: 13, color: C.sub }}>On days {member.name} is away, their jobs pause (no lost streaks) and meals are planned for fewer.</div>
                </>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
