// content.js - Injects the visual timer element onto the page
console.log("[Visual Timer] Content Script has loaded successfully.");

let globalTimerId = null;

// --- QUICK TESTING FLAG ---
// Setting to true for quick visual confirmation. A 5-minute task will take 30 seconds (1/10th speed).
const IS_TESTING_MODE = false; 
const TEST_SPEED_MULTIPLIER = 0.1; // 10% speed

/**
 * Injects necessary CSS classes using a <style> tag to avoid CSP violations from inline styles.
 */
function injectStyles() {
    if (document.getElementById('visual-timer-styles')) {
        return;
    }
    const style = document.createElement('style');
    style.id = 'visual-timer-styles';
    
    style.textContent = `
        .timer-container {
            position: fixed;
            top: 20px;
            right: 20px;
            z-index: 999999;
            pointer-events: none;
            font-family: 'Inter', sans-serif;
            transition: opacity 0.3s ease;
            opacity: 1; 
            
            /* === AGGRESSIVE DEBUG STYLES START === */
            /* These styles make the container impossible to miss if rendered */
            border: 5px solid #ffeb3b !important; /* Bright yellow border */
            box-shadow: 0 0 20px 5px #f44336 !important; /* Bright red glow */
            /* === AGGRESSIVE DEBUG STYLES END === */
        }

        .timer-ring-outer {
            width: 120px;
            height: 120px;
            border-radius: 50%;
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            color: #1f2937;
            box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1), 0 2px 4px -2px rgba(0, 0, 0, 0.06);
            border: 4px solid #ffffff;
        }

        .timer-content-inner {
            width: 90px; 
            height: 90px; 
            background-color: white; 
            border-radius: 50%;
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            padding: 5px;
            pointer-events: all; 
            text-align: center;
            cursor: grab; 
        }

        .timer-warning-text {
            font-size: 8px; 
            color: #ef4444; 
            font-weight: 700;
        }

        .timer-task-name {
            font-size: 10px; 
            font-weight: 500; 
            line-height: 1.2; 
            padding: 0 5px;
        }

        .timer-time-remaining {
            font-size: 18px; 
            font-weight: 700; 
            margin-top: 2px;
        }
    `;
    document.head.appendChild(style);
    console.log("[Visual Timer] Styles injected.");
}

/**
 * Creates and injects the main visual timer element into the DOM.
 * @returns {HTMLElement} The created timer container element.
 */
function createTimerElement() {
    injectStyles(); // Inject styles before creating the element

    let timerContainer = document.getElementById('visual-timer-container');
    if (!timerContainer) {
        timerContainer = document.createElement('div');
        timerContainer.id = 'visual-timer-container';
        timerContainer.className = 'timer-container'; // Use the injected class

        // Explicitly set initial position
        timerContainer.style.left = 'auto'; 
        timerContainer.style.top = '20px';
        timerContainer.style.right = '20px';
        
        document.body.appendChild(timerContainer);

        // Add dragging functionality to the container itself
        let isDragging = false;
        let offset = { x: 0, y: 0 };
        let timerCircle = null;

        // Function to find the inner circle element (which has pointer-events: all)
        const getDraggableTarget = () => timerContainer.querySelector('.timer-content-inner');

        timerContainer.addEventListener('mousedown', (e) => {
            timerCircle = getDraggableTarget();
            // Check if the click happened on the inner content circle
            if (timerCircle && e.target.closest('.timer-content-inner')) {
                isDragging = true;
                // Temporarily disable pointer-events on the container so the drag works properly
                timerContainer.style.pointerEvents = 'none'; 
                timerCircle.style.cursor = 'grabbing';

                // Calculate the initial offset relative to the viewport
                const rect = timerContainer.getBoundingClientRect();
                offset = { 
                    x: e.clientX - rect.left, 
                    y: e.clientY - rect.top 
                };
            }
        });

        document.addEventListener('mousemove', (e) => {
            if (!isDragging) return;
            
            // Calculate new position relative to the viewport
            const newX = e.clientX - offset.x;
            const newY = e.clientY - offset.y;

            // Apply new position using 'left' and 'top'
            timerContainer.style.left = `${newX}px`;
            timerContainer.style.top = `${newY}px`;
            timerContainer.style.right = 'auto'; // Disable right/bottom constraints
        });

        document.addEventListener('mouseup', () => {
            if (isDragging) {
                isDragging = false;
                timerContainer.style.pointerEvents = 'none'; // Re-enable click-through
                const finalCircle = getDraggableTarget();
                if (finalCircle) finalCircle.style.cursor = 'grab';
            }
        });
    }
    return timerContainer;
}

/**
 * Updates the visual display of the timer circle.
 * This is now safe as it relies on the local variable 'timerContainer' 
 * which is guaranteed to be set before the interval starts.
 * @param {HTMLElement} element - The main circle element.
 * @param {string} taskName - Current task name.
 * @param {number} totalMs - Total duration of the current task in milliseconds.
 * @param {number} remainingMs - Remaining time in milliseconds.
 */
