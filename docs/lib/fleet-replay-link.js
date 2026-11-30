export const practiceWeek = Object.freeze({family:"slow-handoff", seed:20261125});

export function replayCursor(params, stepCount) {
  const value = params.get("step");
  const step = /^[1-9]\d*$/.test(value) ? Number(value) : 1;
  return {
    step: Number.isInteger(step) && step >= 1 && step <= stepCount ? step : 1,
    truck: params.get("truck") === "2" ? 2 : 1
  };
}

export function fleetReplayLink(week, step, truck, base) {
  const url = new URL("./fleetweek.html", base);
  url.search = new URLSearchParams({family:week.family, seed:week.seed, step, truck});
  url.hash = "truck-replay";
  return url.href;
}
