document.addEventListener('DOMContentLoaded', () => {
    const tasksInput = document.getElementById('tasks');
    const startButton = document.getElementById('start-timer');
    const messageElement = document.getElementById('message');

    // Safety check for Chrome API access
    const isChromeApiAvailable = typeof chrome !== 'undefined' && chrome.storage && chrome.tabs && chrome.scripting && chrome.runtime;
    
    if (isChromeApiAvailable) {
        // Load saved tasks from storage
        chrome.storage.local.get(['tasks'], (data) => {
            if (data.tasks) {
                tasksInput.value = data.tasks;
            }
        });
    } else {
        console.warn("Chrome Extension API is not fully available.");
    }

    function showMessage(text, isError = false) {
        messageElement.textContent = text;
        // Use standard classes for styling the message box
        messageElement.classList.remove('hidden', 'bg-red-100', 'text-red-800', 'bg-green-100', 'text-green-800');
        if (isError) {
            messageElement.classList.add('bg-red-100', 'text-red-800');
        } else {
            messageElement.classList.add('bg-green-100', 'text-green-800');
        }
    }

    function parseTasks(input) {
        const lines = input.trim().split('\n').filter(line => line.trim() !== '');
        const taskList = [];
        for (const line of lines) {
            const parts = line.split(',').map(p => p.trim());
            if (parts.length === 2) {
                const name = parts[0];
                const durationMinutes = parseFloat(parts[1]);
                if (!isNaN(durationMinutes) && durationMinutes > 0) {
                    taskList.push({ name, durationMs: durationMinutes * 60 * 1000 });
                } else {
                    throw new Error(`Invalid duration for task: "${name}"`);
                }
            } else {
                throw new Error(`Invalid format. Each line must be 'Name, Minutes'. Error on: "${line}"`);
            }
        }
        if (taskList.length === 0) {
            throw new Error("Please enter at least one valid task.");
        }
        return taskList;
    }

    // Function to send the message to the content script
    function sendMessageToContentScript(tabId, tasks) {
        return new Promise((resolve, reject) => {
            chrome.tabs.sendMessage(tabId, {
                action: "startTimer",
                tasks: tasks
            }, (response) => {
                if (chrome.runtime.lastError) {
                    // Message failed, likely because content script is not loaded
                    reject(chrome.runtime.lastError.message);
                } else {
                    resolve(response);
                }
            });
        });
    }

    startButton.addEventListener('click', async () => {
        if (!isChromeApiAvailable) {
            showMessage("Extension API is missing. Please ensure the extension is installed and running.", true);
            return;
        }

        const rawTasks = tasksInput.value;
        let parsedTasks;

        try {
            parsedTasks = parseTasks(rawTasks);
            
            // Save tasks
            chrome.storage.local.set({ tasks: rawTasks });

            const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
            const tabId = tab?.id;

            if (!tabId) {
                showMessage("Could not find an active tab.", true);
                return;
            }

            // 1. Try sending the message immediately (if content script is already loaded)
            try {
                await sendMessageToContentScript(tabId, parsedTasks);
                showMessage("Timer started! Look for the circle on the page.", false);
            } catch (e) {
                // 2. If message failed, inject the script and then try again.
                console.warn("Initial message failed. Injecting content script...");

                await chrome.scripting.executeScript({
                    target: { tabId: tabId },
                    files: ['content.js']
                });

                // Wait briefly for the script to initialize its listener
                await new Promise(r => setTimeout(r, 100)); 

                // 3. Send the message again after injection
                await sendMessageToContentScript(tabId, parsedTasks);
                showMessage("Timer started successfully after injection.", false);
            }
            
            // Close the popup after a short delay
            setTimeout(() => {
                window.close();
            }, 1000);

        } catch (error) {
            showMessage(`Error: ${error.message}`, true);
            console.error("Timer setup error:", error);
        }
    });
});