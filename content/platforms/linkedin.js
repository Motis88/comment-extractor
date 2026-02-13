window.LinkedInExtractor = (function() {
  'use strict';

  const SELECTORS = {
    commentContainer: '.comments-comment-item',
    moreButton: 'button.comments-comments-list__load-more-comments-button',
    repliesButton: 'button[aria-label*="replies"], button[aria-label*="תשובות"]',
    commentText: '.comments-comment-item__main-content',
    authorName: '.comments-post-meta__name-text',
    authorLink: '.comments-post-meta__profile-link',
    timestamp: '.comments-comment-item__timestamp',
    likeCount: 'button[aria-label*="reactions"], button[aria-label*="תגובות"]'
  };

  const DELAYS = {
    buttonClick: () => 600 + Math.random() * 600, // 0.6-1.2 seconds
    scroll: () => 200 + Math.random() * 200, // 0.2-0.4 seconds
    expansion: () => 900 + Math.random() * 600, // 0.9-1.5 seconds
    backoff: (attempt) => Math.min(500 * Math.pow(1.5, attempt), 5000)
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

  async function clickWithRetry(element, maxAttempts = 2) {
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      try {
        element.scrollIntoView({ behavior: 'auto', block: 'center' });
        await sleep(150);
        
        if (!element.offsetParent) {
          throw new Error('Element not visible');
        }
        
        element.click();
        return true;
      } catch (e) {
        if (attempt === maxAttempts - 1) {
          return false;
        }
        
        try {
          element.dispatchEvent(new MouseEvent('click', { bubbles: true }));
          return true;
        } catch (e2) {
          await sleep(300);
        }
      }
    }
    return false;
  }

  async function expandAllComments(progressCallback, shouldStopFn) {
    progressCallback(0, 0, 'Expanding LinkedIn comments...');
    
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

      window.scrollBy({ top: 400, behavior: 'auto' });
      await sleep(getDelay('scroll'));

      const moreButtons = document.querySelectorAll(SELECTORS.moreButton);
      const replyButtons = document.querySelectorAll(SELECTORS.repliesButton);
      const allButtons = [...moreButtons, ...replyButtons];

      if (allButtons.length === 0) {
        retries++;
        continue;
      }

      let clickedAny = false;
      for (const btn of allButtons) {
        if (!btn.offsetParent) continue;
        
        const clicked = await clickWithRetry(btn);
        if (clicked) {
          clickCount++;
          clickedAny = true;
          progressCallback(clickCount, currentComments, `${clickCount} buttons | ${currentComments} comments`);
          await sleep(getDelay('buttonClick'));
        }
      }

      if (clickedAny) {
        retries = 0;
      } else {
        retries++;
      }
    }

    progressCallback(clickCount, null, 'Expansion complete');
  }

  function extractCommentData(element, depth = 0, parentId = null) {
    try {
      const commentId = `li-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
      
      const authorElement = element.querySelector(SELECTORS.authorLink);
      const authorName = element.querySelector(SELECTORS.authorName)?.textContent.trim() || 'Unknown';
      const authorLink = authorElement?.href || '';

      const textElement = element.querySelector(SELECTORS.commentText);
      const commentText = textElement?.textContent.trim() || '';

      const timestampElement = element.querySelector(SELECTORS.timestamp);
      let timestamp = new Date().toISOString();
      if (timestampElement) {
        const dateStr = timestampElement.textContent.trim();
        try {
          const parsedDate = new Date(dateStr);
          if (!isNaN(parsedDate.getTime())) {
            timestamp = parsedDate.toISOString();
          }
        } catch (e) {
          console.warn('Failed to parse date:', dateStr);
        }
      }

      const likeElement = element.querySelector(SELECTORS.likeCount);
      const likeText = likeElement?.getAttribute('aria-label') || '0';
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
      console.error('Error extracting LinkedIn comment:', error);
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
    
    progressCallback(0, commentElements.length, 'Extracting LinkedIn comments...');

    let processed = 0;
    for (const element of commentElements) {
      const isReply = element.closest('.comments-comment-item__nested-replies-list') !== null;
      const depth = isReply ? 1 : 0;
      const parentId = isReply ? element.closest('.comments-comment-item')?.id || null : null;
      
      const commentData = extractCommentData(element, depth, parentId);
      if (validateComment(commentData)) {
        allComments.push(commentData);
      }
      processed++;
      if (processed % 10 === 0) {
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
