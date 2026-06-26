/**
 * NuvAi - Complete Chatbot Application Core Logic
 * Powered by NuvAi via Ollama Cloud
 * No dependencies, vanilla JS.
 */

(function () {
  'use strict';

  // ==========================================================================
  // 1. Constants and State
  // ==========================================================================
  const CHAT_ENDPOINT = '/api/chat';

  const SYSTEM_PROMPT = {
    role: 'system',
    content: 'You are a helpful, knowledgeable, and friendly AI assistant. Give clear, concise, and accurate responses. Use markdown formatting when appropriate. When writing code, always use fenced code blocks with the language identifier.'
  };

  // Application state
  let conversations = [];
  let activeConvoId = null;
  let isStreaming = false;

  // Cache DOM elements
  const appContainer = document.getElementById('app-container');
  const sidebar = document.getElementById('sidebar');
  const sidebarOverlay = document.getElementById('sidebar-overlay');
  const hamburgerBtn = document.getElementById('hamburger-btn');
  const newChatBtn = document.getElementById('new-chat-btn');
  const conversationList = document.getElementById('conversation-list');
  const topNavbar = document.getElementById('top-navbar');
  const convoTitle = document.getElementById('convo-title');
  const tokenBadge = document.getElementById('token-badge');
  const exportBtn = document.getElementById('export-btn');
  const messagesContainer = document.getElementById('messages-container');
  const welcomeScreen = document.getElementById('welcome-screen');
  const themeToggleBtn = document.getElementById('theme-toggle-btn');
  const themeIcon = document.getElementById('theme-icon');
  const clearHistoryBtn = document.getElementById('clear-history-btn');
  const chatInput = document.getElementById('chat-input');
  const charCounter = document.getElementById('char-counter');
  const sendBtn = document.getElementById('send-btn');
  const chatArea = document.getElementById('chat-area');
  const convoSearchInput = document.getElementById('convo-search-input');
  const clearSearchBtn = document.getElementById('clear-search-btn');

  // ==========================================================================
  // 2. Initialization
  // ==========================================================================
  function init() {
    loadTheme();
    loadConversations();
    setupEventListeners();
    renderConversationList();
    
    if (activeConvoId) {
      loadConversation(activeConvoId);
    } else {
      showWelcome();
    }
    
    adjustTextareaHeight();
    updateSendButtonState();
  }

  // ==========================================================================
  // 3. Theme Management
  // ==========================================================================
  function loadTheme() {
    let savedTheme = localStorage.getItem('nexusai_theme');
    
    // Fallback to system preference
    if (!savedTheme) {
      const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
      savedTheme = prefersDark ? 'dark' : 'light';
    }
    
    setTheme(savedTheme);
  }

  function setTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('nexusai_theme', theme);
    updateThemeIcon(theme);
  }

  function toggleTheme() {
    const currentTheme = document.documentElement.getAttribute('data-theme') || 'light';
    const newTheme = currentTheme === 'dark' ? 'light' : 'dark';
    setTheme(newTheme);
  }

  function updateThemeIcon(theme) {
    if (theme === 'dark') {
      // Sun SVG
      themeIcon.innerHTML = `<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/>`;
      themeToggleBtn.setAttribute('aria-label', 'Switch to light theme');
    } else {
      // Moon SVG
      themeIcon.innerHTML = `<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>`;
      themeToggleBtn.setAttribute('aria-label', 'Switch to dark theme');
    }
  }

  // ==========================================================================
  // 4. LocalStorage & Conversation Logic
  // ==========================================================================
  function loadConversations() {
    const stored = localStorage.getItem('nexusai_convos');
    if (stored) {
      try {
        conversations = JSON.parse(stored);
      } catch (e) {
        console.error('Error parsing stored conversations:', e);
        conversations = [];
      }
    }
    activeConvoId = localStorage.getItem('nexusai_active_id');
  }

  function saveConversations() {
    localStorage.setItem('nexusai_convos', JSON.stringify(conversations));
    if (activeConvoId) {
      localStorage.setItem('nexusai_active_id', activeConvoId);
    } else {
      localStorage.removeItem('nexusai_active_id');
    }
  }

  function createNewConversation() {
    const newConvo = {
      id: generateUUID(),
      title: 'New Conversation',
      createdAt: new Date().toISOString(),
      messages: []
    };
    
    conversations.unshift(newConvo);
    activeConvoId = newConvo.id;
    saveConversations();
    
    renderConversationList();
    loadConversation(newConvo.id);
    closeSidebarOnMobile();
  }

  function deleteConversation(id, event) {
    if (event) {
      event.stopPropagation();
    }
    
    conversations = conversations.filter(c => c.id !== id);
    
    if (activeConvoId === id) {
      if (conversations.length > 0) {
        activeConvoId = conversations[0].id;
      } else {
        activeConvoId = null;
      }
    }
    
    saveConversations();
    renderConversationList();
    
    if (activeConvoId) {
      loadConversation(activeConvoId);
    } else {
      showWelcome();
    }
  }

  function clearAllHistory() {
    if (confirm('Are you sure you want to clear all conversation history? This cannot be undone.')) {
      conversations = [];
      activeConvoId = null;
      saveConversations();
      renderConversationList();
      showWelcome();
      closeSidebarOnMobile();
    }
  }

  function getActiveConvo() {
    return conversations.find(c => c.id === activeConvoId);
  }

  function loadConversation(id) {
    activeConvoId = id;
    saveConversations();
    
    // Update list active status
    const items = conversationList.querySelectorAll('.convo-item');
    items.forEach(item => {
      if (item.getAttribute('data-id') === id) {
        item.classList.add('active');
      } else {
        item.classList.remove('active');
      }
    });

    const convo = getActiveConvo();
    if (!convo) {
      showWelcome();
      return;
    }

    // Set title
    convoTitle.textContent = convo.title || 'New Conversation';

    // Clear messages and render thread
    clearMessagesContainer();
    
    if (convo.messages.length === 0) {
      showWelcome();
    } else {
      hideWelcome();
      
      // Render existing messages
      const threadDiv = document.createElement('div');
      threadDiv.className = 'messages-thread';
      messagesContainer.appendChild(threadDiv);

      convo.messages.forEach((msg, idx) => {
        if (msg.role === 'user') {
          renderUserBubble(threadDiv, msg.content, msg.timestamp);
        } else if (msg.role === 'assistant') {
          renderAIBubble(threadDiv, msg.content, msg.timestamp, idx);
        }
      });
      
      scrollToBottom();
    }

    updateTokenBadge();
    closeSidebarOnMobile();
  }

  function showWelcome() {
    welcomeScreen.style.display = 'flex';
    convoTitle.textContent = 'New Conversation';
    clearMessagesContainer();
    updateTokenBadge();
  }

  function hideWelcome() {
    welcomeScreen.style.display = 'none';
  }

  function clearMessagesContainer() {
    // Keep welcome screen in DOM but remove previous threads
    const threads = messagesContainer.querySelectorAll('.messages-thread');
    threads.forEach(t => t.remove());
  }

  function updateTokenBadge() {
    const convo = getActiveConvo();
    if (!convo || convo.messages.length === 0) {
      tokenBadge.textContent = '0 tokens';
      return;
    }

    // Rough token estimator (standard heuristic: chars / 3.5)
    let totalChars = 0;
    convo.messages.forEach(m => {
      totalChars += m.content.length;
    });
    const tokens = Math.round(totalChars / 3.5);
    tokenBadge.textContent = `${tokens.toLocaleString()} tokens`;
  }

  // ==========================================================================
  // 5. Render Helpers
  // ==========================================================================
  function renderConversationList() {
    conversationList.innerHTML = '';
    
    const query = convoSearchInput ? convoSearchInput.value.trim().toLowerCase() : '';

    const filteredConversations = conversations.filter(convo => {
      if (!query) return true;
      // Search in title
      const titleMatch = (convo.title || '').toLowerCase().includes(query);
      if (titleMatch) return true;
      // Search in message content
      const messagesMatch = convo.messages && convo.messages.some(msg => 
        (msg.content || '').toLowerCase().includes(query)
      );
      return messagesMatch;
    });

    if (filteredConversations.length === 0) {
      const emptyState = document.createElement('div');
      emptyState.style.padding = '12px';
      emptyState.style.fontSize = '12px';
      emptyState.style.textAlign = 'center';
      emptyState.style.color = 'var(--text-secondary)';
      emptyState.textContent = query ? 'No matching chats found' : 'No conversations yet';
      conversationList.appendChild(emptyState);
      return;
    }

    filteredConversations.forEach(convo => {
      const item = document.createElement('div');
      item.className = 'convo-item';
      if (convo.id === activeConvoId) {
        item.classList.add('active');
      }
      item.setAttribute('data-id', convo.id);
      
      const left = document.createElement('div');
      left.className = 'convo-item-left';
      
      // Small chat bubble icon
      left.innerHTML = `
        <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="color:var(--text-secondary); flex-shrink:0;">
          <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
        </svg>
      `;
      
      const titleSpan = document.createElement('span');
      titleSpan.className = 'convo-title-text';
      titleSpan.textContent = convo.title || 'New Conversation';
      left.appendChild(titleSpan);
      
      const deleteBtn = document.createElement('button');
      deleteBtn.className = 'convo-item-delete-btn';
      deleteBtn.setAttribute('aria-label', `Delete conversation ${convo.title}`);
      deleteBtn.innerHTML = `
        <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M3 6h18M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2M10 11v6M14 11v6"/>
        </svg>
      `;
      
      item.appendChild(left);
      item.appendChild(deleteBtn);
      
      // Events
      item.addEventListener('click', () => loadConversation(convo.id));
      deleteBtn.addEventListener('click', (e) => deleteConversation(convo.id, e));
      
      conversationList.appendChild(item);
    });
  }

  function getOrCreateThread() {
    let thread = messagesContainer.querySelector('.messages-thread');
    if (!thread) {
      thread = document.createElement('div');
      thread.className = 'messages-thread';
      messagesContainer.appendChild(thread);
    }
    return thread;
  }

  function renderUserBubble(parent, content, timestamp) {
    const row = document.createElement('div');
    row.className = 'message-row user';
    
    const bubble = document.createElement('div');
    bubble.className = 'message-bubble-user';
    bubble.textContent = content;
    
    const timeDiv = document.createElement('div');
    timeDiv.className = 'message-timestamp';
    timeDiv.textContent = formatTime(timestamp);
    
    row.appendChild(bubble);
    row.appendChild(timeDiv);
    parent.appendChild(row);
  }

  function renderAIBubble(parent, markdown, timestamp, index) {
    const row = document.createElement('div');
    row.className = 'message-row ai';
    
    const wrapper = document.createElement('div');
    wrapper.className = 'ai-message-wrapper';
    
    const avatar = document.createElement('div');
    avatar.className = 'ai-avatar';
    avatar.textContent = 'AI';
    
    const bubble = document.createElement('div');
    bubble.className = 'message-bubble-ai markdown-body';
    bubble.innerHTML = renderMarkdown(markdown);
    
    wrapper.appendChild(avatar);
    wrapper.appendChild(bubble);
    row.appendChild(wrapper);

    // Action row
    const actions = document.createElement('div');
    actions.className = 'ai-action-row';
    
    // Copy Action Button
    const copyBtn = document.createElement('button');
    copyBtn.className = 'action-btn';
    copyBtn.setAttribute('aria-label', 'Copy to clipboard');
    copyBtn.innerHTML = `
      <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>
        <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>
      </svg>
    `;
    copyBtn.addEventListener('click', () => copyBubbleText(bubble, copyBtn));

    // Thumbs Up Action Button
    const upBtn = document.createElement('button');
    upBtn.className = 'action-btn';
    upBtn.setAttribute('aria-label', 'Thumbs up');
    upBtn.innerHTML = `
      <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M14 9V5a3 3 0 0 0-3-3l-4 9v11h11.28a2 2 0 0 0 2-1.7l1.38-9a2 2 0 0 0-2-2.3zM7 22H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h3"/>
      </svg>
    `;
    upBtn.addEventListener('click', () => {
      upBtn.classList.toggle('active');
      downBtn.classList.remove('active');
    });

    // Thumbs Down Action Button
    const downBtn = document.createElement('button');
    downBtn.className = 'action-btn';
    downBtn.setAttribute('aria-label', 'Thumbs down');
    downBtn.innerHTML = `
      <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M10 15v4a3 3 0 0 0 3 3l4-9V2H5.72a2 2 0 0 0-2 1.7l-1.38 9a2 2 0 0 0 2 2.3zm10-13h3a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-3"/>
      </svg>
    `;
    downBtn.addEventListener('click', () => {
      downBtn.classList.toggle('active');
      upBtn.classList.remove('active');
    });

    // Refresh Action Button (Resends last prompt)
    const refreshBtn = document.createElement('button');
    refreshBtn.className = 'action-btn';
    refreshBtn.setAttribute('aria-label', 'Resend last message');
    refreshBtn.innerHTML = `
      <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8M21 3v5h-5M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16M3 21v-5h5"/>
      </svg>
    `;
    refreshBtn.addEventListener('click', () => retryLastMessage());

    actions.appendChild(copyBtn);
    actions.appendChild(upBtn);
    actions.appendChild(downBtn);
    actions.appendChild(refreshBtn);
    row.appendChild(actions);

    const timeDiv = document.createElement('div');
    timeDiv.className = 'message-timestamp';
    timeDiv.textContent = formatTime(timestamp);
    row.appendChild(timeDiv);

    parent.appendChild(row);
  }

  function renderTypingIndicator(parent) {
    const row = document.createElement('div');
    row.className = 'message-row ai typing-indicator-row';
    
    const wrapper = document.createElement('div');
    wrapper.className = 'ai-message-wrapper';
    
    const avatar = document.createElement('div');
    avatar.className = 'ai-avatar';
    avatar.textContent = 'AI';
    
    const bubble = document.createElement('div');
    bubble.className = 'message-bubble-ai';
    
    const dots = document.createElement('div');
    dots.className = 'typing-dots';
    dots.innerHTML = `
      <span class="typing-dot"></span>
      <span class="typing-dot"></span>
      <span class="typing-dot"></span>
    `;
    
    bubble.appendChild(dots);
    wrapper.appendChild(avatar);
    wrapper.appendChild(bubble);
    row.appendChild(wrapper);
    parent.appendChild(row);
    scrollToBottom();
  }

  function removeTypingIndicator() {
    const indicator = messagesContainer.querySelector('.typing-indicator-row');
    if (indicator) {
      indicator.remove();
    }
  }

  function renderErrorBubble(parent, messageText) {
    const row = document.createElement('div');
    row.className = 'message-row ai error-row';
    
    const wrapper = document.createElement('div');
    wrapper.className = 'ai-message-wrapper';
    
    const avatar = document.createElement('div');
    avatar.className = 'ai-avatar';
    avatar.style.backgroundColor = '#DC2626';
    avatar.textContent = '!';
    
    const bubble = document.createElement('div');
    bubble.className = 'error-bubble';
    
    const textSpan = document.createElement('span');
    textSpan.textContent = messageText;
    bubble.appendChild(textSpan);
    
    const retryBtn = document.createElement('button');
    retryBtn.className = 'retry-btn';
    retryBtn.innerHTML = `
      <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
        <path d="M21.5 2v6h-6M21.34 15.57a10 10 0 1 1-.57-8.38l5.67-5.67"/>
      </svg>
      Retry
    `;
    retryBtn.addEventListener('click', () => {
      row.remove();
      retryLastMessage();
    });
    bubble.appendChild(retryBtn);

    wrapper.appendChild(avatar);
    wrapper.appendChild(bubble);
    row.appendChild(wrapper);
    parent.appendChild(row);
    scrollToBottom();
  }

  // ==========================================================================
  // 6. Action Elements (Clipboard, Date Utilities)
  // ==========================================================================
  function copyBubbleText(bubbleElement, btn) {
    // Collect text content only, stripped of UI action rows or code header texts
    // Let's create a temp text generator
    const codeBlocks = bubbleElement.querySelectorAll('pre');
    let textToCopy = '';
    
    if (codeBlocks.length > 0) {
      // If code blocks exist, let's copy innerText or build structured text
      textToCopy = bubbleElement.innerText;
    } else {
      textToCopy = bubbleElement.textContent;
    }

    navigator.clipboard.writeText(textToCopy.trim()).then(() => {
      // Briefly show checkmark
      const originalSvg = btn.innerHTML;
      btn.innerHTML = `
        <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#10B981" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
          <polyline points="20 6 9 17 4 12"/>
        </svg>
      `;
      setTimeout(() => {
        btn.innerHTML = originalSvg;
      }, 1500);
    });
  }

  function formatTime(isoString) {
    if (!isoString) return '';
    try {
      const date = new Date(isoString);
      return date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    } catch (e) {
      return '';
    }
  }

  function scrollToBottom() {
    messagesContainer.scrollTo({
      top: messagesContainer.scrollHeight,
      behavior: 'smooth'
    });
  }

  function generateUUID() {
    if (typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID();
    }
    // Fallback simple generator
    return 'nexus-' + Math.random().toString(36).substring(2, 11) + '-' + Date.now().toString(36);
  }

  // ==========================================================================
  // 7. Markdown Engine (Vanilla JS Regex)
  // ==========================================================================
  function escapeHTML(str) {
    return str.replace(/[&<>'"]/g, tag => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      "'": '&#39;',
      '"': '&quot;'
    }[tag] || tag));
  }

  function renderMarkdown(text) {
    if (!text) return '';
    
    // Step 1: Escape standard HTML to prevent injection issues (XSS)
    let escapedText = escapeHTML(text);

    // Step 2: Extract code blocks before executing markdown regexes
    const codeBlocks = [];
    // Regular expression matching complete and partial (streaming) code blocks
    // This allows us to handle ongoing streamed code segments elegantly
    escapedText = escapedText.replace(/```(\w*)\n([\s\S]*?)(?:```|$)/g, (match, lang, code) => {
      const index = codeBlocks.length;
      codeBlocks.push({ lang: lang || 'code', code: code });
      return `_CODE_BLOCK_PLACEHOLDER_${index}_`;
    });

    // Step 3: Extract inline code block placeholders
    const inlineCodes = [];
    escapedText = escapedText.replace(/`([^`\n]+)`/g, (match, code) => {
      const index = inlineCodes.length;
      inlineCodes.push(code);
      return `_INLINE_CODE_PLACEHOLDER_${index}_`;
    });

    // Step 4: Parse blockquotes
    escapedText = escapedText.replace(/^>\s+(.+)$/gm, '<blockquote>$1</blockquote>');

    // Step 5: Parse Headings (h1, h2, h3)
    escapedText = escapedText.replace(/^##\s+(.+)$/gm, '<h2>$1</h2>');
    escapedText = escapedText.replace(/^#\s+(.+)$/gm, '<h1>$1</h1>');
    escapedText = escapedText.replace(/^###\s+(.+)$/gm, '<h3>$1</h3>');

    // Step 6: Parse bullet lists (- or *)
    escapedText = escapedText.replace(/^(?:-|\*)\s+(.+)$/gm, '<li>$1</li>');
    escapedText = escapedText.replace(/((?:<li>.*<\/li>\s*)+)/g, '<ul>$1</ul>');
    escapedText = escapedText.replace(/<\/ul>\s*<ul>/g, '');

    // Step 7: Parse ordered lists (1. 2. etc)
    escapedText = escapedText.replace(/^\d+\.\s+(.+)$/gm, '<li class="num-li">$1</li>');
    escapedText = escapedText.replace(/((?:<li class="num-li">.*<\/li>\s*)+)/g, '<ol>$1</ol>');
    escapedText = escapedText.replace(/<\/ol>\s*<ol>/g, '');
    escapedText = escapedText.replaceAll('class="num-li"', '');

    // Step 8: Parse Inline formatting: bold (**), italic (*)
    escapedText = escapedText.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    escapedText = escapedText.replace(/\*([^*]+)\*/g, '<em>$1</em>');

    // Step 9: Render Paragraph breaks (\n\n) and line breaks (\n)
    const paragraphs = escapedText.split(/\n\n+/);
    escapedText = paragraphs.map(p => {
      p = p.trim();
      if (!p) return '';
      // Guard checking if paragraph is a heading, list, blockquote, or code block placeholder
      if (p.startsWith('<h') || p.startsWith('<blockquote') || p.startsWith('<ul') || p.startsWith('<ol') || p.startsWith('_CODE_BLOCK_PLACEHOLDER_')) {
        return p;
      }
      return `<p>${p.replace(/\n/g, '<br>')}</p>`;
    }).join('');

    // Step 10: Inject inline code blocks back in place
    inlineCodes.forEach((code, index) => {
      escapedText = escapedText.replace(`_INLINE_CODE_PLACEHOLDER_${index}_`, `<code>${code}</code>`);
    });

    // Step 11: Inject full code blocks back with full layout (with copies)
    codeBlocks.forEach((block, index) => {
      const containerHtml = `
        <div class="code-block-container">
          <div class="code-block-header">
            <span class="code-block-lang">${block.lang}</span>
            <button class="code-block-copy-btn" onclick="copyCodeBlock(this)">
              <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="margin-right:4px;"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>
              Copy
            </button>
          </div>
          <pre><code>${block.code}</code></pre>
        </div>
      `;
      escapedText = escapedText.replace(`_CODE_BLOCK_PLACEHOLDER_${index}_`, containerHtml);
    });

    return escapedText;
  }

  // Code Block Copy helper attached globally
  window.copyCodeBlock = function (btn) {
    const container = btn.closest('.code-block-container');
    if (!container) return;
    const code = container.querySelector('code').innerText;
    
    navigator.clipboard.writeText(code).then(() => {
      const originalText = btn.innerHTML;
      btn.innerHTML = `
        <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#10B981" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="margin-right:4px;">
          <polyline points="20 6 9 17 4 12"/>
        </svg>
        <span style="color:#10B981">Copied!</span>
      `;
      setTimeout(() => {
        btn.innerHTML = originalText;
      }, 1500);
    });
  };

  // ==========================================================================
  // 8. Stream Rendering Handlers
  // ==========================================================================
  function appendAIBubblePlaceholder(id) {
    const parent = getOrCreateThread();
    const row = document.createElement('div');
    row.className = 'message-row ai';
    row.id = id;
    
    const wrapper = document.createElement('div');
    wrapper.className = 'ai-message-wrapper';
    
    const avatar = document.createElement('div');
    avatar.className = 'ai-avatar';
    avatar.textContent = 'AI';
    
    const bubble = document.createElement('div');
    bubble.className = 'message-bubble-ai markdown-body';
    
    // Create text body container and cursor block
    const contentSpan = document.createElement('span');
    contentSpan.className = 'stream-content';
    
    const cursor = document.createElement('span');
    cursor.className = 'streaming-cursor';
    cursor.setAttribute('aria-hidden', 'true');
    
    bubble.appendChild(contentSpan);
    bubble.appendChild(cursor);
    wrapper.appendChild(avatar);
    wrapper.appendChild(bubble);
    row.appendChild(wrapper);
    parent.appendChild(row);
    scrollToBottom();
  }

  function updateAIBubbleStreamContent(bubbleId, text, includeCursor = true) {
    const row = document.getElementById(bubbleId);
    if (!row) return;
    
    const contentSpan = row.querySelector('.stream-content');
    const cursor = row.querySelector('.streaming-cursor');
    
    if (contentSpan) {
      contentSpan.innerHTML = renderMarkdown(text);
    }
    
    if (cursor) {
      cursor.style.display = includeCursor ? 'inline-block' : 'none';
    }
    
    scrollToBottom();
  }

  function finalizeAIBubbleStream(bubbleId, fullText, streamingMessageObj = null) {
    const row = document.getElementById(bubbleId);
    if (!row) return;

    // Remove streaming identifiers, cursor
    const cursor = row.querySelector('.streaming-cursor');
    if (cursor) cursor.remove();

    // Final render
    const contentSpan = row.querySelector('.stream-content');
    if (contentSpan) {
      contentSpan.innerHTML = renderMarkdown(fullText);
    }

    // Save message into LocalStorage
    const convo = getActiveConvo();
    if (convo) {
      if (streamingMessageObj) {
        // Update the existing message object that was already pushed during streaming
        streamingMessageObj.content = fullText;
      } else {
        // Fallback or legacy path
        const timestamp = new Date().toISOString();
        convo.messages.push({
          role: 'assistant',
          content: fullText,
          timestamp: timestamp
        });
      }
      saveConversations();
      updateTokenBadge();
    }

    // Append action row
    const bubble = row.querySelector('.message-bubble-ai');
    const actions = document.createElement('div');
    actions.className = 'ai-action-row';
    
    const copyBtn = document.createElement('button');
    copyBtn.className = 'action-btn';
    copyBtn.setAttribute('aria-label', 'Copy to clipboard');
    copyBtn.innerHTML = `
      <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>
        <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>
      </svg>
    `;
    copyBtn.addEventListener('click', () => copyBubbleText(bubble, copyBtn));

    const upBtn = document.createElement('button');
    upBtn.className = 'action-btn';
    upBtn.setAttribute('aria-label', 'Thumbs up');
    upBtn.innerHTML = `
      <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M14 9V5a3 3 0 0 0-3-3l-4 9v11h11.28a2 2 0 0 0 2-1.7l1.38-9a2 2 0 0 0-2-2.3zM7 22H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h3"/>
      </svg>
    `;
    upBtn.addEventListener('click', () => {
      upBtn.classList.toggle('active');
      downBtn.classList.remove('active');
    });

    const downBtn = document.createElement('button');
    downBtn.className = 'action-btn';
    downBtn.setAttribute('aria-label', 'Thumbs down');
    downBtn.innerHTML = `
      <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M10 15v4a3 3 0 0 0 3 3l4-9V2H5.72a2 2 0 0 0-2 1.7l-1.38 9a2 2 0 0 0 2 2.3zm10-13h3a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-3"/>
      </svg>
    `;
    downBtn.addEventListener('click', () => {
      downBtn.classList.toggle('active');
      upBtn.classList.remove('active');
    });

    const refreshBtn = document.createElement('button');
    refreshBtn.className = 'action-btn';
    refreshBtn.setAttribute('aria-label', 'Resend last message');
    refreshBtn.innerHTML = `
      <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8M21 3v5h-5M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16M3 21v-5h5"/>
      </svg>
    `;
    refreshBtn.addEventListener('click', () => retryLastMessage());

    actions.appendChild(copyBtn);
    actions.appendChild(upBtn);
    actions.appendChild(downBtn);
    actions.appendChild(refreshBtn);
    row.appendChild(actions);

    const timeDiv = document.createElement('div');
    timeDiv.className = 'message-timestamp';
    timeDiv.textContent = formatTime(new Date().toISOString());
    row.appendChild(timeDiv);

    isStreaming = false;
    updateSendButtonState();
  }

  // ==========================================================================
  // 9. API Request & Response Streaming Core
  // ==========================================================================
  async function sendMessage(text) {
    if (!text || text.trim() === '' || isStreaming) return;
    
    // Char limit ceiling
    if (text.length > 4000) return;

    hideWelcome();
    
    // Generate/Set Active Convo if non-existent
    let convo = getActiveConvo();
    if (!convo) {
      convo = {
        id: generateUUID(),
        title: text.substring(0, 38), // first 38 chars of first user message
        createdAt: new Date().toISOString(),
        messages: []
      };
      conversations.unshift(convo);
      activeConvoId = convo.id;
      saveConversations();
      renderConversationList();
    }

    // Set title on first message
    if (convo.messages.length === 0) {
      convo.title = text.substring(0, 38);
      convoTitle.textContent = convo.title;
      saveConversations();
      renderConversationList();
    }

    // Render User message
    const thread = getOrCreateThread();
    const timestamp = new Date().toISOString();
    renderUserBubble(thread, text, timestamp);
    scrollToBottom();

    // Push message locally
    convo.messages.push({
      role: 'user',
      content: text,
      timestamp: timestamp
    });
    saveConversations();
    updateTokenBadge();

    // Reset input fields
    chatInput.value = '';
    adjustTextareaHeight();
    updateCharCounter();

    // Show Loader
    isStreaming = true;
    updateSendButtonState();
    renderTypingIndicator(thread);

    // Build Payload with System Prompt
    const apiMessages = [SYSTEM_PROMPT];
    convo.messages.forEach(m => {
      apiMessages.push({
        role: m.role,
        content: m.content
      });
    });

    try {
      const response = await fetch(CHAT_ENDPOINT, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          messages: apiMessages
        })
      });

      if (!response.ok) {
        throw new Error(response.status.toString());
      }

      removeTypingIndicator();

      const aiStreamId = 'ai-stream-' + Date.now();
      appendAIBubblePlaceholder(aiStreamId);

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let fullResponseText = '';

      // Create a message placeholder in the active conversation before streaming starts
      const streamingMessage = {
        role: 'assistant',
        content: '',
        timestamp: new Date().toISOString()
      };
      if (convo) {
        convo.messages.push(streamingMessage);
        saveConversations();
      }

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        const chunk = decoder.decode(value, { stream: true });
        fullResponseText += chunk;
        updateAIBubbleStreamContent(aiStreamId, fullResponseText, true);

        // Auto-save the partial stream content in the active conversation to localStorage on every token
        if (convo) {
          streamingMessage.content = fullResponseText;
          saveConversations();
          updateTokenBadge();
        }
      }

      finalizeAIBubbleStream(aiStreamId, fullResponseText, streamingMessage);

    } catch (error) {
      console.error('Fetch execution error:', error);
      removeTypingIndicator();
      isStreaming = false;
      updateSendButtonState();

      let errorMessage = 'Connection failed. Please try again.';
      if (error.message === '401') {
        errorMessage = 'Invalid API key. Check your Ollama API key.';
      } else if (error.message === '429') {
        errorMessage = 'Rate limit reached. Please wait a moment.';
      } else if (!isNaN(error.message)) {
        errorMessage = `Error ${error.message}: Something went wrong.`;
      }

      renderErrorBubble(thread, errorMessage);
    }
  }

  function retryLastMessage() {
    const convo = getActiveConvo();
    if (!convo || convo.messages.length === 0) return;

    // Clean last AI messages in logs if any (so we can rewrite)
    const thread = getOrCreateThread();
    const aiRows = thread.querySelectorAll('.message-row.ai');
    if (aiRows.length > 0) {
      aiRows[aiRows.length - 1].remove();
    }

    // If last message in local state is an assistant message, strip it out.
    let lastMsg = convo.messages[convo.messages.length - 1];
    if (lastMsg.role === 'assistant') {
      convo.messages.pop();
    }

    // Retrieve last user message content
    lastMsg = convo.messages[convo.messages.length - 1];
    if (lastMsg && lastMsg.role === 'user') {
      // Pop the user message from the arrays as sendMessage will push it back
      convo.messages.pop();
      
      // Remove visual user bubble too to prevent duplication in UI
      const userRows = thread.querySelectorAll('.message-row.user');
      if (userRows.length > 0) {
        userRows[userRows.length - 1].remove();
      }

      sendMessage(lastMsg.content);
    }
  }

  // ==========================================================================
  // 10. Document Exporter (.txt output)
  // ==========================================================================
  function exportConversation() {
    const convo = getActiveConvo();
    if (!convo || convo.messages.length === 0) {
      alert('Nothing to export! Send some messages first.');
      return;
    }

    const today = new Date().toLocaleDateString();
    let exportText = `NuvAi Conversation Export\n`;
    exportText += `Date: ${today}\n`;
    exportText += `Model: minimax-m3\n`;
    exportText += `==================================================\n\n`;

    convo.messages.forEach(m => {
      const roleName = m.role === 'user' ? 'You' : 'NuvAi';
      const formattedT = formatTime(m.timestamp);
      exportText += `[${roleName}] [${formattedT}]\n`;
      exportText += `${m.content}\n\n`;
    });

    const blob = new Blob([exportText], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    
    // Dynamic Timestamp Filename
    const now = new Date();
    const dateStr = now.toISOString().split('T')[0];
    const filename = `nuvai-chat-${dateStr}.txt`;

    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  // ==========================================================================
  // 11. Responsive Mobile Drawers
  // ==========================================================================
  function toggleMobileSidebar() {
    sidebar.classList.toggle('open');
    sidebarOverlay.classList.toggle('active');
  }

  function closeSidebarOnMobile() {
    sidebar.classList.remove('open');
    sidebarOverlay.classList.remove('active');
  }

  // ==========================================================================
  // 12. Input Resizing & Count Metrics
  // ==========================================================================
  function adjustTextareaHeight() {
    chatInput.style.height = 'auto';
    const height = Math.min(chatInput.scrollHeight, 200);
    chatInput.style.height = height + 'px';
  }

  function updateCharCounter() {
    const len = chatInput.value.length;
    charCounter.textContent = `${len} / 4000`;
    
    if (len > 3800) {
      charCounter.classList.add('limit-warn');
    } else {
      charCounter.classList.remove('limit-warn');
    }

    updateSendButtonState();
  }

  function updateSendButtonState() {
    const text = chatInput.value.trim();
    if (text === '' || isStreaming || chatInput.value.length > 4000) {
      sendBtn.disabled = true;
    } else {
      sendBtn.disabled = false;
    }
  }

  // ==========================================================================
  // 13. Event Listeners Setup
  // ==========================================================================
  function setupEventListeners() {
    // Theme Switcher
    themeToggleBtn.addEventListener('click', toggleTheme);

    // Sidebar triggers
    newChatBtn.addEventListener('click', createNewConversation);
    clearHistoryBtn.addEventListener('click', clearAllHistory);
    hamburgerBtn.addEventListener('click', toggleMobileSidebar);
    sidebarOverlay.addEventListener('click', closeSidebarOnMobile);

    // Input actions
    chatInput.addEventListener('input', () => {
      adjustTextareaHeight();
      updateCharCounter();
    });

    chatInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        const text = chatInput.value.trim();
        if (text && !sendBtn.disabled) {
          sendMessage(text);
        }
      }
    });

    sendBtn.addEventListener('click', () => {
      const text = chatInput.value.trim();
      sendMessage(text);
    });

    // Rename active conversation on top title blur or Enter press
    convoTitle.addEventListener('blur', () => {
      const newTitle = convoTitle.textContent.trim();
      const convo = getActiveConvo();
      if (convo && newTitle && newTitle !== convo.title) {
        convo.title = newTitle;
        saveConversations();
        renderConversationList();
      }
    });

    convoTitle.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        convoTitle.blur();
      }
    });

    // Suggestion chips listeners
    document.querySelectorAll('.suggestion-chip').forEach(chip => {
      chip.addEventListener('click', () => {
        const prompt = chip.getAttribute('data-prompt');
        if (prompt) {
          sendMessage(prompt);
        }
      });
    });

    // Export Trigger
    exportBtn.addEventListener('click', exportConversation);

    // Double click title to edit (safeguard)
    convoTitle.addEventListener('dblclick', () => {
      convoTitle.focus();
      // Select all content inside
      const range = document.createRange();
      range.selectNodeContents(convoTitle);
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
    });

    // Conversation Search Input Listeners
    if (convoSearchInput) {
      convoSearchInput.addEventListener('input', () => {
        const query = convoSearchInput.value.trim();
        if (clearSearchBtn) {
          clearSearchBtn.style.display = query ? 'flex' : 'none';
        }
        renderConversationList();
      });
    }

    if (clearSearchBtn) {
      clearSearchBtn.addEventListener('click', () => {
        if (convoSearchInput) {
          convoSearchInput.value = '';
        }
        clearSearchBtn.style.display = 'none';
        renderConversationList();
        if (convoSearchInput) {
          convoSearchInput.focus();
        }
      });
    }

    // Mobile Swipe Gestures to Open/Close Sidebar naturally
    let touchStartX = 0;
    let touchStartY = 0;
    let touchStartTime = 0;

    function handleTouchStart(e) {
      // Ignore touch starts inside code blocks, inputs, textareas, or buttons to avoid visual conflicts
      if (e.target.closest('pre') || e.target.closest('input') || e.target.closest('textarea') || e.target.closest('button')) {
        return;
      }
      const touch = e.changedTouches[0];
      touchStartX = touch.clientX;
      touchStartY = touch.clientY;
      touchStartTime = Date.now();
    }

    function handleTouchEnd(e) {
      if (e.target.closest('pre') || e.target.closest('input') || e.target.closest('textarea') || e.target.closest('button')) {
        return;
      }
      const touch = e.changedTouches[0];
      const touchEndX = touch.clientX;
      const touchEndY = touch.clientY;
      const touchEndTime = Date.now();

      const deltaX = touchEndX - touchStartX;
      const deltaY = touchEndY - touchStartY;
      const duration = touchEndTime - touchStartTime;

      // Swipe requirements: distance > 50px, predominantly horizontal, duration < 400ms
      if (Math.abs(deltaX) > 50 && Math.abs(deltaX) > Math.abs(deltaY) * 1.5 && duration < 400) {
        const isSidebarOpen = sidebar.classList.contains('open');
        if (deltaX > 50 && !isSidebarOpen) {
          // Swipe Right: Open mobile sidebar
          toggleMobileSidebar();
        } else if (deltaX < -50 && isSidebarOpen) {
          // Swipe Left: Close mobile sidebar
          closeSidebarOnMobile();
        }
      }
    }

    if (chatArea) {
      chatArea.addEventListener('touchstart', handleTouchStart, { passive: true });
      chatArea.addEventListener('touchend', handleTouchEnd, { passive: true });
    }
    if (sidebar) {
      sidebar.addEventListener('touchstart', handleTouchStart, { passive: true });
      sidebar.addEventListener('touchend', handleTouchEnd, { passive: true });
    }
    if (sidebarOverlay) {
      sidebarOverlay.addEventListener('touchstart', handleTouchStart, { passive: true });
      sidebarOverlay.addEventListener('touchend', handleTouchEnd, { passive: true });
    }
  }

  // Self-execute load initialization on start
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

})();
