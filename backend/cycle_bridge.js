const { spawn } = require('child_process');
const path = require('path');

// Optional YOLO bridge. It starts only when a trained model exists and Python
// dependencies are installed; the dashboard remains usable without it.
function startCycleDetector(io) {
  const modelPath = path.join(__dirname, 'models', 'excavator-cycle.pt');
  const scriptPath = path.join(__dirname, 'cycle_detector.py');
  const videoPath = path.join(__dirname, '..', 'frontend', 'videos', 'excavator.mp4');
  const fs = require('fs');
  if (!fs.existsSync(modelPath) || !fs.existsSync(scriptPath) || !fs.existsSync(videoPath)) return null;

  const child = spawn(process.env.PYTHON || 'python', [scriptPath, '--video', videoPath, '--model', modelPath, '--json-events'], { cwd: __dirname, stdio: ['ignore', 'pipe', 'pipe'] });
  let buffer = '';
  child.stdout.on('data', (chunk) => {
    buffer += chunk.toString();
    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop() || '';
    for (const line of lines) {
      try {
        const event = JSON.parse(line);
        if (event.type === 'cycle:detected' || event.type === 'cycle:state') io.emit(event.type, event);
      } catch (_error) { /* Ignore non-JSON detector logs. */ }
    }
  });
  child.stderr.on('data', (chunk) => console.error(`[cycle-detector] ${chunk.toString().trim()}`));
  child.on('exit', (code) => console.log(`Cycle detector exited (${code})`));
  return child;
}

module.exports = { startCycleDetector };
