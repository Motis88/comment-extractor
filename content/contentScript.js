(function() {
  'use strict';

  let isExtracting = false;
  let shouldStop = false;
  let platform = null;

  // Detect platform
  function detectPlatform() {
    const hostname = window.location.hostname;
    const href = window.location.href;
    
    console.log('Detecting platform:', hostname, href);
    
    if (hostname.includes('facebook.com') || hostname.includes('fb.com')) {
      console.log('Platform detected: Facebook');
      return 'facebook';
    }
    if (hostname.includes('instagram.com')) {
      console.log('Platform detected: Instagram');
      return 'instagram';
    }
    if (hostname.includes('linkedin.com')) {
      console.log('Platform detected: LinkedIn');
      return 'linkedin';
    }
    
    console.warn('Platform not detected:', hostname);
    return null;
  }

  // Send progress update
  function sendProgress(current, total, status) {
    chrome.runtime.sendMessage({
      type: 'EXTRACTION_PROGRESS',
      data: { current, total, status }
    });
    updateOnPageIndicator(current, total, status);
  }

  // Create on-page progress indicator
  function createOnPageIndicator() {
    let indicator = document.getElementById('comment-extractor-progress');
    if (!indicator) {
      indicator = document.createElement('div');
      indicator.id = 'comment-extractor-progress';
      indicator.style.cssText = `
        position: fixed;
        top: 20px;
        right: 20px;
        background: linear-gradient(135deg, #1a73e8 0%, #0d47a1 100%);
        color: white;
        padding: 16px 24px;
        border-radius: 12px;
        box-shadow: 0 4px 20px rgba(0,0,0,0.3);
        z-index: 999999;
        font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
        font-size: 14px;
        font-weight: 500;
        min-width: 280px;
        direction: ltr;
      `;
      document.body.appendChild(indicator);
    }
    return indicator;
  }

  // Update on-page indicator
  function updateOnPageIndicator(current, total, status) {
    const indicator = createOnPageIndicator();
    const percentage = total > 0 ? Math.round((current / total) * 100) : 0;
    
    indicator.innerHTML = `
      <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
        <div style="font-size: 16px; font-weight: 600;">
          🔄 Extracting Comments...
        </div>
        <button id="stop-extraction-btn" style="
          background: rgba(255,255,255,0.2);
          border: 1px solid rgba(255,255,255,0.4);
          color: white;
          padding: 4px 12px;
          border-radius: 6px;
          cursor: pointer;
          font-size: 12px;
          font-weight: 600;
          transition: all 0.2s;
        " onmouseover="this.style.background='rgba(255,255,255,0.3)'" onmouseout="this.style.background='rgba(255,255,255,0.2)'">
          ⏹ Stop
        </button>
      </div>
      <div style="margin-bottom: 8px; font-size: 13px; opacity: 0.95;">
        ${status || `${current} / ${total}`}
      </div>
      ${total > 0 ? `
        <div style="background: rgba(255,255,255,0.2); height: 6px; border-radius: 3px; overflow: hidden;">
          <div style="background: white; height: 100%; width: ${percentage}%; transition: width 0.3s;"></div>
        </div>
      ` : ''}
    `;
    
    // Add click event to stop button
    const stopBtn = indicator.querySelector('#stop-extraction-btn');
    if (stopBtn) {
      stopBtn.onclick = (e) => {
        e.preventDefault();
        e.stopPropagation();
        shouldStop = true;
        stopBtn.disabled = true;
        stopBtn.style.opacity = '0.5';
        stopBtn.style.cursor = 'not-allowed';
        stopBtn.textContent = '⏹ Stopping...';
        console.log('🛑 Stop requested from on-page indicator');
      };
    }
  }

  // Remove on-page indicator
  function removeOnPageIndicator() {
    const indicator = document.getElementById('comment-extractor-progress');
    if (indicator) {
      indicator.style.background = 'linear-gradient(135deg, #34a853 0%, #1e7e34 100%)';
      indicator.innerHTML = `
        <div style="font-size: 16px; font-weight: 600;">
          ✅ Extraction Complete!
        </div>
      `;
      setTimeout(() => {
        indicator.remove();
      }, 3000);
    }
  }

  // Send completion
  function sendComplete(comments) {
    // Validate comments before sending
    const validComments = comments.filter(comment => 
      comment &&
      typeof comment.commentText === 'string' &&
      typeof comment.authorName === 'string' &&
      comment.commentText.trim().length > 0 &&
      comment.authorName.trim().length > 0
    );

    if (validComments.length !== comments.length) {
      console.warn(`Filtered ${comments.length - validComments.length} invalid comments`);
    }

    chrome.runtime.sendMessage({
      type: 'EXTRACTION_COMPLETE',
      data: validComments,
      stats: {
        total: comments.length,
        valid: validComments.length,
        filtered: comments.length - validComments.length
      }
    });
    removeOnPageIndicator();
  }

  // Send error
  function sendError(error) {
    chrome.runtime.sendMessage({
      type: 'EXTRACTION_ERROR',
      error: error.message || 'Unknown error'
    });
    showOnPageError(error.message);
  }

  // Show error on page
  function showOnPageError(message) {
    const indicator = document.getElementById('comment-extractor-progress');
    if (indicator) {
      indicator.style.background = 'linear-gradient(135deg, #d93025 0%, #b71c1c 100%)';
      indicator.innerHTML = `
        <div style="font-size: 16px; font-weight: 600;">
          ❌ Error
        </div>
        <div style="font-size: 13px; margin-top: 8px;">
          ${message}
        </div>
      `;
      setTimeout(() => {
        indicator.remove();
      }, 5000);
    }
  }

  // Main extraction function
  async function extractComments() {
    if (isExtracting) {
      sendError(new Error('Extraction already in progress'));
      return;
    }

    isExtracting = true;
    shouldStop = false;
    platform = detectPlatform();

    if (!platform) {
      sendError(new Error('Unsupported platform. Please navigate to a Facebook, Instagram, or LinkedIn post.'));
      isExtracting = false;
      return;
    }

    try {
      sendProgress(0, 0, 'Initializing extraction...');

      let extractor;
      switch (platform) {
        case 'facebook':
          extractor = window.FacebookExtractor;
          break;
        case 'instagram':
          extractor = window.InstagramExtractor;
          break;
        case 'linkedin':
          extractor = window.LinkedInExtractor;
          break;
      }

      if (!extractor) {
        throw new Error(`Platform extractor for ${platform} not loaded. Please refresh the page and try again.`);
      }

      console.log(`Starting ${platform} extraction...`);
      const comments = await extractor.extract(sendProgress, () => shouldStop);
      
      if (shouldStop) {
        console.log(`🛑 Extraction stopped by user: ${comments.length} comments collected`);
        
        // Save partial results if any exist
        if (comments && comments.length > 0) {
          const validComments = comments.filter(comment => 
            comment &&
            typeof comment.commentText === 'string' &&
            typeof comment.authorName === 'string' &&
            comment.commentText.trim().length > 0 &&
            comment.authorName.trim().length > 0
          );
          
          chrome.storage.local.set({ 
            comments: validComments,
            extractionDate: new Date().toISOString()
          });
          
          chrome.runtime.sendMessage({
            type: 'EXTRACTION_STOPPED',
            data: validComments
          });
        } else {
          chrome.runtime.sendMessage({
            type: 'EXTRACTION_STOPPED',
            data: []
          });
        }
        
        removeOnPageIndicator();
        isExtracting = false;
        return;
      }
      
      if (!comments || comments.length === 0) {
        throw new Error('No comments found. Make sure you are on a post with comments.');
      }

      console.log(`Extraction successful: ${comments.length} comments`);
      sendComplete(comments);
    } catch (error) {
      console.error('Extraction error:', error);
      sendError(error);
    } finally {
      isExtracting = false;
    }
  }

  // Listen for messages from popup
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.type === 'START_EXTRACTION') {
      extractComments();
      sendResponse({ started: true });
    } else if (message.type === 'STOP_EXTRACTION') {
      console.log('🛑 Stop signal received');
      shouldStop = true;
      sendResponse({ stopped: true });
    } else if (message.type === 'GET_PLATFORM') {
      sendResponse({ platform: detectPlatform() });
    }
    return true;
  });

  // Listen for postMessage (for icon click)
  window.addEventListener('message', (event) => {
    if (event.data.type === 'START_EXTRACTION') {
      extractComments();
    }
  });
})();
