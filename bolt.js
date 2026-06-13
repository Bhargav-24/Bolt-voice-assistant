const recognition = new (window.SpeechRecognition || window.webkitSpeechRecognition)();
recognition.continuous = false;
recognition.lang = 'en-US';

let isListening = false;
let recordingTimeout = null;

// Default commands that are loaded initially
const defaultCommands = {
  "open youtube": "https://youtube.com",
  "open instagram": "https://instagram.com",
  "open whatsapp": "https://web.whatsapp.com"
};

let commandMap = {};

// DOM Elements
const statusElement = document.getElementById('status');
const listeningIndicator = document.getElementById('listening-indicator');
const lastCommandElement = document.getElementById('last-command');
const commandsList = document.getElementById('commands-list');
const emptyState = document.getElementById('empty-state');
const addCommandBtn = document.getElementById('add-command-btn');
const commandPhraseInput = document.getElementById('command-phrase');
const commandUrlInput = document.getElementById('command-url');
const exportBtn = document.getElementById('export-btn');
const importBtn = document.getElementById('import-btn');
const fileInput = document.getElementById('file-input');
const successMessage = document.getElementById('success-message');
const errorMessage = document.getElementById('error-message');

// Create recording popup element
function createRecordingPopup() {
  const popup = document.createElement('div');
  popup.id = 'recording-popup';
  popup.innerHTML = `
    <div class="recording-content">
      <div class="recording-icon">🎤</div>
      <div class="recording-text">Listening...</div>
      <div class="recording-timer">2.5s</div>
    </div>
  `;
  document.body.appendChild(popup);
  return popup;
}

// Initialize the extension
async function init() {
  await loadCommands();
  setupEventListeners();
  renderCommandsList();
}

// Load commands from storage
async function loadCommands() {
  try {
    const result = await chrome.storage.sync.get(['commandMap']);
    if (result.commandMap && Object.keys(result.commandMap).length > 0) {
      // Use saved commands if they exist
      commandMap = result.commandMap;
    } else {
      // First time setup - load default commands
      commandMap = { ...defaultCommands };
      await saveCommands();
    }
  } catch (error) {
    console.error('Error loading commands:', error);
    commandMap = { ...defaultCommands };
  }
}

// Save all commands to storage
async function saveCommands() {
  try {
    await chrome.storage.sync.set({ commandMap });
  } catch (error) {
    console.error('Error saving commands:', error);
  }
}

// Setup event listeners
function setupEventListeners() {
  // Tab switching
  document.querySelectorAll('.tab').forEach(tab => {
    tab.addEventListener('click', () => {
      const tabName = tab.dataset.tab;
      switchTab(tabName);
    });
  });

  // Voice recognition events - Changed to single keydown event
  window.addEventListener("keydown", handleKeyDown);

  recognition.onresult = handleRecognitionResult;
  recognition.onerror = handleRecognitionError;
  recognition.onstart = () => {
    console.log("Recognition started");
  };
  recognition.onend = () => {
    console.log("Recognition ended");
    hideRecordingPopup();
    isListening = false;
  };

  // Command management
  addCommandBtn.addEventListener('click', addCommand);
  commandPhraseInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') addCommand();
  });
  commandUrlInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') addCommand();
  });

  // Delete button event delegation
  commandsList.addEventListener('click', async (e) => {
  if (e.target.classList.contains('delete-btn')) {
      const commandToDelete = e.target.dataset.command;
      await deleteCommand(commandToDelete);
    }
  });

  // Import/Export
  exportBtn.addEventListener('click', exportCommands);
  importBtn.addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', importCommands);
}

// Handle key down events - Modified for single press
function handleKeyDown(e) {
  if (e.altKey && e.code === "KeyA" && !isListening) {
    e.preventDefault();
    startRecording();
  }
}

// Start recording with popup and 2.5 second timer
function startRecording() {
  if (isListening) return;
  
  isListening = true;
  
  // Show recording popup
  showRecordingPopup();
  
  try {
    recognition.start();
    
    // Set timer for 2.5 seconds
    recordingTimeout = setTimeout(() => {
      if (isListening) {
        try {
          recognition.stop();
        } catch (error) {
          console.error("Recognition stop error:", error);
        }
      }
    }, 2500);
    
  } catch (error) {
    console.error("Recognition start error:", error);
    isListening = false;
    hideRecordingPopup();
  }
}

// Show recording popup in top right
function showRecordingPopup() {
  let popup = document.getElementById('recording-popup');
  if (!popup) {
    popup = createRecordingPopup();
  }
  
  popup.classList.add('show');
  
  // Start countdown timer
  let timeLeft = 2.5;
  const timerElement = popup.querySelector('.recording-timer');
  
  const countdown = setInterval(() => {
    timeLeft -= 0.1;
    if (timeLeft <= 0) {
      clearInterval(countdown);
      timerElement.textContent = '0.0s';
    } else {
      timerElement.textContent = `${timeLeft.toFixed(1)}s`;
    }
  }, 100);
  
  // Store countdown reference to clear it later
  popup.countdownInterval = countdown;
}

