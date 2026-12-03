const AccommodationWorkbook=(()=>{
  const MAX_IMPORTED_HOTELS=5000;

  function getColumns(headerRow) {
    const headers=headerRow.map(SpreadsheetUtils.normalizeHeader);
    const findColumn=aliases=>headers.findIndex(header=>aliases.includes(header));
    const columns={
      name:findColumn([
        'naam accommodatie','accommodatienaam',
        'naam slaapplek','slaappleknaam',
        'naam hotel','hotelnaam'
      ]),
      address:findColumn(['adres']),
      phone:findColumn(['telefoon','telefoonnummer']),
      website:findColumn(['website','link website','link naar website','link naar de website']),
      extraInfo:findColumn(['extra info','extra informatie']),
      latitude:findColumn(['latitude','breedtegraad','lat']),
      longitude:findColumn(['longitude','lengtegraad','lon','lng'])
    };
    if(columns.name<0||columns.address<0) {
      throw new Error('De eerste rij moet de kolommen "Naam accommodatie" en "Adres" bevatten.');
    }
    if((columns.latitude<0)!==(columns.longitude<0)) {
      throw new Error('Gebruik de kolommen "Latitude" en "Longitude" samen, of laat beide weg.');
    }
    return columns;
  }

  async function parse(file) {
    const rows=await SpreadsheetUtils.readRows(file,MAX_IMPORTED_HOTELS,'accommodaties');
    const columns=getColumns(rows[0]);
    const text=SpreadsheetUtils.text;
    const hotels=[];
    for(let index=1;index<rows.length;index++) {
      const row=rows[index];
      if(row.every(value=>text(value)===''))continue;
      let latitude=null,longitude=null;
      if(columns.latitude>=0) {
        const latitudeValue=text(row[columns.latitude]);
        const longitudeValue=text(row[columns.longitude]);
        if(Boolean(latitudeValue)!==Boolean(longitudeValue)) {
          throw new Error(`Rij ${index+1}: vul Latitude en Longitude beide in of laat ze allebei leeg.`);
        }
        if(latitudeValue&&longitudeValue) {
          latitude=SpreadsheetUtils.parseCoordinate(row[columns.latitude],'Latitude',-90,90,index+1);
          longitude=SpreadsheetUtils.parseCoordinate(row[columns.longitude],'Longitude',-180,180,index+1);
        }
      }
      const hotel={
        name:text(row[columns.name]),
        address:text(row[columns.address]),
        phone:columns.phone<0?'':text(row[columns.phone]),
        website:columns.website<0?'':text(row[columns.website]),
        extraInfo:columns.extraInfo<0?'':text(row[columns.extraInfo]),
        latitude,
        longitude
      };
      if(!hotel.name||!hotel.address) {
        throw new Error(`Rij ${index+1}: vul zowel "Naam accommodatie" als "Adres" in.`);
      }
      hotels.push(hotel);
    }
    if(hotels.length===0)throw new Error('Er zijn geen geldige accommodatiegegevens gevonden.');
    return hotels;
  }

  return Object.freeze({parse});
})();
