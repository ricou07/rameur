// Génération d'un fichier TCX (Garmin Training Center v2) à partir d'une séance.
// Sport « Other » : le type Aviron est donné à Strava au moment de l'envoi.

const iso = (ms) => new Date(ms).toISOString();

function trackpoint(s) {
  const hr = s.heartRate > 0
    ? `\n          <HeartRateBpm><Value>${Math.round(s.heartRate)}</Value></HeartRateBpm>` : '';
  return `        <Trackpoint>
          <Time>${iso(s.t)}</Time>
          <DistanceMeters>${Math.round(s.distance)}</DistanceMeters>${hr}
          <Cadence>${Math.round(s.strokeRate)}</Cadence>
          <Extensions><ns3:TPX><ns3:Watts>${Math.round(s.power)}</ns3:Watts></ns3:TPX></Extensions>
        </Trackpoint>`;
}

export function buildTcx(session) {
  const sum = session.summary();
  const start = iso(session.startedAt);
  return `<?xml version="1.0" encoding="UTF-8"?>
<TrainingCenterDatabase xmlns="http://www.garmin.com/xmlschemas/TrainingCenterDatabase/v2" xmlns:ns3="http://www.garmin.com/xmlschemas/ActivityExtension/v2">
  <Activities>
    <Activity Sport="Other">
      <Id>${start}</Id>
      <Lap StartTime="${start}">
        <TotalTimeSeconds>${sum.seconds}</TotalTimeSeconds>
        <DistanceMeters>${Math.round(sum.distance)}</DistanceMeters>
        <Calories>${Math.round(sum.energy)}</Calories>
        <Intensity>Active</Intensity>
        <TriggerMethod>Manual</TriggerMethod>
        <Track>
${session.samples.map(trackpoint).join('\n')}
        </Track>
      </Lap>
    </Activity>
  </Activities>
</TrainingCenterDatabase>
`;
}
