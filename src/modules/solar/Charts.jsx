// Home Hub — src/modules/solar/Charts.jsx
// Two small hand-drawn charts (no chart library): battery % over 24 hours, and solar made vs used per day.
import { C } from "../../ui/theme.js";

const SUN = "#E0A526", USED = "#1A63BF", GEN = "#C07B3E";

export function SocChart({ series, startGenAt, height = 150, width = 600 }) {
  if (!series || series.length < 2) return <Empty height={height} />;
  const W = width, H = height, padL = 34, padB = 22, padT = 8;
  const t0 = series[0][0], t1 = series[series.length - 1][0];
  const x = (t) => padL + ((t - t0) / Math.max(1, t1 - t0)) * (W - padL - 6);
  const y = (v) => padT + (1 - v / 100) * (H - padB - padT);
  const line = series.map(([t, v], i) => `${i ? "L" : "M"}${x(t).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  const area = `${line} L${x(t1).toFixed(1)},${y(0)} L${x(t0).toFixed(1)},${y(0)} Z`;
  const hours = [];
  const first = new Date(t0); first.setMinutes(0, 0, 0);
  for (let t = first.getTime() + 3600_000; t < t1; t += 3600_000) if (new Date(t).getHours() % 6 === 0) hours.push(t);
  const label = (t) => { const h = new Date(t).getHours(); return h === 0 ? "12am" : h === 12 ? "12pm" : h < 12 ? `${h}am` : `${h - 12}pm`; };
  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ width: "100%", height }} role="img" aria-label="Battery percentage over the last 24 hours" data-testid="soc-chart">
      {[0, 50, 100].map((v) => (
        <g key={v}>
          <line x1={padL} x2={W - 6} y1={y(v)} y2={y(v)} stroke={C.line} />
          <text x={padL - 6} y={y(v) + 4} textAnchor="end" fontSize="11" fill={C.sub}>{v}%</text>
        </g>
      ))}
      <line x1={padL} x2={W - 6} y1={y(startGenAt)} y2={y(startGenAt)} stroke={C.blushDeep} strokeDasharray="5 5" />
      <text x={W - 8} y={y(startGenAt) - 5} textAnchor="end" fontSize="11" fill={C.blushDeep} fontWeight="700">generator {startGenAt}%</text>
      <path d={area} fill={C.mint} opacity="0.55" />
      <path d={line} fill="none" stroke={C.mintDeep} strokeWidth="2.5" strokeLinejoin="round" />
      {hours.map((t) => <text key={t} x={x(t)} y={H - 6} textAnchor="middle" fontSize="11" fill={C.sub}>{label(t)}</text>)}
    </svg>
  );
}

export function EnergyBars({ days, height = 160, width = 600 }) {
  if (!days || !days.length) return <Empty height={height} />;
  const W = width, H = height, padB = 24, padT = 14, padL = 34;
  const max = Math.max(5, ...days.map((d) => Math.max(d.solarKWh, d.usedKWh + d.genKWh)));
  const step = (W - padL - 6) / days.length, bw = Math.min(26, step / 3);
  const y = (v) => padT + (1 - v / max) * (H - padB - padT);
  const dayName = (ms) => new Date(ms).toLocaleDateString("en-AU", { weekday: "short" });
  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ width: "100%", height }} role="img" aria-label="Solar made and energy used per day" data-testid="energy-chart">
      {[0, Math.round(max / 2), Math.round(max)].map((v) => (
        <g key={v}>
          <line x1={padL} x2={W - 6} y1={y(v)} y2={y(v)} stroke={C.line} />
          <text x={padL - 6} y={y(v) + 4} textAnchor="end" fontSize="11" fill={C.sub}>{v}</text>
        </g>
      ))}
      {days.map((d, i) => {
        const cx = padL + step * i + step / 2;
        return (
          <g key={d.day}>
            <rect x={cx - bw - 2} y={y(d.solarKWh)} width={bw} height={y(0) - y(d.solarKWh)} rx="5" fill={SUN}><title>{`Solar ${d.solarKWh} kWh`}</title></rect>
            <rect x={cx + 2} y={y(d.usedKWh)} width={bw} height={y(0) - y(d.usedKWh)} rx="5" fill={USED}><title>{`Used ${d.usedKWh} kWh`}</title></rect>
            {d.genKWh > 0 && <rect x={cx + 2} y={y(d.usedKWh + d.genKWh)} width={bw} height={y(d.usedKWh) - y(d.usedKWh + d.genKWh)} rx="5" fill={GEN} opacity="0.85"><title>{`Generator ${d.genKWh} kWh`}</title></rect>}
            <text x={cx} y={H - 6} textAnchor="middle" fontSize="11" fill={C.sub}>{dayName(d.day)}</text>
          </g>
        );
      })}
    </svg>
  );
}

export function ChartKey() {
  const dot = (c) => ({ width: 10, height: 10, borderRadius: 3, background: c, display: "inline-block", marginRight: 6 });
  return (
    <div style={{ display: "flex", gap: 16, fontSize: 13, color: C.sub, fontWeight: 700, flexWrap: "wrap" }}>
      <span><span style={dot(SUN)} />Solar made (kWh)</span>
      <span><span style={dot(USED)} />Used</span>
      <span><span style={dot(GEN)} />From generator</span>
    </div>
  );
}

function Empty({ height }) {
  return <div style={{ height, display: "flex", alignItems: "center", justifyContent: "center", color: C.sub, fontSize: 14 }}>Not enough history yet</div>;
}
