import React, { useMemo, useState } from "react";
import sampleCsv from "../data/sample_sensor_data.csv?raw";

// plain-language names, units and short explanations for each reading.
const sensors = {
  motor_temp_c: {
    label: "Motor temperature",
    unit: "°C",
    hint: "How hot the motor is running.",
    min: 25,
    max: 115,
    step: 1,
  },
  vibration_g: {
    label: "Shaking",
    unit: "g",
    hint: "How much the robot shakes while it moves.",
    min: 0.05,
    max: 5,
    step: 0.05,
  },
  current_a: {
    label: "Power use",
    unit: "A",
    hint: "How much electricity the motors are pulling.",
    min: 2,
    max: 55,
    step: 1,
  },
  battery_voltage_v: {
    label: "Battery level",
    unit: "V",
    hint: "Lower numbers mean a weaker battery.",
    min: 9,
    max: 13.2,
    step: 0.1,
  },
  wheel_speed_rpm: {
    label: "Wheel speed",
    unit: "RPM",
    hint: "How fast the wheels are turning.",
    min: 150,
    max: 5200,
    step: 50,
  },
  torque_nm: {
    label: "Motor effort",
    unit: "N·m",
    hint: "How hard the motors are working to turn the wheels.",
    min: 1,
    max: 48,
    step: 1,
  },
  operating_hours: {
    label: "Hours used",
    unit: "hrs",
    hint: "Total time the robot has been running.",
    min: 0,
    max: 520,
    step: 5,
  },
};

// how much each reading affects the result (adds up to 100%).
const readingWeights = [
  ["torque_nm", 0.22],
  ["vibration_g", 0.19],
  ["motor_temp_c", 0.16],
  ["current_a", 0.15],
  ["battery_voltage_v", 0.12],
  ["operating_hours", 0.1],
  ["wheel_speed_rpm", 0.06],
];

const initialReading = {
  motor_temp_c: 72,
  vibration_g: 1.4,
  current_a: 24,
  battery_voltage_v: 12.1,
  wheel_speed_rpm: 2800,
  torque_nm: 18,
  operating_hours: 210,
};

// converts the bundled csv text into row objects for the dashboard.
function parseCsv(csvText) {
  const [headerLine, ...lines] = csvText.trim().split("\n");
  const headers = headerLine.split(",").map((header) => header.trim());

  return lines.map((line) => {
    const values = line.split(",").map((value) => value.trim());
    return headers.reduce((row, header, index) => {
      row[header] = Number(values[index]);
      return row;
    }, {});
  });
}

// keeps a value between a low and high limit.
function clamp(value, low, high) {
  return Math.max(low, Math.min(high, value));
}

// turns sensor values into a chance of a problem, worked out in the browser.
function scoreReading(reading) {
  let score = -4;
  score += (reading.motor_temp_c - 65) / 12;
  score += (reading.vibration_g - 1.2) * 1.4;
  score += (reading.current_a - 22) / 8;
  score += (12 - reading.battery_voltage_v) * 1.3;
  score += (reading.torque_nm - 16) / 7;
  score += (reading.operating_hours - 180) / 160;
  score += reading.wheel_speed_rpm > 3600 ? 0.25 : 0;
  return 1 / (1 + Math.exp(-score));
}

// checks the tool against the example data to see how often it gets it right.
function getDatasetStats(rows) {
  const checked = rows.map((row) => ({
    actual: row.failure_risk,
    predicted: scoreReading(row) >= 0.5 ? 1 : 0,
  }));

  const total = checked.length;
  const correct = checked.filter((row) => row.actual === row.predicted).length;
  const caught = checked.filter((row) => row.actual === 1 && row.predicted === 1).length;
  const falseAlarms = checked.filter((row) => row.actual === 0 && row.predicted === 1).length;
  const missed = checked.filter((row) => row.actual === 1 && row.predicted === 0).length;
  const healthy = checked.filter((row) => row.actual === 0 && row.predicted === 0).length;

  return {
    total,
    correct: correct / total,
    warningsRight: caught / Math.max(caught + falseAlarms, 1),
    problemsCaught: caught / Math.max(caught + missed, 1),
    counts: { healthy, falseAlarms, missed, caught },
  };
}

// formats a decimal as a whole-number percentage.
function percent(value) {
  return `${Math.round(value * 100)}%`;
}

// a small card with a number and a one-line explanation.
function StatCard({ label, value, hint }) {
  return (
    <article className="stat-card">
      <p className="stat-label">{label}</p>
      <strong>{value}</strong>
      {hint && <p className="stat-hint">{hint}</p>}
    </article>
  );
}

// one slider for one reading.
function SensorSlider({ id, value, onChange }) {
  const sensor = sensors[id];
  return (
    <label className="slider">
      <span className="slider-top">
        <span>{sensor.label}</span>
        <b>
          {value} {sensor.unit}
        </b>
      </span>
      <input
        type="range"
        min={sensor.min}
        max={sensor.max}
        step={sensor.step}
        value={value}
        onChange={(event) => onChange(id, Number(event.target.value))}
      />
      <small>{sensor.hint}</small>
    </label>
  );
}

