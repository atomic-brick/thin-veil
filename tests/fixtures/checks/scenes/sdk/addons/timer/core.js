// A stand-in for the timer's settings check.
export function checkTimerSettings(settings) {
  if (!settings || typeof settings.seconds !== 'number' || !(settings.seconds > 0)) {
    throw new TypeError(`seconds must be a positive number, such as { seconds: 600 }. Got ${JSON.stringify(settings?.seconds)}.`);
  }
  return { seconds: settings.seconds };
}
