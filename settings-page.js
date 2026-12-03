const SettingsPage=(()=>{
  const tabs=[...document.querySelectorAll('[role="tab"]')];
  const tabList=document.querySelector('.settings-tabs');
  const dirty=new Set();
  const busyChecks=new Set();
  let allowUnload=false;
  let revision=0;

  function showTabInList(tab) {
    const left=tab.offsetLeft;
    const right=left+tab.offsetWidth;
    if(left<tabList.scrollLeft)tabList.scrollLeft=left;
    else if(right>tabList.scrollLeft+tabList.clientWidth) {
      tabList.scrollLeft=right-tabList.clientWidth;
    }
  }

  function selectTab(name,focus=false) {
    const selected=tabs.find(tab=>tab.id===`tab-${name}`)||document.querySelector('#tab-schemas');
    for(const tab of tabs) {
      const active=tab===selected;
      tab.setAttribute('aria-selected',String(active));
      tab.tabIndex=active?0:-1;
      document.getElementById(tab.getAttribute('aria-controls')).hidden=!active;
    }
    showTabInList(selected);
    if(focus)selected.focus();
    window.dispatchEvent(new CustomEvent('settings-tab-change',{detail:selected.id.slice(4)}));
  }

  for(const details of document.querySelectorAll('.import-help')) {
    const summary=details.querySelector('summary');
    let pinned=false;
    details.addEventListener('pointerenter',event=>{
      if(event.pointerType==='mouse')details.open=true;
    });
    details.addEventListener('pointerleave',event=>{
      if(event.pointerType==='mouse'&&!pinned)details.open=false;
    });
    summary.addEventListener('click',event=>{
      event.preventDefault();
      pinned=!pinned;
      details.open=pinned;
    });
    details.addEventListener('keydown',event=>{
      if(event.key!=='Escape'||!details.open)return;
      event.preventDefault();
      pinned=false;
      details.open=false;
      summary.focus();
    });
  }

  for(const tab of tabs) {
    tab.addEventListener('click',()=>{location.hash=tab.id.slice(4)});
    tab.addEventListener('keydown',event=>{
      let index=tabs.indexOf(tab);
      if(event.key==='ArrowRight')index=(index+1)%tabs.length;
      else if(event.key==='ArrowLeft')index=(index+tabs.length-1)%tabs.length;
      else if(event.key==='Home')index=0;
      else if(event.key==='End')index=tabs.length-1;
      else return;
      event.preventDefault();
      location.hash=tabs[index].id.slice(4);
      selectTab(tabs[index].id.slice(4),true);
    });
  }
  window.addEventListener('hashchange',()=>selectTab(location.hash.slice(1)));
  window.addEventListener('resize',()=>showTabInList(document.querySelector('[role="tab"][aria-selected="true"]')));
  window.addEventListener('beforeunload',event=>{
    if(!dirty.size||allowUnload)return;
    event.preventDefault();
    event.returnValue='';
  });
  selectTab(location.hash.slice(1));

  return Object.freeze({
    setDirty(name,value) {
      if(value) {
        dirty.add(name);
        revision++;
      }
      else dirty.delete(name);
    },
    hasUnsavedChanges:()=>dirty.size>0,
    registerBusyCheck:check=>busyChecks.add(check),
    isBusy:()=>[...busyChecks].some(check=>check()),
    getRevision:()=>revision,
    allowUnload:confirmedRevision=>{allowUnload=revision===confirmedRevision}
  });
})();