// Hide recording popup
function hideRecordingPopup() {
  const popup = document.getElementById('recording-popup');
  if (popup) {
    popup.classList.remove('show');
    if (popup.countdownInterval) {
      clearInterval(popup.countdownInterval);
    }
  }
  
  if (recordingTimeout) {
    clearTimeout(recordingTimeout);
    recordingTimeout = null;
  }
}

// Handle recognition results
function handleRecognitionResult(event) {
  const spoken = event.results[0][0].transcript.toLowerCase().trim();
  console.log("You said:", spoken);
  
  lastCommandElement.textContent = `Last command: "${spoken}"`;
  
  // Find matching command
  for (const [cmd, url] of Object.entries(commandMap)) {
    if (spoken.includes(cmd.toLowerCase())) {
      chrome.runtime.sendMessage({ action: "open_url", url });
      showMessage(successMessage, `Opening: ${cmd}`);
      setTimeout(() => window.close(), 1000);
      return;
    }
  }
  
  showMessage(errorMessage, "No matching command found");
  console.log("No matching command found.");
}

// Handle recognition errors
function handleRecognitionError(e) {
  console.error("Recognition error:", e.error);
  showMessage(errorMessage, `Recognition error: ${e.error}`);
  hideRecordingPopup();
}

// Switch between tabs
function switchTab(tabName) {
  // Update tab buttons
  document.querySelectorAll('.tab').forEach(tab => {
    tab.classList.remove('active');
  });
  document.querySelector(`[data-tab="${tabName}"]`).classList.add('active');
  
  // Update tab content
  document.querySelectorAll('.tab-content').forEach(content => {
    content.classList.remove('active');
  });
  document.getElementById(`${tabName}-tab`).classList.add('active');
}

// Add new command
async function addCommand() {
  const phrase = commandPhraseInput.value.trim().toLowerCase();
  const url = commandUrlInput.value.trim();
  
  if (!phrase || !url) {
    showMessage(errorMessage, "Please fill in both fields");
    return;
  }
  
  // Validate URL
  if (!isValidUrl(url)) {
    showMessage(errorMessage, "Please enter a valid URL");
    return;
  }
  
  // Check if command already exists
  if (commandMap[phrase]) {
    showMessage(errorMessage, "Command already exists");
    return;
  }
  
  // Add command
  commandMap[phrase] = url;
  await saveCommands();
  
  // Clear inputs
  commandPhraseInput.value = '';
  commandUrlInput.value = '';
  
  // Update UI
  renderCommandsList();
  showMessage(successMessage, "Command added successfully!");
}

// Delete command
async function deleteCommand(phrase) {
  delete commandMap[phrase];
  await saveCommands();
  renderCommandsList();
  showMessage(successMessage, "Command deleted successfully!");
}

// Render commands list
function renderCommandsList() {
  const allCommands = Object.entries(commandMap);
  
  if (allCommands.length === 0) {
    commandsList.innerHTML = '<div class="empty-state">No commands available. Add your first command above!</div>';
    return;
  }
  
  const commandsHtml = allCommands
    .map(([cmd, url]) => `
      <div class="command-item">
        <div class="command-text">
          <div class="command-phrase">"${cmd}"</div>
          <div class="command-url">${url}</div>
        </div>
        <button class="delete-btn" data-command="${cmd}">Delete</button>
      </div>
    `).join('');
  
  commandsList.innerHTML = commandsHtml;
}

// Export commands
function exportCommands() {
  const dataStr = JSON.stringify(commandMap, null, 2);
  const dataBlob = new Blob([dataStr], { type: 'application/json' });
  
  const link = document.createElement('a');
  link.href = URL.createObjectURL(dataBlob);
  link.download = 'bolt-commands.json';
  link.click();
  
  showMessage(successMessage, "Commands exported successfully!");
}

// Import commands
async function importCommands(event) {
  const file = event.target.files[0];
  if (!file) return;
  
  try {
    const text = await file.text();
    const importedCommands = JSON.parse(text);
    
    // Validate imported data
    if (typeof importedCommands !== 'object') {
      throw new Error('Invalid file format');
    }
    
    // Replace all commands with imported ones
    let importCount = 0;
    const newCommandMap = {};
    
    for (const [cmd, url] of Object.entries(importedCommands)) {
      if (typeof cmd === 'string' && typeof url === 'string' && isValidUrl(url)) {
        newCommandMap[cmd.toLowerCase()] = url;
        importCount++;
      }
    }
    
    if (importCount > 0) {
      commandMap = newCommandMap;
      await saveCommands();
      renderCommandsList();
      showMessage(successMessage, `Imported ${importCount} commands successfully!`);
    } else {
      throw new Error('No valid commands found in file');
    }
    
  } catch (error) {
    console.error('Import error:', error);
    showMessage(errorMessage, "Error importing commands. Please check the file format.");
  }
  
  // Reset file input
  event.target.value = '';
}

// Utility functions
function isValidUrl(string) {
  try {
    const url = new URL(string);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch (_) {
    return false;
  }
}

function showMessage(element, message) {
  element.textContent = message;
  element.classList.add('show');
  setTimeout(() => {
    element.classList.remove('show');
  }, 3000);
}

// Initialize when DOM is loaded
document.addEventListener('DOMContentLoaded', init);