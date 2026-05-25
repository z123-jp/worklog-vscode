const vscode = acquireVsCodeApi();

let currentContent = '';
let currentWeekRange = '';
let isEditing = false;

const preview = document.getElementById('preview');
const editor = document.getElementById('editor');
const loading = document.getElementById('loading');
const copyBtn = document.getElementById('copyBtn');
const saveBtn = document.getElementById('saveBtn');
const editBtn = document.getElementById('editBtn');

copyBtn.addEventListener('click', () => {
  vscode.postMessage({ command: 'copy', text: isEditing ? editor.value : currentContent });
});

saveBtn.addEventListener('click', () => {
  vscode.postMessage({ command: 'save', text: isEditing ? editor.value : currentContent, weekRange: currentWeekRange });
});

editBtn.addEventListener('click', () => {
  isEditing = !isEditing;
  if (isEditing) {
    editor.value = currentContent;
    preview.style.display = 'none';
    editor.style.display = 'block';
    editBtn.textContent = '预览';
  } else {
    currentContent = editor.value;
    preview.textContent = currentContent;
    preview.style.display = 'block';
    editor.style.display = 'none';
    editBtn.textContent = '编辑';
  }
});

window.addEventListener('message', (event) => {
  const msg = event.data;
  if (msg.command === 'setContent') {
    currentContent = msg.content;
    currentWeekRange = msg.weekRange;
    preview.textContent = msg.content;
  } else if (msg.command === 'setLoading') {
    loading.style.display = msg.loading ? 'flex' : 'none';
    preview.style.display = msg.loading ? 'none' : (isEditing ? 'none' : 'block');
  }
});
