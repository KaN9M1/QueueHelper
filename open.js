// One default panel per window, shared across its tabs.
chrome.sidePanel.setPanelBehavior({openPanelOnActionClick:true})
  .catch(error=>console.error('无法启用侧边栏',error))
