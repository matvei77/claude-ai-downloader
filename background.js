// Background service worker for Claude Conversation Exporter
// Handles file downloads using Chrome downloads API

console.log('🔧 Claude Exporter background service worker loaded');

// Listen for download requests from content script
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'download') {
    console.log('📥 Download request received:', request.filename);
    console.log('📦 Content size:', request.content.length, 'characters');

    try {
      // Calculate size for logging
      const contentSize = new Blob([request.content]).size;
      const sizeMB = (contentSize / 1024 / 1024).toFixed(2);
      console.log(`📏 Content size: ${sizeMB}MB`);

      // Use Blob URL instead of data URL to avoid size limits
      // Data URLs are limited to ~2MB, Blob URLs have no practical limit
      const blob = new Blob([request.content], { type: 'text/markdown;charset=utf-8' });
      const blobUrl = URL.createObjectURL(blob);

      console.log('🔗 Blob URL created, initiating download...');

      // Trigger download using Chrome downloads API
      chrome.downloads.download({
        url: blobUrl,
        filename: request.filename,
        saveAs: true, // Show save dialog
        conflictAction: 'uniquify' // Auto-rename if file exists
      }, (downloadId) => {
        if (chrome.runtime.lastError) {
          console.error('❌ Download failed:', chrome.runtime.lastError);
          console.error('❌ Error details:', chrome.runtime.lastError.message);
          // Clean up blob URL
          URL.revokeObjectURL(blobUrl);
          sendResponse({ success: false, error: chrome.runtime.lastError.message });
        } else {
          console.log(`✅ Download started with ID: ${downloadId}`);
          console.log(`✅ File: ${request.filename}`);

          // Clean up blob URL after a delay to ensure download starts
          setTimeout(() => {
            URL.revokeObjectURL(blobUrl);
            console.log('🧹 Blob URL cleaned up');
          }, 1000);

          sendResponse({ success: true, downloadId: downloadId });
        }
      });

      // Return true to indicate we'll send response asynchronously
      return true;

    } catch (error) {
      console.error('❌ Error creating download:', error);
      console.error('❌ Stack trace:', error.stack);
      sendResponse({ success: false, error: error.message });
      return true; // Still need to return true for async response
    }
  }

  // Return false for other message types
  return false;
});

// Optional: Listen for download completion to show notification
chrome.downloads.onChanged.addListener((delta) => {
  if (delta.state && delta.state.current === 'complete') {
    console.log('✅ Download completed:', delta.id);
  } else if (delta.state && delta.state.current === 'interrupted') {
    console.error('❌ Download interrupted:', delta.id);
  }
});

// Optional: Handle installation
chrome.runtime.onInstalled.addListener((details) => {
  if (details.reason === 'install') {
    console.log('🎉 Claude Conversation Exporter installed!');
  } else if (details.reason === 'update') {
    console.log('🔄 Claude Conversation Exporter updated!');
  }
});
