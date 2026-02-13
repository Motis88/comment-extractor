(async function() {
  'use strict';

  let currentComments = [];
  let isExtracting = false;

  // Elements
  const extractBtn = document.getElementById('extract-btn');
  const stopBtn = document.getElementById('stop-btn');
  const clearBtn = document.getElementById('clear-btn');
  const exportCsvBtn = document.getElementById('export-csv-btn');
  const exportXlsxBtn = document.getElementById('export-xlsx-btn');
  const progressSection = document.getElementById('progress-section');
  const progressFill = document.getElementById('progress-fill');
  const progressText = document.getElementById('progress-text');
  const resultsSection = document.getElementById('results-section');
  const resultsCount = document.getElementById('results-count');
  const extractionDate = document.getElementById('extraction-date');
  const previewTbody = document.getElementById('preview-tbody');
  const errorSection = document.getElementById('error-section');
  const errorMessage = document.getElementById('error-message');
  const platformInfo = document.getElementById('platform-info');

  // Check platform
  async function checkPlatform() {
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      const response = await chrome.tabs.sendMessage(tab.id, { type: 'GET_PLATFORM' });
      
      if (response && response.platform) {
        platformInfo.textContent = `Platform: ${response.platform.toUpperCase()}`;
        extractBtn.disabled = false;
      } else {
        platformInfo.textContent = 'Unsupported platform';
        extractBtn.disabled = true;
      }
    } catch (error) {
      platformInfo.textContent = 'Unable to detect platform';
      extractBtn.disabled = true;
    }
  }

  // Load saved data
  async function loadSavedData() {
    const data = await chrome.storage.local.get(['comments', 'extractionDate']);
    if (data.comments && data.comments.length > 0) {
      currentComments = data.comments;
      displayResults(data.comments, data.extractionDate);
    }
  }

  // Show error
  function showError(message) {
    errorMessage.textContent = message;
    errorSection.style.display = 'block';
    progressSection.style.display = 'none';
    extractBtn.style.display = 'inline-block';
    stopBtn.style.display = 'none';
    extractBtn.disabled = false;
    stopBtn.disabled = false;
  }

  // Hide error
  function hideError() {
    errorSection.style.display = 'none';
  }

  // Update progress
  function updateProgress(current, total, status) {
    const percentage = total > 0 ? Math.round((current / total) * 100) : 0;
    progressFill.style.width = `${percentage}%`;
    progressText.textContent = status || `${current} / ${total}`;
  }

  // Display results
  function displayResults(comments, date) {
    currentComments = comments;
    
    // Reset buttons
    extractBtn.style.display = 'inline-block';
    stopBtn.style.display = 'none';
    extractBtn.disabled = false;
    stopBtn.disabled = false;
    
    resultsCount.textContent = `${comments.length} comments`;
    extractionDate.textContent = date ? new Date(date).toLocaleString() : '';
    
    previewTbody.innerHTML = '';
    const displayLimit = Math.min(comments.length, 50);
    
    for (let i = 0; i < displayLimit; i++) {
      const comment = comments[i];
      const row = document.createElement('tr');
      
      const isRTL = /[\u0590-\u05FF\u0600-\u06FF]/.test(comment.commentText);
      if (isRTL) {
        row.setAttribute('dir', 'rtl');
      }
      
      row.innerHTML = `
        <td>${escapeHtml(comment.authorName)}</td>
        <td title="${escapeHtml(comment.commentText)}">${escapeHtml(truncate(comment.commentText, 50))}</td>
        <td>${formatDate(comment.timestamp)}</td>
        <td>${comment.likes}</td>
        <td>${comment.depth}</td>
      `;
      
      previewTbody.appendChild(row);
    }
    
    if (comments.length > displayLimit) {
      const row = document.createElement('tr');
      row.innerHTML = `<td colspan="5" style="text-align: center; color: #5f6368; font-style: italic;">
        Showing ${displayLimit} of ${comments.length} comments
      </td>`;
      previewTbody.appendChild(row);
    }
    
    resultsSection.style.display = 'block';
    clearBtn.disabled = false;
    progressSection.style.display = 'none';
  }

  // Helper functions
  function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }

  function truncate(text, maxLength) {
    return text.length > maxLength ? text.substring(0, maxLength) + '...' : text;
  }

  function formatDate(isoString) {
    try {
      const date = new Date(isoString);
      return date.toLocaleDateString() + ' ' + date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    } catch (e) {
      return isoString;
    }
  }

  // Reset buttons to initial state
  function resetButtons() {
    isExtracting = false;
    extractBtn.style.display = 'inline-block';
    stopBtn.style.display = 'none';
    extractBtn.disabled = false;
    stopBtn.disabled = false;
  }

  // Extract button click
  extractBtn.addEventListener('click', async () => {
    hideError();
    extractBtn.style.display = 'none';
    stopBtn.style.display = 'block';
    progressSection.style.display = 'block';
    resultsSection.style.display = 'none';
    updateProgress(0, 0, 'Starting extraction...');

    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      await chrome.tabs.sendMessage(tab.id, { type: 'START_EXTRACTION' });
    } catch (error) {
      showError('Failed to start extraction: ' + error.message);
      extractBtn.style.display = 'block';
      stopBtn.style.display = 'none';
    }
  });

  // Stop button click
  stopBtn.addEventListener('click', async () => {
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      await chrome.tabs.sendMessage(tab.id, { type: 'STOP_EXTRACTION' });
      stopBtn.disabled = true;
      updateProgress(0, 0, 'Stopping extraction...');
    } catch (error) {
      console.error('Failed to stop extraction:', error);
    }
  });

  // Clear button click
  clearBtn.addEventListener('click', async () => {
    if (confirm('Clear all extracted data?')) {
      await chrome.storage.local.remove(['comments', 'extractionDate']);
      currentComments = [];
      resultsSection.style.display = 'none';
      clearBtn.disabled = true;
      hideError();
    }
  });

  // Export CSV
  exportCsvBtn.addEventListener('click', () => {
    if (currentComments.length === 0) return;
    window.CommentExporter.exportCSV(currentComments);
  });

  // Export XLSX
  exportXlsxBtn.addEventListener('click', () => {
    if (currentComments.length === 0) return;
    window.CommentExporter.exportXLSX(currentComments);
  });

  // Listen for messages from content script
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.type === 'EXTRACTION_PROGRESS') {
      updateProgress(message.data.current, message.data.total, message.data.status);
    } else if (message.type === 'EXTRACTION_COMPLETE') {
      displayResults(message.data, new Date().toISOString());
    } else if (message.type === 'EXTRACTION_STOPPED') {
      // Handle stop - save partial results if available
      if (message.data && message.data.length > 0) {
        displayResults(message.data, new Date().toISOString());
        // Show info message instead of error
        const infoMsg = document.createElement('div');
        infoMsg.style.cssText = 'padding: 12px; background: #e8f0fe; color: #1967d2; border-radius: 4px; font-size: 13px; margin: 20px; border-left: 4px solid #1967d2;';
        infoMsg.textContent = `⏹ Extraction stopped. Saved ${message.data.length} comments.`;
        document.getElementById('app').insertBefore(infoMsg, resultsSection);
        setTimeout(() => infoMsg.remove(), 5000);
      } else {
        resetButtons();
        progressSection.style.display = 'none';
        showError('⏹ Extraction stopped. No comments were collected.');
      }
    } else if (message.type === 'EXTRACTION_ERROR') {
      showError(message.error);
    }
  });

  // Initialize
  checkPlatform();
  loadSavedData();
})();