function updateTimerDisplay(element, taskName, totalMs, remainingMs) {
    try {
        const elapsedMs = totalMs - remainingMs;
        const progressPercent = (elapsedMs / totalMs) * 100; 
        const angle = progressPercent * 3.6; // Convert percentage to degrees (360/100)

        // Calculate time remaining in HH:MM:SS format
        const totalSeconds = Math.max(0, Math.round(remainingMs / 1000));
        const hours = Math.floor(totalSeconds / 3600);
        const minutes = Math.floor((totalSeconds % 3600) / 60);
        const seconds = totalSeconds % 60;
        
        const timeString = [
            hours > 0 ? hours.toString().padStart(2, '0') : null,
            minutes.toString().padStart(2, '0'),
            seconds.toString().padStart(2, '0')
        ].filter(Boolean).join(':');


        let color = '#10b981'; // Tailwind emerald-500 (Initial Green)
        
        const remainingPercent = 100 - progressPercent;

        if (remainingPercent <= 25 && remainingPercent > 10) {
            color = '#f59e0b'; // Tailwind amber-500 (Warning Yellow)
        }
        if (remainingPercent <= 10) {
            color = '#ef4444'; // Tailwind red-500 (Critical Red)
        }

        const testModeWarning = IS_TESTING_MODE ? 
            `<div class="timer-warning-text">(TEST MODE: x${TEST_SPEED_MULTIPLIER} SPEED)</div>` : '';

        // NOTE: We must keep the dynamic 'background' style inline because it changes constantly
        const htmlContent = `
            <div class="timer-ring-outer" style="
                background: conic-gradient(
                    ${color} 0deg ${angle}deg, 
                    #f3f4f6 ${angle}deg 360deg
                );
            ">
                <div class="timer-content-inner">
                    ${testModeWarning}
                    <div class="timer-task-name">
                        ${taskName}
                    </div>
                    <div class="timer-time-remaining">
                        ${timeString}
                    </div>
                </div>
            </div>
        `;

        element.innerHTML = htmlContent;
    } catch (e) {
        console.error("[Timer Display Error] Failed to render timer element:", e);
    }
}

/**
 * Main timer logic and task iteration loop.
 * @param {Array<Object>} tasks - List of tasks [{name, durationMs}].
 */
function startVisualTimer(tasks) {
    let currentTaskIndex = 0;
    let startTime = Date.now();
    let timerContainer = null; // Declare local container variable
    
    console.log(`[Timer] Starting new timer with ${tasks.length} tasks.`);
    if (IS_TESTING_MODE) {
        console.warn(`[Timer] WARNING: Running in quick TEST MODE (x${TEST_SPEED_MULTIPLIER} speed).`);
    }

    /**
     * Stops the interval and removes the element by ID if it exists.
     */
    function cleanup() {
        const elementToRemove = document.getElementById('visual-timer-container');

        if (globalTimerId) {
            clearInterval(globalTimerId);
            globalTimerId = null;
        }
        
        if (elementToRemove) {
            // Fade out and remove the container
            elementToRemove.style.opacity = '0';
            setTimeout(() => {
                if (elementToRemove.parentNode) {
                    elementToRemove.remove();
                }
                // Also remove the injected styles
                const style = document.getElementById('visual-timer-styles');
                if (style) {
                    style.remove();
                }
            }, 300);
        }
        console.log("[Timer] Timer stopped and element removed.");
    }
    
    function runTimer() {
        if (currentTaskIndex >= tasks.length) {
            // All tasks complete
            console.log("[Timer] All tasks completed. Cleaning up.");
            cleanup();
            return;
        }

        const currentTask = tasks[currentTaskIndex];
        // Apply the test mode multiplier here
        const taskDuration = IS_TESTING_MODE ? currentTask.durationMs * TEST_SPEED_MULTIPLIER 
            : currentTask.durationMs;
            
        const elapsedTime = Date.now() - startTime;
        let remainingTime = taskDuration - elapsedTime;

        if (remainingTime <= 0) {
            // Task completed, move to the next one
            console.log(`[Timer] Task Completed: ${currentTask.name}`);
            currentTaskIndex++;
            startTime = Date.now(); // Reset start time for the next task
            
            // Recursively call runTimer for the next task immediately
            runTimer(); 
            return;
        }

        // Update the visual display using the local container variable
        updateTimerDisplay(timerContainer, currentTask.name, taskDuration, remainingTime);
    }


    // 1. Clear any existing timer before starting a new one
    cleanup(); 

    // 2. Create the NEW element only after cleanup has removed the OLD one
    timerContainer = createTimerElement();

    // 3. Start the timer interval (updates every 500ms for smooth progress bar)
    globalTimerId = setInterval(runTimer, 500);

    // 4. Initial run to set up the first task's display immediately
    runTimer();
}

// Listen for messages from the popup script
if (typeof chrome !== 'undefined' && chrome.runtime) {
    chrome.runtime.onMessage.addListener(
        function(request, sender, sendResponse) {
            console.log("[Content Script] Message received:", request.action);
            if (request.action === "startTimer" && request.tasks) {
                startVisualTimer(request.tasks);
                sendResponse({ status: "Timer initialized" });
                return true; // Keep the message port open for the async response
            }
        }
    );
    console.log("[Content Script] Listener established.");
} else {
    console.warn("[Content Script] Chrome runtime API not available. Cannot establish listener.");
}