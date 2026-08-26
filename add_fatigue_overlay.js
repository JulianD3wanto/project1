const fs = require('fs');
const file = 'C:/Users/Julian/Documents/ProjectCoding/project1/frontend/cctv.html';
let c = fs.readFileSync(file, 'utf8');
const marker = "cam.id === 'CAM-002' && isLocal";
const markerIndex = c.indexOf(marker);
const close = "            ` : ''}";
const closeIndex = c.indexOf(close, markerIndex);
if (markerIndex < 0 || closeIndex < 0) throw new Error(`marker=${markerIndex} close=${closeIndex}`);
const insertion = `            \` : cam.id === 'CAM-004' && isLocal ? \`
              <div class="crane-counter fatigue-counter" id="fatigueCounter"><span class="crane-label">FATIGUE AI</span><span class="crane-count" id="fatigueCount">0</span><span class="crane-sublabel">alerts detected</span></div>
              <div class="crane-status fatigue-status" id="fatigueStatus"><span class="crane-status-dot"></span><span id="fatigueStatusText">OpenCV scanning operator…</span></div>
            \` : ''}`;
c = c.slice(0, closeIndex) + insertion + c.slice(closeIndex + close.length);
fs.writeFileSync(file, c, 'utf8');
console.log('CAM-004 overlay inserted');
