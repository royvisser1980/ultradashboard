(()=>{
  const FORMAT='ultraplanner-backup';
  const VERSION=1;
  const IMPORT_MESSAGE_KEY='ultradashboard.backupImported';
  const storageKeys={
    settings:DashboardCommon.SETTINGS_STORAGE_KEY,
    legacyStart:DashboardCommon.LEGACY_START_STORAGE_KEY,
    cardState:DashboardCommon.DASHBOARD_CARD_STATE_STORAGE_KEY
  };
  const backupDetails=document.querySelector('.settings-backup');
  const fileInput=document.querySelector('#backupFile');
  const importButton=document.querySelector('#importBackup');
  const exportButton=document.querySelector('#exportBackup');
  const status=document.querySelector('#backupStatus');
  const lockedAreas=[
    document.querySelector('.hotel-navigation'),
    document.querySelector('.settings-tabs'),
    document.querySelector('.settings-panels')
  ];
  let busy=false;
  let restoring=false;

  function setStatus(message) {
    status.textContent=message;
  }

  function setBusy(value) {
    busy=value;
    fileInput.disabled=value;
    exportButton.disabled=value;
    importButton.disabled=value||!fileInput.files.length;
    lockedAreas.forEach(area=>{area.inert=value});
  }

  function checkReady() {
    if(busy)return false;
    if(SettingsPage.hasUnsavedChanges()) {
      setStatus('Corrigeer eerst de niet-opgeslagen instellingen en wacht tot ze zijn opgeslagen.');
      return false;
    }
    if(routeImportButton.disabled||checkpointImportBusy||checkpointGeocodingBusy||
       hotelImportBusy||nominatimBusy||(hotelsInitializationStarted&&!hotelsInitialized)) {
      setStatus('Wacht tot de lopende import of geocodering is afgerond.');
      return false;
    }
    return true;
  }

  function isObject(value) {
    return value!==null&&typeof value==='object'&&!Array.isArray(value);
  }

  function parseStoredObject(value,label) {
    if(value===null)return null;
    if(typeof value!=='string')throw new Error(`${label} heeft een ongeldig formaat.`);
    let parsed;
    try {
      parsed=JSON.parse(value);
    } catch(error) {
      throw new Error(`${label} bevat geen geldige JSON.`);
    }
    if(!isObject(parsed))throw new Error(`${label} heeft een ongeldig formaat.`);
    return parsed;
  }

  function validateConfig(config) {
    if(!isScenarioConfig(config))throw new Error('Een schema bevat ongeldige instellingen.');
    let previousTo=0;
    for(let i=0;i<config.speedZones.length;i++) {
      const zone=config.speedZones[i];
      const from=Number(zone.fromKm),to=zone.toKm===null?null:Number(zone.toKm);
      if(Math.abs(from-previousTo)>1e-6||Number(zone.kmPerHour)<=0||
         (to===null&&i!==config.speedZones.length-1)||
         (to!==null&&to<=from)) {
        throw new Error('Een schema bevat ongeldige kilometervakken.');
      }
      previousTo=to;
    }
    const short=config.shortBreak,meal=config.mealBreak,sleep=config.sleepBreak;
    const integerBetween=(value,min,max)=>Number.isInteger(Number(value))&&Number(value)>=min&&Number(value)<=max;
    if(Number(short.rideHours)<=0||Number(short.rideHours)>24||
       !integerBetween(short.minutes,1,1439)||
       !integerBetween(meal.hour,0,23)||!integerBetween(meal.minute,0,59)||
       !integerBetween(meal.minutes,1,1439)||
       !integerBetween(sleep.startHour,0,23)||!integerBetween(sleep.startMinute||0,0,59)||
       !integerBetween(sleep.minutes,1,1439)||Number(sleep.minimumRemainingKm)<0) {
      throw new Error('Een schema bevat ongeldige pauze-instellingen.');
    }
  }

  function validateStorage(storage) {
    if(!isObject(storage))throw new Error('De back-up bevat geen geldige instellingen.');
    for(const key of Object.keys(storageKeys)) {
      if(!Object.prototype.hasOwnProperty.call(storage,key)||
         (storage[key]!==null&&typeof storage[key]!=='string')) {
        throw new Error('De back-up bevat onvolledige browserinstellingen.');
      }
    }
    const settings=parseStoredObject(storage.settings,'De schema-instellingen');
    if(settings) {
      if(settings.start!==undefined&&
         (typeof settings.start!=='string'||Number.isNaN(new Date(settings.start).getTime()))) {
        throw new Error('De startdatum in de back-up is ongeldig.');
      }
      if(settings.hotelRadiusKm!==undefined&&
         (typeof settings.hotelRadiusKm!=='number'||!Number.isFinite(settings.hotelRadiusKm)||settings.hotelRadiusKm<0)) {
        throw new Error('De zoekstraal in de back-up is ongeldig.');
      }
      if(settings.scenarios!==undefined) {
        if(!Array.isArray(settings.scenarios)||!settings.scenarios.length) {
          throw new Error('De back-up bevat geen geldige schema’s.');
        }
        const ids=new Set();
        for(const scenario of settings.scenarios) {
          if(!isObject(scenario)||typeof scenario.id!=='string'||!scenario.id||
             ids.has(scenario.id)||typeof scenario.name!=='string'||!scenario.name.trim()||
             scenario.name.trim().length>60||typeof scenario.color!=='string'||
             !/^#[0-9a-f]{6}$/i.test(scenario.color)) {
            throw new Error('De back-up bevat een ongeldig schema.');
          }
          ids.add(scenario.id);
          validateConfig(scenario.config);
        }
      } else {
        for(const key of ['fast','slow']) {
          if(settings[key]!==undefined)validateConfig(settings[key]);
        }
      }
    }
    if(storage.legacyStart!==null&&Number.isNaN(new Date(storage.legacyStart).getTime())) {
      throw new Error('De oude startdatum in de back-up is ongeldig.');
    }
    const cardState=parseStoredObject(storage.cardState,'De dashboardweergave');
    if(cardState&&Object.values(cardState).some(value=>typeof value!=='boolean')) {
      throw new Error('De dashboardweergave in de back-up is ongeldig.');
    }
  }

  function validateCoordinates(item,label) {
    const missing=value=>value===undefined||value===null||value==='';
    if(missing(item.latitude)!==missing(item.longitude)) {
      throw new Error(`${label} bevat onvolledige coördinaten.`);
    }
    if(!missing(item.latitude)&&!AccommodationData.getCoordinates(item)) {
      throw new Error(`${label} bevat ongeldige coördinaten.`);
    }
  }

  function validateBackup(data) {
    if(!isObject(data)||data.format!==FORMAT||data.version!==VERSION) {
      throw new Error('Dit is geen ondersteunde Ultraplanner-back-up.');
    }
    if(!Object.prototype.hasOwnProperty.call(data,'route'))throw new Error('De route ontbreekt in de back-up.');
    if(data.route!==null)RouteStorage.validate(data.route);
    validateStorage(data.storage);
    if(!Array.isArray(data.checkpoints))throw new Error('De checkpointlijst in de back-up is ongeldig.');
    for(const checkpoint of data.checkpoints) {
      if(!isObject(checkpoint)||typeof checkpoint.name!=='string'||!checkpoint.name.trim()||
         typeof checkpoint.address!=='string') {
        throw new Error('De back-up bevat een ongeldig checkpoint.');
      }
      validateCoordinates(checkpoint,'Een checkpoint');
      if(!checkpoint.address.trim()&&!AccommodationData.getCoordinates(checkpoint)) {
        throw new Error('Een checkpoint heeft geen adres of coördinaten.');
      }
    }
    if(!isObject(data.accommodations)||!Array.isArray(data.accommodations.hotels)||
       !Array.isArray(data.accommodations.metadata)) {
      throw new Error('De accommodaties in de back-up zijn ongeldig.');
    }
    const ids=new Set(),keys=new Set();
    for(const hotel of data.accommodations.hotels) {
      if(!isObject(hotel)||typeof hotel.id!=='string'||!hotel.id||ids.has(hotel.id)||
         typeof hotel.name!=='string'||!hotel.name.trim()||
         typeof hotel.address!=='string'||!hotel.address.trim()) {
        throw new Error('De back-up bevat een ongeldige accommodatie.');
      }
      ids.add(hotel.id);
      validateCoordinates(hotel,'Een accommodatie');
    }
    for(const item of data.accommodations.metadata) {
      if(!isObject(item)||typeof item.key!=='string'||!item.key||keys.has(item.key)) {
        throw new Error('De accommodatiemetadata in de back-up is ongeldig.');
      }
      keys.add(item.key);
    }
    return data;
  }

  async function readBackup() {
    const route=await RouteStorage.load();
    const storage={};
    for(const [name,key] of Object.entries(storageKeys))storage[name]=localStorage.getItem(key);
    const checkpointDb=await CheckpointData.openDatabase();
    try {
      const hotelDb=await AccommodationData.openDatabase(AccommodationData.DATABASE_VERSION);
      try {
        const [checkpoints,accommodations]=await Promise.all([
          CheckpointData.readAll(checkpointDb),
          AccommodationData.readBackup(hotelDb)
        ]);
        return {
          format:FORMAT,version:VERSION,exportedAt:new Date().toISOString(),
          route,storage,checkpoints,accommodations
        };
      } finally {
        hotelDb.close();
      }
    } finally {
      checkpointDb.close();
    }
  }

  async function applyBackup(data,continueAfterError=false) {
    const checkpointDb=await CheckpointData.openDatabase();
    try {
      const hotelDb=await AccommodationData.openDatabase(AccommodationData.DATABASE_VERSION);
      try {
        const actions=[
          ['route',()=>data.route===null?RouteStorage.clear():RouteStorage.save(data.route)],
          ['checkpoints',()=>CheckpointData.replaceAll(checkpointDb,data.checkpoints)],
          ['accommodaties',()=>AccommodationData.replaceBackup(hotelDb,data.accommodations)],
          ...Object.entries(storageKeys).map(([name,key])=>[name,()=>{
            if(data.storage[name]===null)localStorage.removeItem(key);
            else localStorage.setItem(key,data.storage[name]);
          }])
        ];
        const failures=[];
        for(const [label,action] of actions) {
          try {
            await action();
          } catch(error) {
            if(!continueAfterError)throw error;
            console.error(`Herstellen van ${label} is mislukt.`,error);
            failures.push(label);
          }
        }
        if(failures.length)throw new Error(`Herstellen mislukt voor: ${failures.join(', ')}.`);
      } finally {
        hotelDb.close();
      }
    } finally {
      checkpointDb.close();
    }
  }

  async function exportBackup() {
    if(!checkReady())return;
    setBusy(true);
    setStatus('Back-up wordt samengesteld…');
    try {
      const data=validateBackup(await readBackup());
      const blob=new Blob([JSON.stringify(data,null,2)],{type:'application/json'});
      const url=URL.createObjectURL(blob);
      const link=document.createElement('a');
      link.href=url;
      link.download=`ultraplanner-backup-${new Date().toISOString().slice(0,10)}.json`;
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(()=>URL.revokeObjectURL(url),1000);
      setStatus('De back-up is gedownload.');
    } catch(error) {
      console.error('De back-up kon niet worden gemaakt.',error);
      setStatus(error.message||'De back-up kon niet worden gemaakt.');
    } finally {
      setBusy(false);
    }
  }

  async function importBackup() {
    if(!checkReady())return;
    const file=fileInput.files[0];
    if(!file) {
      setStatus('Kies eerst een JSON-back-up.');
      return;
    }
    setBusy(true);
    setStatus('Back-up wordt gecontroleerd…');
    try {
      let data;
      try {
        data=JSON.parse(await file.text());
      } catch(error) {
        throw new Error('Het bestand bevat geen geldige JSON.');
      }
      validateBackup(data);
      if(!window.confirm(
        `Deze back-up vervangt alle routegegevens, instellingen, checkpoints en accommodaties in deze browser.\n`+
        `De back-up bevat ${data.checkpoints.length} checkpoints en ${data.accommodations.hotels.length} accommodaties.\n`+
        'Sluit andere Ultraplanner-tabbladen voordat je doorgaat. Doorgaan?'
      )) {
        setStatus('Import geannuleerd; de bestaande gegevens zijn behouden.');
        return;
      }
      const previous=await readBackup();
      const revision=SettingsPage.getRevision();
      restoring=true;
      try {
        await applyBackup(data);
      } catch(error) {
        console.error('De import van de back-up is mislukt.',error);
        try {
          await applyBackup(previous,true);
        } catch(rollbackError) {
          console.error('Het terugzetten van de oorspronkelijke gegevens is mislukt.',rollbackError);
          throw new Error(`Import mislukt; de oorspronkelijke gegevens konden niet volledig worden teruggezet: ${rollbackError.message}`);
        }
        throw new Error(`Import mislukt; de oorspronkelijke gegevens zijn teruggezet: ${error.message}`);
      } finally {
        restoring=false;
      }
      try {
        sessionStorage.setItem(IMPORT_MESSAGE_KEY,'1');
      } catch(error) {
        console.error('De bevestiging van de import kon niet worden bewaard.',error);
      }
      setStatus('Back-up geïmporteerd. De pagina wordt vernieuwd.');
      SettingsPage.allowUnload(revision);
      location.reload();
    } catch(error) {
      console.error('De back-up kon niet worden geïmporteerd.',error);
      setStatus(error.message||'De back-up kon niet worden geïmporteerd.');
    } finally {
      setBusy(false);
    }
  }

  fileInput.addEventListener('change',()=>{importButton.disabled=!fileInput.files.length});
  exportButton.addEventListener('click',exportBackup);
  importButton.addEventListener('click',importBackup);
  window.addEventListener('beforeunload',event=>{
    if(!restoring)return;
    event.preventDefault();
    event.returnValue='';
  });
  try {
    if(sessionStorage.getItem(IMPORT_MESSAGE_KEY)==='1') {
      sessionStorage.removeItem(IMPORT_MESSAGE_KEY);
      backupDetails.open=true;
      setStatus('De back-up is geïmporteerd.');
    }
  } catch(error) {
    console.error('De bevestiging van de import kon niet worden gelezen.',error);
  }
})();
