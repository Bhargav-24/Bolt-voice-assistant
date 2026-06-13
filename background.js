// Handle keyboard shortcut command
chrome.commands.onCommand.addListener((command) => {
  if (command === "activate-bolt-overlay") {
    chrome.windows.create({
      url: "bolt.html",
      type: "popup",
      width: 480,
      height: 600,
      focused: true
    });
  }
});

// Handle messages from the popup
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action === "open_url" && message.url) {
    // Open URL in new tab
    chrome.tabs.create({ url: message.url })
      .then(() => {
        sendResponse({ success: true });
      })
      .catch((error) => {
        console.error('Error opening URL:', error);
        sendResponse({ success: false, error: error.message });
      });

    // Return true to indicate we'll send a response asynchronously
    return true;
  }
});

// Initialize default commands on installation
chrome.runtime.onInstalled.addListener((details) => {
  if (details.reason === 'install') {
    console.log('Bolt Voice Assistant installed successfully!');

    // Set up context menu item (optional)
    chrome.contextMenus.create({
      id: "open-bolt",
      title: "Open Bolt Voice Assistant",
      contexts: ["page"]
    });
  }
});

// Handle context menu clicks (optional)
chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId === "open-bolt") {
    chrome.windows.create({
      url: "bolt.html",
      type: "popup",
      width: 480,
      height: 600,
      focused: true
    });
  }
});