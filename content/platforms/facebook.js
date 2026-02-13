window.FacebookExtractor = (function() {
  'use strict';

  // Selectors (update these if Facebook changes DOM)
  const SELECTORS = {
    commentContainer: '[role="article"]',
    moreCommentsButton: 'div[role="button"]:not([aria-label=""]):not([tabindex="-1"])',
    viewRepliesButton: 'div[role="button"]',
    commentText: '[dir="auto"]',
    authorName: 'a[role="link"] > span',
    authorLink: 'a[role="link"][tabindex="0"]',
    timestamp: 'a[role="link"] > span > span',
    likeCount: '[aria-label*="reaction"]',
    replyIndicator: 'div[role="button"][aria-label*="Reply"]'
  };

  const BUTTON_TEXTS = {
    moreComments: [
      'View more comments', 
      'הצג תגובות נוספות', 
      'View previous comments',
      'הצג תגובות קודמות',
      'more comments',
      'תגובות נוספות',
      'See more comments',
      'ראה עוד תגובות'
    ],
    moreReplies: [
      'View more replies', 
      'הצג תשובות נוספות', 
      'replies', 
      'תשובות',
      'more replies',
      'תשובות נוספות',
      'See more replies',
      'ראה עוד תשובות',
      'View',
      'הצג'
    ]
  };

  const DELAYS = {
    buttonClick: () => 1500 + Math.random() * 800, // 1.5-2.3 seconds random
    scroll: () => 200 + Math.random() * 200, // 0.2-0.4 seconds
    expansion: () => 1000 + Math.random() * 500, // 1-1.5 seconds
    backoff: (attempt) => Math.min(500 * Math.pow(1.5, attempt), 5000)
  };

  const MAX_RETRIES = 50; // Increased for large posts
  const MAX_COMMENTS = 100000; // Increased limit
  const SCROLL_STEP = 500;

  function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  function getDelay(type, attempt = 0) {
    const delay = DELAYS[type];
    return typeof delay === 'function' ? delay(attempt) : delay;
  }

  async function aggressiveScroll() {
    // Fast aggressive scrolling - multiple times
    for (let i = 0; i < 3; i++) {
      window.scrollTo(0, document.documentElement.scrollHeight);
      await sleep(200);
    }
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
          console.warn('Click failed:', e);
          return false;
        }
        
        // Quick fallback to JS click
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

  function checkMemoryUsage() {
    if (performance.memory) {
      const usedMB = performance.memory.usedJSHeapSize / 1048576;
      return usedMB < 200; // 200MB limit - more generous
    }
    return true;
  }

  async function expandAllComments(progressCallback, shouldStopFn) {
    let clickedCount = 0;
    let noNewButtonCount = 0;
    let lastHeight = 0;
    let totalCommentsBefore = 0;
    
    console.log('🔍 Starting Facebook comment expansion with detailed logging...');
    progressCallback(0, 0, 'Expanding comments...');

    while (noNewButtonCount < MAX_RETRIES) {
      // Check if user requested stop
      if (shouldStopFn && shouldStopFn()) {
        console.log('🛑 Expansion stopped by user');
        break;
      }
      // Aggressive fast scrolling
      await aggressiveScroll();
      
      const currentHeight = document.documentElement.scrollHeight;
      const currentComments = document.querySelectorAll('[role="article"]').length;
      
      // Only check max comments limit (removed memory check - caused false stops)
      if (currentComments >= MAX_COMMENTS) {
        console.warn('⚠️ Hit MAX_COMMENTS limit:', MAX_COMMENTS);
        progressCallback(clickedCount, currentComments, `MAX limit: ${currentComments} comments`);
        break;
      }
      
      if (currentHeight !== lastHeight || currentComments !== totalCommentsBefore) {
        noNewButtonCount = 0;
        lastHeight = currentHeight;
        totalCommentsBefore = currentComments;
        console.log(`📊 Found ${currentComments} [role="article"] elements`);
      }

      await sleep(getDelay('scroll'));

      // Find ALL potential buttons with detailed logging
      const allButtons = Array.from(document.querySelectorAll('div[role="button"], span[role="button"]'));
      const visibleButtons = allButtons.filter(b => b.offsetParent);
      
      console.log(`🔎 Scanning ${visibleButtons.length} visible buttons (${allButtons.length} total)`);
      
      let foundButton = false;
      let buttonTexts = [];
      
      for (const btn of visibleButtons) {
        const text = btn.textContent.toLowerCase().trim();
        
        // Log first 20 button texts for debugging
        if (buttonTexts.length < 20 && text.length > 0 && text.length < 100) {
          buttonTexts.push(text.substring(0, 50));
        }
        
        const isMoreComments = BUTTON_TEXTS.moreComments.some(t => text.includes(t.toLowerCase()));
        const isMoreReplies = BUTTON_TEXTS.moreReplies.some(t => text.includes(t.toLowerCase()));
        
        if (isMoreComments || isMoreReplies) {
          const type = isMoreComments ? 'comments' : 'replies';
          console.log(`🎯 Found ${type} button: "${text.substring(0, 40)}..."`);
          
          const clicked = await clickWithRetry(btn);
          
          if (clicked) {
            clickedCount++;
            foundButton = true;
            console.log(`✅ Successfully clicked ${type} button #${clickedCount}`);
            progressCallback(clickedCount, currentComments, `${clickedCount} buttons | ${currentComments} comments`);
            
            await sleep(getDelay('buttonClick'));
            break;
          } else {
            console.log(`❌ Failed to click ${type} button`);
          }
        }
      }

      if (buttonTexts.length > 0 && noNewButtonCount % 5 === 0) {
        console.log('📝 Sample button texts:', buttonTexts.slice(0, 10));
      }

      if (!foundButton) {
        noNewButtonCount++;
        console.log(`⏭️ No matching buttons found (retry ${noNewButtonCount}/${MAX_RETRIES})`);
      } else {
        noNewButtonCount = 0;
      }

      await sleep(getDelay('expansion'));
    }

    const finalCount = document.querySelectorAll('[role="article"]').length;
    console.log(`🏁 Expansion complete: ${clickedCount} buttons clicked, ${finalCount} [role="article"] found`);
    
    if (finalCount < 30) {
      console.warn(`⚠️ Warning: Only found ${finalCount} [role="article"] elements!`);
      console.warn(`💡 TIP: Try scrolling down manually first to load more comments, then run the extractor again.`);
    }
    
    progressCallback(clickedCount, finalCount, `Complete: ${finalCount} comments`);
  }

  function extractCommentData(element, depth = 0, parentId = null) {
    try {
      const commentId = element.getAttribute('aria-labelledby') || 
                       `fb-${Date.now()}-${Math.random().toString(36)}`;
      
      const authorElement = element.querySelector(SELECTORS.authorLink);
      const authorName = authorElement?.textContent.trim() || 'Unknown';
      const authorLink = authorElement?.href || '';

      const textElements = element.querySelectorAll(SELECTORS.commentText);
      let commentText = '';
      for (const el of textElements) {
        if (el.closest('[role="article"]') === element) {
          commentText += el.textContent.trim() + ' ';
        }
      }
      commentText = commentText.trim();

      const timestampElement = element.querySelector(SELECTORS.timestamp);
      let timestamp = new Date().toISOString();
      if (timestampElement) {
        const dateStr = timestampElement.getAttribute('title') || 
                       timestampElement.textContent;
        try {
          timestamp = new Date(dateStr).toISOString();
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
      console.error('Error extracting comment:', error);
      return null;
    }
  }

  function findNestedComments(parentElement) {
    const nested = [];
    const childArticles = parentElement.querySelectorAll('[role="article"]');
    
    for (const child of childArticles) {
      if (child.parentElement.closest('[role="article"]') === parentElement) {
        nested.push(child);
      }
    }
    
    return nested;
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
    const processedElements = new Set();
    
    console.log('🔍 Starting comment extraction...');
    
    // Simple approach: use the whole document!
    // Facebook's structure is complex, so we'll search everywhere
    const commentsContainer = document.body;
    console.log('✅ Using document.body as container (best for Facebook)');
    
    const commentElements = commentsContainer.querySelectorAll(SELECTORS.commentContainer);
    console.log(`📦 Found ${commentElements.length} [role="article"] elements total`);
    
    progressCallback(0, commentElements.length, 'Extracting comment data...');

    function processComment(element, depth = 0, parentId = null) {
      if (processedElements.has(element)) return;
      processedElements.add(element);
      
      const commentData = extractCommentData(element, depth, parentId);
      if (validateComment(commentData)) {
        allComments.push(commentData);
        
        const nestedComments = findNestedComments(element);
        for (const nested of nestedComments) {
          processComment(nested, depth + 1, commentData.commentId);
        }
      } else {
        invalidComments++;
        if (invalidComments <= 3) {
          console.warn(`❌ Invalid comment #${invalidComments}:`, {
            text: commentData?.commentText?.substring(0, 50),
            author: commentData?.authorName,
            hasText: !!commentData?.commentText,
            hasAuthor: !!commentData?.authorName
          });
        }
      }
    }

    let processed = 0;
    let topLevel = 0;
    let invalidComments = 0;
    
    for (const element of commentElements) {
      const parent = element.parentElement.closest('[role="article"]');
      if (!parent) {
        topLevel++;
        processComment(element, 0, null);
      }
      processed++;
      
      if (processed % 50 === 0) {
        progressCallback(processed, commentElements.length, 'Extracting...');
        console.log(`📊 Progress: ${processed}/${commentElements.length}, Valid: ${allComments.length}, Invalid: ${invalidComments}`);
      }
    }

    const validCount = allComments.length;
    const totalCount = commentElements.length;
    console.log(`🏁 Extraction complete:`);
    console.log(`   - Total [role="article"]: ${totalCount}`);
    console.log(`   - Top-level comments: ${topLevel}`);
    console.log(`   - Valid comments extracted: ${validCount}`);
    console.log(`   - Invalid/skipped: ${invalidComments}`);
    console.log(`   - Success rate: ${totalCount > 0 ? ((validCount/totalCount)*100).toFixed(1) : 0}%`);
    
    if (validCount === 0 && totalCount > 0) {
      console.error(`❌ Found ${totalCount} [role="article"] but extracted 0 comments!`);
      console.error(`This might be a Facebook DOM structure change. Checking first element...`);
      if (commentElements.length > 0) {
        const firstElement = commentElements[0];
        console.log(`Sample element text:`, firstElement.textContent.substring(0, 100));
        console.log(`Sample element HTML:`, firstElement.outerHTML.substring(0, 200));
      }
    }
    
    return allComments;
  }

  async function extract(progressCallback, shouldStopFn) {
    await expandAllComments(progressCallback, shouldStopFn);
    await sleep(getDelay('expansion'));
    const comments = extractAllComments(progressCallback);
    return comments;
  }

  return { extract };
})();
