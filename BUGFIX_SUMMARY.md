# Bug Fix: Conversation Restart Issue

## Problem Description
Extension was causing conversation restarts when exporting long conversations with deep research outputs and large artifacts.

## Root Causes Identified

### 1. Data URL Size Limit (CRITICAL)
**Location:** `background.js:15`
- Used `btoa()` to encode content as base64 data URL
- Data URLs have ~2MB limit in Chrome
- Long conversations easily exceeded this limit
- Failures were silent, causing download to fail while DOM was already manipulated
- Used deprecated `unescape()` function that could corrupt encoding

### 2. Invasive DOM Manipulation
**Location:** `content.js:410-461`
- Clicked edit buttons and simulated keyboard events
- Could trigger Claude's UI to reload/reset conversation state
- Especially problematic when combined with download failures

### 3. Aggressive Scrolling
**Location:** `content.js:595-630`
- Scrolled through all copy buttons with `scrollIntoView()`
- Triggered lazy loading which could reload conversation parts
- Caused Claude's UI to re-render and lose state

### 4. Insufficient Error Handling
- No size validation before processing
- Errors not properly caught and reported
- No user feedback on failures
- DOM left in unstable state on errors

## Implemented Fixes

### Fix 1: Blob URLs Instead of Data URLs ✅
**File:** `background.js`

**Changes:**
- Replaced base64 data URL encoding with Blob URL
- Blob URLs have no practical size limit
- Added proper cleanup with `URL.revokeObjectURL()`
- Added size logging for diagnostics

**Code:**
```javascript
const blob = new Blob([request.content], { type: 'text/markdown;charset=utf-8' });
const blobUrl = URL.createObjectURL(blob);
// ... download logic ...
URL.revokeObjectURL(blobUrl); // Clean up
```

**Impact:** Eliminates the 2MB download failure that was the primary cause of conversation restarts.

### Fix 2: Size Validation & Warnings ✅
**File:** `content.js:835-848`

**Changes:**
- Calculate export size before processing
- Log size information for debugging
- Warn users about large exports (>50MB)
- Show size in success message

**Impact:** Users get visibility into export size and potential issues.

### Fix 3: Less Invasive DOM Extraction ✅
**File:** `content.js:410-461`

**Changes:**
- Try direct text extraction first (no DOM manipulation)
- Only use edit buttons as fallback
- Check element visibility before interaction
- Use gentle scrolling (`block: 'nearest'`)
- Add delays to prevent rapid DOM changes
- Return partial content on errors instead of failing

**Before:**
```javascript
editButton.click(); // Could trigger UI reset
await delay(50);
```

**After:**
```javascript
// Try direct extraction first
const directContent = messageContainer.textContent?.trim();
if (directContent) return directContent;

// Only manipulate DOM if necessary
if (editButton && editButton.offsetParent !== null) {
  // Gentle scroll, check viewport first
  editButton.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  await delay(100); // Longer delay
  editButton.click();
}
```

**Impact:** Dramatically reduces chance of triggering UI resets during extraction.

### Fix 4: Safer Copy Button Handling ✅
**File:** `content.js:595-630`

**Changes:**
- Skip buttons far from viewport (prevents excessive scrolling)
- Make copy button clicking optional (warn instead of error)
- Check element visibility before clicking
- Add error handling per button (continue on failure)
- Increase delays between clicks

**Impact:** Prevents lazy loading triggers and reduces DOM manipulation.

### Fix 5: Comprehensive Error Handling ✅
**Files:** `content.js:803-858`, `content.js:724-766`

**Changes:**
- Wrap each extraction step in try-catch
- Continue export even if some steps fail
- Provide detailed error messages to user
- Keep error messages visible longer (15s)
- Ensure cleanup happens even on errors
- Add detailed console logging

**Impact:** Prevents partial failures from leaving DOM in bad state.

### Fix 6: Increased Delays ✅
**File:** `content.js:39-44`

**Changes:**
```javascript
const DELAYS = {
  hover: 100,   // Was 50ms
  edit: 200,    // Was 150ms
  copy: 150,    // Was 100ms
  artifact: 300 // Was 200ms
};
```

**Impact:** Gives Claude's UI time to settle between operations.

## Testing Methodology

### Test 1: Small Conversation (Baseline)
**Setup:**
- 5-10 messages
- No artifacts or attachments
- Simple text only

**Expected Result:**
- Export completes in <2 seconds
- No conversation restart
- All messages captured
- Download succeeds

### Test 2: Medium Conversation
**Setup:**
- 20-30 messages
- 2-3 code artifacts (<10KB each)
- 1-2 small file attachments

**Expected Result:**
- Export completes in 3-5 seconds
- No conversation restart
- All content captured
- Download succeeds
- Size shown in console and status

### Test 3: Large Conversation (Critical Test)
**Setup:**
- 50+ messages
- Multiple deep research outputs
- Large code artifacts (>10KB each)
- Multiple file attachments
- Total size >5MB

**Expected Result:**
- Export completes in 5-10 seconds
- **NO conversation restart** (critical fix)
- All content captured
- Download succeeds using Blob URL
- Warning shown if >50MB
- Size displayed in status

### Test 4: Very Large Conversation (Edge Case)
**Setup:**
- 100+ messages
- Very large artifacts (>100KB)
- Total size >50MB

**Expected Result:**
- Warning message shown
- Export completes (may take longer)
- No conversation restart
- Download succeeds
- User sees size information

### Test 5: Error Recovery
**Setup:**
- Try export on a page with partial/broken DOM
- Test with network issues

**Expected Result:**
- Graceful error messages
- No browser crashes
- User informed of what failed
- Partial export if possible

## How to Test

1. **Load the extension:**
   ```bash
   # In Chrome: chrome://extensions/
   # Enable Developer mode
   # Click "Load unpacked"
   # Select extension directory
   # Reload extension after changes
   ```

2. **Test on claude.ai:**
   - Open a conversation matching each test scenario
   - Click extension icon
   - Click "Export Conversation"
   - Monitor console (F12) for logs
   - Verify no page reloads occur
   - Confirm download completes
   - Check exported file for completeness

3. **Check console logs:**
   ```
   📏 Total export size: X.XXmb
   ✅ Download started
   🧹 Blob URL cleaned up
   ```

4. **Verify no restarts:**
   - Conversation should stay on same page
   - No page reloads
   - No loss of scroll position
   - No flashing/resetting UI

## Success Criteria

- ✅ No conversation restarts with large exports
- ✅ All content captured correctly
- ✅ Downloads succeed regardless of size
- ✅ User feedback on progress and errors
- ✅ Graceful handling of edge cases
- ✅ No performance degradation

## Files Modified

1. `background.js` - Blob URL implementation
2. `content.js` - Less invasive extraction, error handling, size validation

## Rollback Plan

If issues occur:
```bash
git revert HEAD
```

All changes are backwards compatible. The extension will still work with the old approach if needed, though size limits will return.

## Notes

- The 50MB warning is informational only, not a hard limit
- Blob URLs work in all modern Chrome versions
- Direct DOM extraction is faster and safer than edit button clicking
- Users can check console for detailed extraction logs
- Extension now degrades gracefully on partial failures
