(function(global) {
  const SETTINGS_STORAGE_KEY='ultradashboard.settings';
  const LEGACY_START_STORAGE_KEY='ultradashboard.startTime';
  const DASHBOARD_CARD_STATE_STORAGE_KEY='ultradashboard.dashboardCardState';
  const BRAND_COLOR='#025a70';

  function defaultScenarios(schedules) {
    return [
      {id:'fast',name:'Snel schema',color:BRAND_COLOR,config:schedules.fast.config},
      {id:'slow',name:'Langzaam schema',color:'#c2410c',config:schedules.slow.config}
    ];
  }

  function hasSpeedZones(config) {
    return Boolean(config&&Array.isArray(config.speedZones)&&config.speedZones.length>0);
  }

  function isScenarioConfig(config) {
    return hasSpeedZones(config)&&
      config.speedZones.every(zone=>zone&&Number.isFinite(Number(zone.fromKm))&&
        (zone.toKm===null||Number.isFinite(Number(zone.toKm)))&&Number.isFinite(Number(zone.kmPerHour)))&&
      config.shortBreak&&Number.isFinite(Number(config.shortBreak.rideHours))&&Number.isFinite(Number(config.shortBreak.minutes))&&
      config.mealBreak&&Number.isFinite(Number(config.mealBreak.hour))&&Number.isFinite(Number(config.mealBreak.minute))&&Number.isFinite(Number(config.mealBreak.minutes))&&
      config.sleepBreak&&Number.isFinite(Number(config.sleepBreak.startHour))&&
      Number.isFinite(Number(config.sleepBreak.startMinute||0))&&Number.isFinite(Number(config.sleepBreak.minutes))&&
      Number.isFinite(Number(config.sleepBreak.minimumRemainingKm));
  }

  global.DashboardCommon=Object.freeze({
    SETTINGS_STORAGE_KEY,
    LEGACY_START_STORAGE_KEY,
    DASHBOARD_CARD_STATE_STORAGE_KEY,
    BRAND_COLOR,
    defaultScenarios,
    hasSpeedZones,
    isScenarioConfig
  });
})(window);
