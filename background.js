// Service Worker for message routing
const MAX_STORAGE_SIZE = 20 * 1024 * 1024; // 20MB limit - increased

function validateComment(comment) {
  return comment &&
         typeof comment.commentText === 'string' &&
         typeof comment.authorName === 'string' &&
         comment.commentText.trim().length > 0 &&
         comment.authorName.trim().length > 0;
}

function estimateSize(data) {
  return JSON.stringify(data).length;
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === 'EXTRACTION_PROGRESS') {
    // Broadcast progress to popup
    chrome.runtime.sendMessage(message).catch(() => {
      // Popup might be closed, ignore error
    });
  } else if (message.type === 'EXTRACTION_COMPLETE') {
    // Validate and store data
    const validComments = message.data.filter(validateComment);
    
    if (validComments.length !== message.data.length) {
      console.warn(`Background: Filtered ${message.data.length - validComments.length} invalid comments`);
    }

    // Check storage size
    const dataSize = estimateSize(validComments);
    if (dataSize > MAX_STORAGE_SIZE) {
      console.error('Data too large for storage, truncating...');
      const maxComments = Math.floor(validComments.length * (MAX_STORAGE_SIZE / dataSize));
      validComments.splice(maxComments);
    }

    chrome.storage.local.set({ 
      comments: validComments,
      extractionDate: new Date().toISOString(),
      stats: {
        total: message.data.length,
        valid: validComments.length,
        filtered: message.data.length - validComments.length,
        platform: message.platform || 'unknown'
      }
    }).then(() => {
      console.log(`Stored ${validComments.length} comments (${(dataSize / 1024).toFixed(2)} KB)`);
      chrome.runtime.sendMessage({
        type: 'EXTRACTION_COMPLETE',
        data: validComments
      }).catch(() => {});
    }).catch((error) => {
      console.error('Storage error:', error);
      chrome.runtime.sendMessage({
        type: 'EXTRACTION_ERROR',
        error: 'Failed to save data: ' + error.message
      }).catch(() => {});
    });
  } else if (message.type === 'EXTRACTION_ERROR') {
    chrome.runtime.sendMessage(message).catch(() => {});
  }
  return true;
});

// Handle extension icon click
chrome.action.onClicked.addListener((tab) => {
  chrome.scripting.executeScript({
    target: { tabId: tab.id },
    function: () => {
      window.postMessage({ type: 'START_EXTRACTION' }, '*');
    }
  });
});
