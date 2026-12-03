const RouteGeometry=(()=>{
  function distanceBetweenCoordinatesKm(first,second) {
    const toRadians=degrees=>degrees*Math.PI/180;
    const latitudeDifference=toRadians(second.latitude-first.latitude);
    const longitudeDifference=toRadians(second.longitude-first.longitude);
    const firstLatitude=toRadians(first.latitude),secondLatitude=toRadians(second.latitude);
    const haversine=Math.sin(latitudeDifference/2)**2+
      Math.cos(firstLatitude)*Math.cos(secondLatitude)*Math.sin(longitudeDifference/2)**2;
    const boundedHaversine=Math.min(1,Math.max(0,haversine));
    return 6371.0088*2*Math.atan2(Math.sqrt(boundedHaversine),Math.sqrt(1-boundedHaversine));
  }

  function segmentPosition(route,coordinates,index) {
    const start=route[index],end=route[index+1];
    const longitudeScale=Math.cos(coordinates.latitude*Math.PI/180);
    const x=(start[1]-coordinates.longitude)*longitudeScale,y=start[2]-coordinates.latitude;
    const dx=(end[1]-start[1])*longitudeScale,dy=end[2]-start[2];
    const denominator=dx*dx+dy*dy;
    const fraction=denominator?Math.max(0,Math.min(1,-(x*dx+y*dy)/denominator)):0;
    return {
      km:start[0]+fraction*(end[0]-start[0]),
      distance:distanceBetweenCoordinatesKm(coordinates,{
        longitude:start[1]+fraction*(end[1]-start[1]),
        latitude:start[2]+fraction*(end[2]-start[2])
      })
    };
  }

  function candidatePosition(route,coordinates,index) {
    const segmentCount=route.length-1;
    if(index%2===1&&index<segmentCount*2) {
      return segmentPosition(route,coordinates,(index-1)/2);
    }
    const point=route[Math.min(Math.floor(index/2),segmentCount)];
    return {
      km:point[0],
      distance:distanceBetweenCoordinatesKm(coordinates,{longitude:point[1],latitude:point[2]})
    };
  }

  function nearestRouteDistanceKm(route,coordinates) {
    let distance=Infinity;
    for(let i=0;i<route.length-1;i++) {
      distance=Math.min(distance,segmentPosition(route,coordinates,i).distance);
    }
    return distance;
  }

  function formatDistanceKm(distance) {
    return `${distance.toFixed(2).replace('.',',')} km`;
  }

  function matchCheckpointPositions(route,checkpoints) {
    const located=checkpoints.map((checkpoint,index)=>({
      index,coordinates:AccommodationData.getCoordinates(checkpoint)
    })).filter(item=>item.coordinates);
    const matches=new Map();
    if(!located.length)return matches;
    const count=(route.length-1)*2+1,parents=[];
    let previousCosts=null,previousKms=null;
    for(const item of located) {
      const costs=new Float64Array(count),kms=new Float64Array(count),parent=new Int32Array(count);
      let bestCost=Infinity,bestIndex=-1,previousIndex=0;
      for(let i=0;i<count;i++) {
        const position=candidatePosition(route,item.coordinates,i);
        kms[i]=position.km;
        while(previousCosts&&previousIndex<count&&previousKms[previousIndex]<=position.km) {
          if(previousCosts[previousIndex]<bestCost) {
            bestCost=previousCosts[previousIndex];
            bestIndex=previousIndex;
          }
          previousIndex++;
        }
        costs[i]=(previousCosts?bestCost:0)+position.distance;
        parent[i]=previousCosts?bestIndex:-1;
      }
      previousCosts=costs;
      previousKms=kms;
      parents.push(parent);
    }
    let bestIndex=-1,bestCost=Infinity;
    for(let i=0;i<count;i++) {
      if(previousCosts[i]<bestCost) {
        bestCost=previousCosts[i];
        bestIndex=i;
      }
    }
    if(bestIndex<0)throw new Error('De checkpointvolgorde kan niet op deze route worden bepaald.');
    for(let i=located.length-1;i>=0;i--) {
      matches.set(located[i].index,candidatePosition(route,located[i].coordinates,bestIndex));
      bestIndex=parents[i][bestIndex];
    }
    return matches;
  }

  return Object.freeze({
    distanceBetweenCoordinatesKm,nearestRouteDistanceKm,formatDistanceKm,matchCheckpointPositions
  });
})();