// bar chart showing which readings matter most.
function WeightBars() {
  return (
    <div className="bars">
      {readingWeights.map(([id, weight]) => (
        <div className="bar-row" key={id}>
          <span>{sensors[id].label}</span>
          <div className="bar-track">
            <div className="bar-fill" style={{ width: `${(weight / readingWeights[0][1]) * 100}%` }} />
          </div>
          <b>{percent(weight)}</b>
        </div>
      ))}
    </div>
  );
}

// the result box for the readings set with the sliders.
function ResultPanel({ reading }) {
  const chance = scoreReading(reading);
  const level = chance >= 0.5 ? "high" : chance >= 0.25 ? "medium" : "low";

  const copy = {
    low: {
      title: "Looking healthy",
      text: "Everything looks fine right now. Keep checking in regularly so small issues get spotted early.",
    },
    medium: {
      title: "Keep an eye on it",
      text: "Nothing urgent, but a few readings are creeping up. Plan a quick look at the motors and battery soon.",
    },
    high: {
      title: "Check-up recommended",
      text: "We'd suggest checking the motors, cooling, wiring and wheels before running the robot hard again.",
    },
  }[level];

  return (
    <section className={`card result result-${level}`}>
      <p className="section-label">Your result</p>
      <h2>{copy.title}</h2>
      <p className="result-chance">
        <strong>{percent(chance)}</strong> chance of a problem
      </p>
      <div className="meter">
        <span style={{ width: `${clamp(chance * 100, 3, 100)}%` }} />
      </div>
      <p className="muted">{copy.text}</p>
    </section>
  );
}

export default function App() {
  const rows = useMemo(() => parseCsv(sampleCsv), []);
  const stats = useMemo(() => getDatasetStats(rows), [rows]);
  const [reading, setReading] = useState(initialReading);

  const updateReading = (id, value) => {
    setReading((current) => ({ ...current, [id]: value }));
  };

  const columns = [...Object.keys(sensors), "failure_risk"];

  return (
    <main>
      <header className="intro">
        <p className="section-label">Robot health check</p>
        <h1>Find out if your robot needs a check-up</h1>
        <p>
          Enter your robot's readings below and we'll estimate how likely it is to run into a
          problem soon, so you can fix small issues before they become big ones.
        </p>
      </header>

      <section className="layout-two">
        <section className="card">
          <p className="section-label">Step 1</p>
          <h2>Enter your robot's readings</h2>
          <p className="muted">Move the sliders to match what your robot is showing.</p>
          {Object.keys(sensors).map((id) => (
            <SensorSlider key={id} id={id} value={reading[id]} onChange={updateReading} />
          ))}
        </section>

        <div className="result-column">
          <ResultPanel reading={reading} />
          <section className="card">
            <p className="section-label">Good to know</p>
            <h2>What affects the result most</h2>
            <p className="muted">
              Some readings matter more than others. Motor effort and shaking have the biggest
              say.
            </p>
            <WeightBars />
          </section>
        </div>
      </section>

      <section className="card">
        <p className="section-label">How reliable is this?</p>
        <h2>We tested it on {stats.total.toLocaleString()} example readings</h2>
        <div className="stat-grid">
          <StatCard
            label="Right overall"
            value={percent(stats.correct)}
            hint="How often our guess matched what really happened."
          />
          <StatCard
            label="Problems spotted"
            value={percent(stats.problemsCaught)}
            hint="Of the robots that really had a problem, how many we flagged."
          />
          <StatCard
            label="Warnings that were real"
            value={percent(stats.warningsRight)}
            hint="When we raised a warning, how often it was a real problem."
          />
        </div>
        <div className="stat-grid stat-grid-small">
          <StatCard label="Healthy, marked healthy" value={stats.counts.healthy} />
          <StatCard label="Problems caught" value={stats.counts.caught} />
          <StatCard label="False alarms" value={stats.counts.falseAlarms} />
          <StatCard label="Problems missed" value={stats.counts.missed} />
        </div>
      </section>

      <section className="card">
        <p className="section-label">Example data</p>
        <h2>A few of the readings we tested with</h2>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                {columns.map((key) => (
                  <th key={key}>
                    {key === "failure_risk" ? "Had a problem?" : `${sensors[key].label} (${sensors[key].unit})`}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.slice(0, 6).map((row, index) => (
                <tr key={index}>
                  {columns.map((key) => (
                    <td key={key}>
                      {key === "failure_risk" ? (
                        <span className={row[key] ? "tag tag-yes" : "tag tag-no"}>
                          {row[key] ? "Yes" : "No"}
                        </span>
                      ) : (
                        row[key]
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <footer className="footer">
        This is a demo using example data. Always follow your robot maker's maintenance guide.
      </footer>
    </main>
  );
}
