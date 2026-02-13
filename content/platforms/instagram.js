window.InstagramExtractor = (function() {
  'use strict';

  const SELECTORS = {
    commentContainer: 'ul li[role="menuitem"]',
    moreButton: 'button',
    commentText: 'span',
    authorName: 'a',
    timestamp: 'time',
    likeButton: 'button[aria-label*="like"]'
  };

  const DELAYS = {
    buttonClick: () => 500 + Math.random() * 500, // 0.5-1 seconds
    scroll: () => 200 + Math.random() * 200, // 0.2-0.4 seconds
    expansion: () => 800 + Math.random() * 400, // 0.8-1.2 seconds
    backoff: (attempt) => Math.min(500 * Math.pow(1.5, attempt), 4000)
  };

  const MAX_RETRIES = 10;
  const MAX_COMMENTS = 50000;

  function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  function getDelay(type, attempt = 0) {
    const delay = DELAYS[type];
    return typeof delay === 'function' ? delay(attempt) : delay;
  }

  function checkMemoryUsage() {
    if (performance.memory) {
      const usedMB = performance.memory.usedJSHeapSize / 1048576;
      return usedMB < 200;
    }
    return true;
  }

  async function expandAllComments(progressCallback, shouldStopFn) {
    progressCallback(0, 0, 'Expanding Instagram comments...');
    
    let clickCount = 0;
    let retries = 0;

    while (retries < MAX_RETRIES) {
      // Check if user requested stop
      if (shouldStopFn && shouldStopFn()) {
        console.log('🛑 Expansion stopped by user');
        break;
      }
      const currentComments = document.querySelectorAll(SELECTORS.commentContainer).length;
      
      if (currentComments >= MAX_COMMENTS || !checkMemoryUsage()) {
        console.warn('Reached limit');
        break;
      }

      const loadMoreButtons = Array.from(document.querySelectorAll('button'))
        .filter(btn => {
          const text = btn.textContent.toLowerCase();
          return text.includes('more') || 
                 text.includes('load') ||
                 text.includes('נוספות') ||
                 text.includes('view');
        });

      if (loadMoreButtons.length === 0) {
        retries++;
        await sleep(getDelay('expansion'));
        continue;
      }

      for (const btn of loadMoreButtons) {
        try {
          if (!btn.offsetParent) continue;
          
          btn.scrollIntoView({ behavior: 'auto', block: 'center' });
          await sleep(150);
          
          btn.click();
          clickCount++;
          progressCallback(clickCount, currentComments, `${clickCount} buttons | ${currentComments} comments`);
          await sleep(getDelay('buttonClick'));
        } catch (e) {
          console.warn('Failed to click:', e);
        }
      }

      retries = 0;
      window.scrollBy({ top: 300, behavior: 'auto' });
      await sleep(getDelay('scroll'));
    }

    progressCallback(clickCount, null, `Expansion complete`);
  }

  function extractCommentData(element, depth = 0, parentId = null) {
    try {
      const commentId = `ig-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
      
      const authorElement = element.querySelector('a');
      const authorName = authorElement?.textContent.trim() || 'Unknown';
      const authorLink = authorElement?.href || '';

      // Improved text extraction with priority strategies
      let commentText = '';
      const strategies = [
        () => element.querySelector('span[dir="auto"]')?.textContent.trim(),
        () => {
          const spans = Array.from(element.querySelectorAll('span'));
          for (const span of spans) {
            if (!span.querySelector('a') && span.textContent.length > 2) {
              return span.textContent.trim();
            }
          }
          return null;
        },
        () => {
          const spans = Array.from(element.querySelectorAll('span'))
            .sort((a, b) => b.textContent.length - a.textContent.length);
          return spans[0]?.textContent.trim();
        }
      ];

      for (const strategy of strategies) {
        const result = strategy();
        if (result && result.length > 0) {
          commentText = result;
          break;
        }
      }

      const timeElement = element.querySelector('time');
      let timestamp = new Date().toISOString();
      if (timeElement) {
        timestamp = timeElement.getAttribute('datetime') || timestamp;
      }

      const likeButton = element.querySelector('button[aria-label*="like"], button[aria-label*="Like"]');
      const likeText = likeButton?.getAttribute('aria-label') || '0';
      const likeMatch = likeText.match(/\d+/);
      const likes = likeMatch ? parseInt(likeMatch[0], 10) : 0;

      return {
        commentId,
        authorName,
        authorLink,
        commentText,
        timestamp,
        likes,
        parentId,
        depth
      };
    } catch (error) {
      console.error('Error extracting Instagram comment:', error);
      return null;
    }
  }

  function validateComment(comment) {
    return comment &&
           typeof comment.commentText === 'string' &&
           typeof comment.authorName === 'string' &&
           comment.commentText.trim().length > 0 &&
           comment.authorName.trim().length > 0;
  }

  function extractAllComments(progressCallback) {
    const allComments = [];
    const commentElements = document.querySelectorAll(SELECTORS.commentContainer);
    
    progressCallback(0, commentElements.length, 'Extracting Instagram comments...');

    let processed = 0;
    for (const element of commentElements) {
      const commentData = extractCommentData(element, 0, null);
      if (validateComment(commentData)) {
        allComments.push(commentData);
      }
      processed++;
      if (processed % 5 === 0) {
        progressCallback(processed, commentElements.length, 'Extracting...');
      }
    }

    console.log(`Extracted ${allComments.length} valid comments from ${commentElements.length} elements`);
    return allComments;
  }

  async function extract(progressCallback) {
    await expandAllComments(progressCallback);
    await sleep(getDelay('expansion'));
    const comments = extractAllComments(progressCallback);
    return comments;
  }

  return { extract };
})();
