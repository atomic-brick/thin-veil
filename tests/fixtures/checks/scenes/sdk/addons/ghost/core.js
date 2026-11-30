// A stand-in for an addon like the watcher: it lists every problem with its
// settings, each with where it is, so the scenes check can report them all.
export function ghostProblems(settings) {
  const problems = [];
  if (!Array.isArray(settings?.position) || settings.position.length !== 3) {
    problems.push({ where: 'position', message: 'is needed: [x, y, z] in metres, such as [1.5, 0, -1.8].' });
  }
  return problems;
}
