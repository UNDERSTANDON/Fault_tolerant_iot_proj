export function getSmokeSummaryStatus(smokeSensors, hasLiveHardwareState) {
  if (!hasLiveHardwareState || smokeSensors.length === 0) {
    return 'NO_DATA';
  }
  if (smokeSensors.some((sensor) => sensor.status === 'ALERT')) {
    return 'ALERT';
  }
  if (smokeSensors.some((sensor) => sensor.status === 'PREHEATING')) {
    return 'PREHEATING';
  }
  if (smokeSensors.every((sensor) => sensor.status === 'NORMAL')) {
    return 'CLEAR';
  }
  return 'NO_DATA';
}
