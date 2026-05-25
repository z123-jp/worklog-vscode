const vscode = acquireVsCodeApi();

const messagesEl = document.getElementById('messages');
const inputEl = document.getElementById('input');
const sendBtn = document.getElementById('sendBtn');

let hasPendingActions = false;
let isStreaming = false;

sendBtn.addEventListener('click', sendMessage);

inputEl.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    sendMessage();
  }
});

inputEl.addEventListener('input', () => {
  inputEl.style.height = 'auto';
  inputEl.style.height = Math.min(inputEl.scrollHeight, 120) + 'px';
});

function sendMessage() {
  const text = inputEl.value.trim();
  if (!text || hasPendingActions) return;
  vscode.postMessage({ command: 'sendMessage', text });
  inputEl.value = '';
  inputEl.style.height = 'auto';
}

function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

function formatActions(actions) {
  const actionLabels = {
    createProject: '创建项目',
    createGoal: '创建目标',
    createItem: '创建事项',
    changeStatus: '修改状态',
    deleteProject: '删除项目',
    deleteGoal: '删除目标',
    deleteItem: '删除事项',
    query: '查询',
    generateReport: '生成周报',
  };
  const items = actions.map(a => {
    const label = actionLabels[a.type] || a.type;
    if (a.type === 'createProject') return `${label}「${a.name}」`;
    if (a.type === 'createGoal') return `${label}「${a.name}」（项目：${a.projectName}）`;
    if (a.type === 'createItem') return `${label}「${a.title}」（目标：${a.goalName}）`;
    if (a.type === 'changeStatus') return `${label}「${a.itemTitle}」→ ${a.newStatus}`;
    if (a.type === 'deleteProject') return `${label}「${a.name}」`;
    if (a.type === 'deleteGoal') return `${label}「${a.name}」`;
    if (a.type === 'deleteItem') return `${label}「${a.title}」`;
    return label;
  });
  return `<ol class="actions-list">${items.map(i => `<li>${escapeHtml(i)}</li>`).join('')}</ol>`;
}

function formatResults(results) {
  const items = results.map(r =>
    `<li>${r.success ? '✅' : '❌'} ${escapeHtml(r.message)}</li>`
  );
  return `<ul style="list-style:none;padding:0;margin:4px 0">${items.join('')}</ul>`;
}

function renderMessages(messages, pending) {
  hasPendingActions = pending;
  isStreaming = false;
  messagesEl.innerHTML = '';

  for (const msg of messages) {
    const div = document.createElement('div');
    div.className = `msg ${msg.role}`;

    const label = document.createElement('div');
    label.className = 'msg-label';
    label.textContent = msg.role === 'user' ? '你' : 'AI 助手';
    div.appendChild(label);

    const bubble = document.createElement('div');
    bubble.className = 'msg-bubble';
    bubble.textContent = msg.content;
    div.appendChild(bubble);

    if (msg.actions && msg.actions.length > 0) {
      const panel = document.createElement('div');
      panel.className = 'actions-panel';
      panel.innerHTML = `<strong>待执行操作：</strong>${formatActions(msg.actions)}
        <div class="action-buttons">
          <button class="btn-confirm" onclick="confirmActions()">确认执行</button>
          <button class="btn-cancel" onclick="cancelActions()">取消</button>
        </div>`;
      div.appendChild(panel);
    }

    if (msg.results && msg.results.length > 0) {
      const panel = document.createElement('div');
      panel.className = 'results-panel';
      const resultsHtml = formatResults(msg.results);

      const hasReport = msg.results.some(r => r.success && r.message.length > 200);
      const copyBtn = hasReport
        ? `<button class="btn-copy" onclick="copyReport(this)">复制周报</button>`
        : '';

      panel.innerHTML = `<strong>执行结果：</strong>${resultsHtml}${copyBtn}`;
      div.appendChild(panel);
    }

    messagesEl.appendChild(div);
  }

  messagesEl.scrollTop = messagesEl.scrollHeight;
  sendBtn.disabled = hasPendingActions;
}

function confirmActions() {
  vscode.postMessage({ command: 'confirm' });

  // Show executing state on the confirm button
  const btn = document.querySelector('.btn-confirm');
  if (btn) {
    btn.textContent = '执行中...';
    btn.setAttribute('disabled', 'true');
  }
  const cancelBtn = document.querySelector('.btn-cancel');
  if (cancelBtn) {
    cancelBtn.setAttribute('disabled', 'true');
  }
}

function cancelActions() {
  vscode.postMessage({ command: 'cancel' });
}

function copyReport(btn) {
  const panel = btn.closest('.results-panel');
  const items = panel.querySelectorAll('li');
  let text = '';
  items.forEach(li => {
    text += li.textContent.replace(/^[✅❌]\s*/, '') + '\n';
  });
  vscode.postMessage({ command: 'copyReport', text: text.trim() });
}

// --- Streaming handlers ---

function handleStreamStart() {
  isStreaming = true;
  sendBtn.disabled = true;

  // Remove any existing typing indicator first
  const existing = document.getElementById('typing-indicator');
  if (existing) existing.remove();

  const div = document.createElement('div');
  div.className = 'msg assistant';
  div.id = 'typing-indicator';

  const label = document.createElement('div');
  label.className = 'msg-label';
  label.textContent = 'AI 助手';
  div.appendChild(label);

  const bubble = document.createElement('div');
  bubble.className = 'msg-bubble streaming';
  bubble.innerHTML = '<span class="dot"></span><span class="dot"></span><span class="dot"></span>';
  div.appendChild(bubble);

  messagesEl.appendChild(div);
  messagesEl.scrollTop = messagesEl.scrollHeight;
}

function handleStreamChunk(text) {
  const indicator = document.getElementById('typing-indicator');
  if (!indicator) return;

  const bubble = indicator.querySelector('.msg-bubble');
  if (!bubble) return;

  // Switch from dots to streaming text on first real content
  if (bubble.classList.contains('streaming')) {
    bubble.classList.remove('streaming');
  }

  bubble.textContent = text;
  messagesEl.scrollTop = messagesEl.scrollHeight;
}

function handleStreamEnd() {
  isStreaming = false;

  // Remove the streaming placeholder — the real message will come via updateMessages
  const indicator = document.getElementById('typing-indicator');
  if (indicator) indicator.remove();

  sendBtn.disabled = hasPendingActions;
}

window.addEventListener('message', (event) => {
  const msg = event.data;
  switch (msg.command) {
    case 'updateMessages':
      renderMessages(msg.messages, msg.hasPendingActions);
      break;
    case 'streamStart':
      handleStreamStart();
      break;
    case 'streamChunk':
      handleStreamChunk(msg.text);
      break;
    case 'streamEnd':
      handleStreamEnd();
      break;
    case 'executing':
      // The confirm button already shows "执行中..." state
      break;
  }
});
