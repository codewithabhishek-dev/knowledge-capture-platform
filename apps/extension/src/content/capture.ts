chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === "READ_SELECTION") {
    sendResponse({ text: window.getSelection()?.toString().trim() ?? "" });
  }
});
